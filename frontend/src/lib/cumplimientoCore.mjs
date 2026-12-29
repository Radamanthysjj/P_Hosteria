// Regla única de cumplimiento. Copia idéntica en frontend/src/lib para los
// dos contextos Docker independientes; la prueba de paridad impide divergencias.
export function idsAreas(asignacion) {
  let raw=asignacion?.area_ids ?? asignacion?.area_ids_json ?? null
  if(raw===null) return null // asignaciones antiguas: todas las áreas
  if(typeof raw==='string') { try { raw=JSON.parse(raw) } catch { return [] } }
  if(raw===null) return null
  return Array.isArray(raw) ? [...new Set(raw.map(Number).filter(n=>Number.isSafeInteger(n)&&n>0))] : []
}
export function areasAsignadas(areas,asignacion) {
  const ids=idsAreas(asignacion)
  return ids===null ? areas : areas.filter(a=>ids.includes(Number(a.id)))
}
export function porcentaje(completados,total) {
  if(!total) return null
  // Nunca redondear una actividad faltante a 100%.
  return completados===total ? 100 : Math.min(99.99,Math.round(completados/total*10000)/100)
}
export function cuenta(items,chequeo) {
  let completados=0,no_realizados=0
  for(const item of items) {
    const c=chequeo(item.id)
    if(Number(c?.no_realizado)===1) no_realizados++
    else if(Number(c?.completado)===1) completados++
  }
  return {total:items.length,completados,no_realizados,pendientes:items.length-completados-no_realizados}
}
export function sumar(cuentas) {
  return cuentas.reduce((r,c)=>({total:r.total+c.total,completados:r.completados+c.completados,no_realizados:r.no_realizados+c.no_realizados,pendientes:r.pendientes+c.pendientes}),{total:0,completados:0,no_realizados:0,pendientes:0})
}
export function estado(c,sinIniciar=false) {
  if(!c.total) return 'sin_asignaciones'
  if(c.completados===c.total) return 'completado'
  if(c.no_realizados===c.total) return 'no_realizado'
  if(!c.completados&&!c.no_realizados) return sinIniciar?'sin_iniciar':'pendiente'
  return 'en_proceso'
}
export function calcularAsignacion(areas,asignacion,chequeo) {
  const detalle=areasAsignadas(areas,asignacion).map(a=>({id:a.id,area:a.nombre,...cuenta(a.items||[],chequeo)}))
  return {...sumar(detalle),detalle}
}
export function preferirChequeo(anterior,nuevo) {
  if(!anterior) return nuevo
  const a=Number(anterior.asig_diaria_id!=null),b=Number(nuevo.asig_diaria_id!=null)
  return b>a || (a===b&&Number(nuevo.id||0)>=Number(anterior.id||0)) ? nuevo : anterior
}
export const etiquetas={completado:'Completo',en_proceso:'En proceso',pendiente:'Pendiente',no_realizado:'No realizado',sin_iniciar:'No iniciado',sin_asignaciones:'Sin actividades'}
export const formatoPct=p=>p==null?'—':p+'%'
