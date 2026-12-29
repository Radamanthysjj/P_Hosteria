'use strict'
const {hoyLocal,fechaSQL,fechaHoraLocalSQL,desplazarFechaSQL}=require('../utils/fecha')
const {cierreChecklist,codigoTurno}=require('../utils/ventanaChecklist')
const core=()=>import('./cumplimientoCore.mjs')
const TURNOS={A:'Mañana',B:'Tarde',C:'Noche'}
const nombreTurno=t=>TURNOS[codigoTurno(t)]||t
const clave=(pid,aid)=>String(pid)+'_'+String(aid)
const estados={completado:'completados',en_proceso:'en_proceso',pendiente:'pendientes',no_realizado:'no_realizados',sin_iniciar:'sin_iniciar',sin_asignaciones:'sin_asignaciones'}
function sedeAutorizada(user,sede) {
  if(['admin','jefe_hosteria'].includes(user.rol)) return sede||null
  if(!user.sede_id) throw Object.assign(Error('No hay una sede autorizada'),{status:403})
  return user.sede_id
}
async function cargarHorarios(db) {
  const [rows]=await db.query('SELECT codigo,hora_inicio,hora_fin FROM turnos_laborales WHERE departamento_id=1 AND activo=TRUE ORDER BY id')
  return Object.fromEntries(rows.map(h=>[h.codigo,[h.hora_inicio,h.hora_fin]]))
}
// Un único lector de programación y marcaciones, siempre por fecha, persona,
// asignación y turno. No cuenta chequeos fuera del alcance ni duplica registros.
async function cargarRango(db,options){
  if(!db.getConnection)return leerRango(db,options)
  const cx=await db.getConnection()
  try{await cx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY');await cx.beginTransaction();const result=await leerRango(cx,options);await cx.commit();return result}catch(e){await cx.rollback().catch(()=>{});throw e}finally{cx.release()}
}
async function leerRango(db,{desde,hasta,sede=null,horarios,ahora=new Date(),observaciones=false}){
  const c=await core()
  horarios=horarios||await cargarHorarios(db)
  const filtro=sede?' AND td.sede_id=?':'',params=sede?[desde,hasta,sede]:[desde,hasta]
  const [[areas],[items],[turnos],[asigs],[chequeos]]=await Promise.all([
    db.query('SELECT id,nombre FROM areas ORDER BY orden,id'),
    db.query('SELECT id,area_id FROM items_checklist WHERE activo=TRUE ORDER BY orden,id'),
    db.query(`SELECT td.id turno_id,td.turno,td.personal_id,DATE_FORMAT(td.fecha,'%Y-%m-%d') fecha,p.nombre personal_nombre,td.sede_id,s.nombre sede_nombre
      FROM turnos_diarios td JOIN personal p ON p.id=td.personal_id JOIN sedes s ON s.id=td.sede_id
      WHERE td.fecha>=? AND td.fecha<?${filtro} ORDER BY td.fecha,p.nombre,td.id`,params),
    db.query(`SELECT ad.* FROM asignaciones_diarias ad JOIN turnos_diarios td ON td.id=ad.turno_diario_id
      WHERE td.fecha>=? AND td.fecha<? AND ad.activo=1 AND ad.personal_id=td.personal_id AND ad.fecha=td.fecha${filtro}`,params),
    db.query(`SELECT c.* FROM chequeos c JOIN asignaciones_diarias ad ON ad.id=COALESCE(c.asig_diaria_id,c.asignacion_id)
      JOIN turnos_diarios td ON td.id=ad.turno_diario_id
      WHERE td.fecha>=? AND td.fecha<? AND ad.activo=1 AND c.personal_id=ad.personal_id AND c.fecha=ad.fecha
      AND ad.personal_id=td.personal_id AND ad.fecha=td.fecha AND (c.turno_diario_id IS NULL OR c.turno_diario_id=td.id)${filtro}`,params)
  ])
  const catalogo=areas.map(a=>({...a,items:items.filter(i=>Number(i.area_id)===Number(a.id))}))
  const byTurno=new Map(), byChequeo=new Map(), byObs=new Map()
  for(const a of asigs){const k=Number(a.turno_diario_id);if(!byTurno.has(k))byTurno.set(k,[]);byTurno.get(k).push(a)}
  for(const ch of chequeos){const k=clave(ch.personal_id,ch.asig_diaria_id??ch.asignacion_id)+'_'+ch.item_id;byChequeo.set(k,c.preferirChequeo(byChequeo.get(k),ch))}
  if(observaciones){
    const [obs]=await db.query(`SELECT o.* FROM observaciones o JOIN asignaciones_diarias ad ON ad.id=o.asignacion_id
      JOIN turnos_diarios td ON td.id=ad.turno_diario_id WHERE td.fecha>=? AND td.fecha<? AND o.fecha=ad.fecha
      AND o.personal_id=ad.personal_id AND ad.activo=1${filtro} ORDER BY o.id`,params)
    for(const o of obs)byObs.set(clave(o.personal_id,o.asignacion_id),o.texto)
  }
  const ahoraSQL=fechaHoraLocalSQL(ahora)
  return turnos.map(t=>{
    const fecha=fechaSQL(t.fecha),ventana=cierreChecklist(fecha,t.turno,horarios,ahora)
    // Si no hay horario configurado, no ocultar datos existentes. Los días
    // futuros y los turnos con hora de inicio posterior quedan separados.
    const futuro=fecha>hoyLocal(ahora)||!!(ventana.inicio&&ahoraSQL<ventana.inicio)
    const asignaciones=(byTurno.get(Number(t.turno_id))||[]).map(a=>{
      const k=clave(t.personal_id,a.id)
      const n=c.calcularAsignacion(catalogo,a,id=>byChequeo.get(k+'_'+id))
      const estado=c.estado(n,futuro),pct=c.porcentaje(n.completados,n.total)
      return {asignacion_id:a.id,zona:a.zona,total_items:n.total,items_completados:n.completados,items_no_realizados:n.no_realizados,items_pendientes:n.pendientes,
        estado,es_pendiente:estado==='pendiente',porcentaje:estado==='sin_iniciar'?null:pct,
        observacion:byObs.get(k)||null,detalle_areas:n.detalle.map(d=>({...d,porcentaje:estado==='sin_iniciar'?null:c.porcentaje(d.completados,d.total)}))}
    })
    const n=c.sumar(asignaciones.map(a=>({total:a.total_items,completados:a.items_completados,no_realizados:a.items_no_realizados,pendientes:a.items_pendientes})))
    const estado=c.estado(n,futuro)
    if(estado!=='sin_iniciar')for(const a of asignaciones)if(a.estado==='sin_iniciar'){a.estado='pendiente';a.es_pendiente=true;a.porcentaje=c.porcentaje(a.items_completados,a.total_items);for(const d of a.detalle_areas)d.porcentaje=c.porcentaje(d.completados,d.total)}
    const evaluado=!['sin_iniciar','sin_asignaciones'].includes(estado)
    return {turno_id:t.turno_id,fecha,personal:{id:t.personal_id,nombre:t.personal_nombre,sede_id:t.sede_id,sede_nombre:t.sede_nombre,turno:nombreTurno(t.turno)},asignaciones,
      estado,evaluado,total_actividades:n.total,actividades_completadas:n.completados,actividades_no_realizadas:n.no_realizados,actividades_pendientes:n.pendientes,
      porcentaje_general:evaluado?c.porcentaje(n.completados,n.total):null}
  })
}
async function agregar(personal){
  const c=await core(),r={total:personal.length,completados:0,en_proceso:0,pendientes:0,no_realizados:0,sin_iniciar:0,sin_asignaciones:0,
    total_actividades:0,actividades_completadas:0,actividades_no_realizadas:0,actividades_pendientes:0}
  for(const p of personal){
    r[estados[p.estado]]++
    if(p.evaluado)for(const k of ['total_actividades','actividades_completadas','actividades_no_realizadas','actividades_pendientes'])r[k]+=p[k]
  }
  r.promedio=c.porcentaje(r.actividades_completadas,r.total_actividades)
  return r
}
async function diario(db,{fecha=hoyLocal(),sede=null,ahora=new Date(),incluirArrastre=true}={}){
  const horarios=await cargarHorarios(db),ayer=desplazarFechaSQL(fecha,-1)
  const nocheVigente=incluirArrastre&&fecha===hoyLocal(ahora)&&cierreChecklist(ayer,'C',horarios,ahora).abierto
  const rows=await cargarRango(db,{desde:nocheVigente?ayer:fecha,hasta:desplazarFechaSQL(fecha,1),sede,horarios,ahora,observaciones:true})
  const personal=rows.filter(p=>p.fecha===fecha||(nocheVigente&&p.fecha===ayer&&p.personal.turno==='Noche'))
  const total=await agregar(personal)
  const nombres=[...Object.values(TURNOS),...new Set(personal.map(p=>p.personal.turno).filter(n=>!Object.values(TURNOS).includes(n)))]
  const turnos=await Promise.all(nombres.map(async turno=>{
    const r=await agregar(personal.filter(p=>p.personal.turno===turno))
    return {turno,...r,estado:r.total===0?'sin_datos':r.promedio===null?(r.sin_iniciar?'sin_iniciar':'sin_asignaciones'):r.promedio>=80?'bien':r.promedio>=50?'regular':'mal'}
  }))
  const conDatos=turnos.filter(t=>t.promedio!==null),max=Math.max(...conDatos.map(t=>t.promedio)),min=Math.min(...conDatos.map(t=>t.promedio))
  const comparables=conDatos.length>1&&max!==min
  return {fecha,sede_id:sede,total_personal:total.total,...total,promedio_porcentaje:total.promedio,personal,turnos,
    mejor_turno:comparables?conDatos.find(t=>t.promedio===max):null,peor_turno:comparables?conDatos.find(t=>t.promedio===min):null}
}
async function porFecha(db,options){
  const rows=await cargarRango(db,options),grupos=new Map()
  for(const r of rows){if(!grupos.has(r.fecha))grupos.set(r.fecha,[]);grupos.get(r.fecha).push(r)}
  return Promise.all([...grupos].sort((a,b)=>b[0].localeCompare(a[0])).map(async([fecha,personal])=>{
    const r=await agregar(personal)
    return {fecha,total_personal:r.total,completados:r.actividades_completadas,no_realizados:r.actividades_no_realizadas,total_items:r.total_actividades,pendientes:r.actividades_pendientes,porcentaje:r.promedio}
  }))
}
async function porMes(db,id,desde,hasta){
  // Los meses sin actividades asignadas evaluables no son ceros ni sustituyen
  // una importación histórica. Se conservan las fechas reales de cada turno.
  const days=await porFecha(db,{desde,hasta}),m=new Map()
  for(const d of days){if(!d.total_items)continue;const mes=d.fecha.slice(0,7),n=m.get(mes)||{mes,valor:0,denominador:0};n.valor+=d.completados;n.denominador+=d.total_items;m.set(mes,n)}
  return [...m.values()].sort((a,b)=>a.mes.localeCompare(b.mes)).map(r=>({...r,denominador:id==='limpieza_cumplimiento'?r.denominador:null}))
}
module.exports={cargarHorarios,cargarRango,agregar,diario,porFecha,porMes,sedeAutorizada,nombreTurno}
