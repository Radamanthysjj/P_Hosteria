'use strict'
const db = require('../config/db')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { analizar, limpiar, SERVICIOS, fechaValida } = require('../services/rolesExcel')
const { registrarAuditoria } = require('./auditoria')
const DIR = path.resolve(__dirname,'../../uploads')

const valido = (servicio,periodo) => SERVICIOS.includes(servicio) && fechaValida(periodo)
const fechaTexto = x => typeof x === 'string' ? x.slice(0,10) : new Date(x).toISOString().slice(0,10)
const parse = async (req) => {
  const { servicio, periodo } = req.body
  if(!valido(servicio, periodo)) throw Error('Servicio o período inválido.')
  if(!req.file?.buffer) throw Error('Adjuntá un archivo Excel .xlsx.')
  return analizar(req.file.buffer,servicio,periodo)
}
async function personasDisponibles(user, servicio) {
  const esGlobal=['admin','jefe_hosteria'].includes(user.rol)
  const [rows] = await db.query(`SELECT p.id,p.nombre,p.departamento_id,p.sede_id,d.nombre AS departamento_nombre
    FROM personal p LEFT JOIN departamentos d ON d.id=p.departamento_id WHERE p.activo=1 AND p.servicio=?
    ${esGlobal?'':'AND p.sede_id=?'} ORDER BY p.nombre`,esGlobal?[servicio]:[servicio,user.sede_id])
  return rows
}
async function sugerir(doc,user) {
  const disponibles=await personasDisponibles(user,doc.servicio)
  const [aliases]=await db.query('SELECT nombre_normalizado, personal_id FROM roles_excel_aliases WHERE servicio=?',[doc.servicio])
  const alias=new Map(aliases.map(a=>[a.nombre_normalizado,a.personal_id]))
  const personas=doc.personas.map(p=>{
    const key=limpiar(p.nombre_excel)
    const vinculo=alias.get(key)
    const candidatos=disponibles.filter(q=>limpiar(q.nombre)===key)
    const exacto=candidatos.length===1 ? candidatos[0].id : null
    const existe=disponibles.some(q=>q.id===vinculo)
    return {...p,personal_id:existe?vinculo:exacto,estado:existe?'alias confirmado':exacto?'coincidencia exacta':'requiere vinculación'}
  })
  return {...doc,personas,empleados:disponibles.map(p=>({id:p.id,nombre:p.nombre,departamento:p.departamento_nombre}))}
}
exports.previsualizar = async(req,res)=>{
  try{res.json(await sugerir(await parse(req),req.user))}
  catch(e){res.status(400).json({error:e.message||'No se pudo leer Excel.'})}
}
function validarVinculos(doc, vinculos, disponibles, aliases) {
  if(!vinculos || typeof vinculos!=='object' || Array.isArray(vinculos)) throw Error('Falta conciliación de empleados.')
  const disponiblesPorId=new Map(disponibles.map(p=>[Number(p.id),p]))
  const encontrados=new Set()
  return doc.personas.map(p=>{
    const key=limpiar(p.nombre_excel)
    const id=Number(vinculos[key])
    const empleado=disponiblesPorId.get(id)
    if(!empleado)throw Error(`Falta vincular a ${p.nombre_excel} con un empleado vigente.`)
    if(encontrados.has(id))throw Error(`Un empleado está vinculado a más de una fila del Excel: ${empleado.nombre}.`)
    encontrados.add(id)
    const anteriores=aliases.get(key)
    if(anteriores && Number(anteriores)!==id)throw Error(`La identidad de ${p.nombre_excel} ya está confirmada con otro empleado. Corregí el alias desde administración.`)
    return {...p,personal_id:id}
  })
}
exports.importar = async (req,res)=>{
  let con, fichero
  try {
    const doc=await parse(req)
    const disponibles=await personasDisponibles(req.user,doc.servicio)
    const [aliasRows]=await db.query('SELECT nombre_normalizado,personal_id FROM roles_excel_aliases WHERE servicio=?',[doc.servicio])
    const aliases=new Map(aliasRows.map(a=>[a.nombre_normalizado,a.personal_id]))
    let vinculos
    try { vinculos=JSON.parse(req.body.vinculos || '{}') } catch {throw Error('Los vínculos del personal no son válidos.')}
    const personas=validarVinculos(doc,vinculos,disponibles,aliases)
    const confirmadas=doc.personas.reduce((n,p)=>n+p.dias.length,0)
    if(confirmadas===0)throw Error('El Excel no contiene turnos válidos.')
    // Se guardan únicamente roles reales confirmados por el usuario; NUNCA se precargan los ejemplos.
    const sha=crypto.createHash('sha256').update(req.file.buffer).digest('hex')
    const fileId='rol-turno-'+crypto.randomUUID()+'.xlsx'
    fs.mkdirSync(DIR,{recursive:true})
    fichero=path.join(DIR,fileId)
    fs.writeFileSync(fichero,req.file.buffer,{flag:'wx',mode:0o600})
    con=await db.getConnection()
    await con.beginTransaction()
    await con.query('INSERT IGNORE INTO roles_excel_periodos (servicio,periodo) VALUES (?,?)',[doc.servicio,doc.periodo])
    const [[periodo]]=await con.query('SELECT ultima_version FROM roles_excel_periodos WHERE servicio=? AND periodo=? FOR UPDATE',[doc.servicio,doc.periodo])
    const version=Number(periodo.ultima_version)+1
    const [ins]=await con.query(`INSERT INTO roles_excel_versiones
      (servicio,periodo,version,archivo_nombre,archivo_ruta,archivo_sha256,registrado_por)
      VALUES (?,?,?,?,?,?,?)`,[doc.servicio,doc.periodo,version,String(req.file.originalname||'rol.xlsx').slice(0,200),fileId,sha,req.user.id])
    for(const p of personas) {
      const key=limpiar(p.nombre_excel)
      if(!aliases.has(key)) await con.query(`INSERT INTO roles_excel_aliases
        (servicio,nombre_normalizado,personal_id,confirmado_por) VALUES (?,?,?,?)`,[doc.servicio,key,p.personal_id,req.user.id])
      for(const d of p.dias)await con.query(`INSERT INTO roles_excel_dias
        (version_id,personal_id,nombre_en_excel,fecha,codigo) VALUES (?,?,?,?,?)`,
        [ins.insertId,p.personal_id,p.nombre_excel,d.fecha,d.codigo])
    }
    await con.query('UPDATE roles_excel_periodos SET ultima_version=? WHERE servicio=? AND periodo=?',[version,doc.servicio,doc.periodo])
    await con.commit();con.release();con=null
    try{await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'IMPORTAR_ROL_EXCEL',modulo:'Roles de Turnos',detalle:`${doc.servicio} ${doc.periodo} versión ${version} (${personas.length} empleados; ${confirmadas} días)`,ip:req.ip})}catch(e){console.error('Auditoría de rol:',e.message)}
    res.status(201).json({ok:true,version,id:ins.insertId,empleados:personas.length,dias:confirmadas,alertas:doc.alertas})
  }catch(e){
    if(con){try{await con.rollback()}catch{}con.release()}
    if(fichero)try{fs.unlinkSync(fichero)}catch{}
    res.status(400).json({error:e.message||'No fue posible guardar el rol.'})
  }
}
exports.versiones=async(req,res)=>{
  const {servicio,periodo}=req.query
  if(!valido(servicio,periodo))return res.status(400).json({error:'Servicio o período inválido.'})
  try{
    const [rows]=await db.query(`SELECT v.id,v.version,v.archivo_nombre,v.creado,u.nombre AS registrado_por_nombre
      FROM roles_excel_versiones v JOIN usuarios u ON u.id=v.registrado_por
      WHERE v.servicio=? AND v.periodo=? ORDER BY v.version DESC`,[servicio,periodo])
    res.json(rows)
  }catch(e){res.status(500).json({error:'No se pudieron consultar las versiones.'})}
}
async function validarAccesoVersion(user,versionId) {
  if(['admin','jefe_hosteria'].includes(user.rol))return
  const [[r]]=await db.query(`SELECT COUNT(*) AS n FROM roles_excel_dias d
    JOIN personal p ON p.id=d.personal_id
    WHERE d.version_id=? AND p.sede_id<>?`,[versionId,user.sede_id])
  if(Number(r.n))throw Error('El rol contiene empleados de otra sede; solicitá acceso al administrador.')
}
async function buscarVersion(servicio,periodo,version) {
  if(!valido(servicio,periodo))throw Error('Servicio o período inválido.')
  const [rows]=await db.query(`SELECT id,version,archivo_nombre,archivo_ruta,creado FROM roles_excel_versiones
    WHERE servicio=? AND periodo=? ${version?'AND version=?':''} ORDER BY version DESC LIMIT 1`,version?[servicio,periodo,Number(version)]:[servicio,periodo])
  if(!rows.length)throw Error('No existe rol importado para ese período.')
  return rows[0]
}
async function diasVersion(id){
  const [rows]=await db.query(`SELECT d.personal_id,p.nombre AS nombre_actual,d.nombre_en_excel,
    DATE_FORMAT(d.fecha,'%Y-%m-%d') AS fecha,d.codigo FROM roles_excel_dias d
    JOIN personal p ON p.id=d.personal_id WHERE d.version_id=? ORDER BY p.nombre,d.fecha`,[id])
  return rows
}
exports.consultar=async(req,res)=>{
  try{
    const v=await buscarVersion(req.query.servicio,req.query.periodo,req.query.version)
    await validarAccesoVersion(req.user,v.id)
    const dias=await diasVersion(v.id)
    if(!['admin','jefe_hosteria'].includes(req.user.rol)) {
      const [permitidos]=await db.query('SELECT id FROM personal WHERE sede_id=?',[req.user.sede_id])
      const ids=new Set(permitidos.map(x=>x.id))
      if(dias.some(x=>!ids.has(x.personal_id)))return res.status(403).json({error:'El rol contiene personal de otra sede. Solicitá la consulta al administrador.'})
    }
    const inicial=req.query.periodo+'-01';const fin=req.query.periodo+'-31'
    const ids=[...new Set(dias.map(d=>d.personal_id))]
    let ausencias=[]
    if(ids.length){
      const [rows]=await db.query(`SELECT personal_id,tipo,estado,DATE_FORMAT(fecha_inicio,'%Y-%m-%d') AS inicio,
        DATE_FORMAT(fecha_fin,'%Y-%m-%d') AS fin FROM ausentismo
        WHERE estado IN ('pendiente','aprobado') AND fecha_inicio<=? AND fecha_fin>=? AND personal_id IN (${ids.map(()=>'?').join(',')})`,[fin,inicial,...ids])
      ausencias=rows
    }
    const conflictos=[]
    const fechasConIncidencia=[]
    for(const d of dias){
      const relacionadas=ausencias.filter(a=>a.personal_id===d.personal_id && a.inicio<=d.fecha && a.fin>=d.fecha && ['vacaciones','incapacidad'].includes(a.tipo))
      for(const a of relacionadas){
        const coincide=(d.codigo==='V'&&a.tipo==='vacaciones')||(d.codigo==='IN'&&a.tipo==='incapacidad')
        if(!coincide)conflictos.push({personal_id:d.personal_id,nombre:d.nombre_actual,fecha:d.fecha,codigo:d.codigo,tipo:a.tipo,estado:a.estado})
        else fechasConIncidencia.push({personal_id:d.personal_id,fecha:d.fecha,tipo:a.tipo,estado:a.estado})
      }
    }
    const sinRegistro=dias.filter(d=>['V','IN'].includes(d.codigo)&&!ausencias.some(a=>a.personal_id===d.personal_id&&a.inicio<=d.fecha&&a.fin>=d.fecha&&a.tipo===(d.codigo==='V'?'vacaciones':'incapacidad')))
    res.json({version:v,dias,conflictos,sin_registro:sinRegistro,coincidencias:fechasConIncidencia})
  }catch(e){res.status(404).json({error:e.message})}
}
exports.comparar=async(req,res)=>{
 try{
  const {servicio,periodo}=req.query
  const versiones=await db.query(`SELECT id,version FROM roles_excel_versiones WHERE servicio=? AND periodo=? ORDER BY version DESC LIMIT 2`,[servicio,periodo])
  const vv=versiones[0]
  if(vv.length<2)return res.json({cambios:[],mensaje:'No hay dos versiones para comparar.'})
  for(const v of vv)await validarAccesoVersion(req.user,v.id)
  const [nuevo,anterior]=await Promise.all(vv.map(x=>diasVersion(x.id)))
  const mapa=a=>new Map(a.map(x=>[`${x.personal_id}/${x.fecha}`,x.codigo]))
  const a=mapa(anterior),b=mapa(nuevo),cambios=[]
  for(const k of new Set([...a.keys(),...b.keys()]))if(a.get(k)!==b.get(k)){
   const [personal_id,fecha]=k.split('/');const nombre=(nuevo.find(x=>x.personal_id===Number(personal_id))||anterior.find(x=>x.personal_id===Number(personal_id)))?.nombre_actual
   cambios.push({personal_id:Number(personal_id),nombre,fecha,anterior:a.get(k)||null,nuevo:b.get(k)||null})
  }
  res.json({version_anterior:vv[1].version,version_nueva:vv[0].version,cambios})
 }catch(e){res.status(500).json({error:'No se pudo comparar las versiones.'})}
}
exports.descargarOriginal=async(req,res)=>{
 try{
  const {servicio,periodo}=req.query
  const v=await buscarVersion(servicio,periodo,req.params.version)
  await validarAccesoVersion(req.user,v.id)
  const fichero=path.join(DIR,path.basename(v.archivo_ruta))
  if(!fs.existsSync(fichero))return res.status(404).json({error:'El archivo original no está disponible en el almacenamiento.'})
  res.download(fichero,`Rol-${servicio}-${periodo}-v${v.version}.xlsx`)
 }catch(e){res.status(404).json({error:e.message})}
}
exports.coberturaDia=async(req,res)=>{
 const fecha=String(req.query.fecha||'')
 if(!/^20\d\d-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(fecha))return res.status(400).json({error:'Fecha inválida.'})
 try{
  const [rows]=await db.query(`SELECT d.personal_id,p.nombre,d.codigo,v.servicio,v.periodo,
    a.estado AS asistencia_manual,au.tipo AS tipo_ausencia,au.estado AS estado_ausencia
    FROM roles_excel_dias d
    JOIN roles_excel_versiones v ON v.id=d.version_id
    JOIN roles_excel_periodos pe ON pe.servicio=v.servicio AND pe.periodo=v.periodo AND pe.ultima_version=v.version
    JOIN personal p ON p.id=d.personal_id
    LEFT JOIN asistencia a ON a.personal_id=d.personal_id AND a.fecha=d.fecha AND (
      (d.codigo='A' AND a.turno='Mañana') OR (d.codigo='B' AND a.turno='Tarde') OR (d.codigo='C' AND a.turno='Noche'))
    LEFT JOIN ausentismo au ON au.id=(SELECT au2.id FROM ausentismo au2 WHERE au2.personal_id=d.personal_id AND au2.fecha_inicio<=d.fecha AND au2.fecha_fin>=d.fecha
      AND au2.estado IN ('pendiente','aprobado') AND au2.tipo IN ('vacaciones','incapacidad') ORDER BY (au2.estado='aprobado') DESC,au2.id DESC LIMIT 1)
    WHERE d.fecha=? ${['admin','jefe_hosteria'].includes(req.user.rol)?'':'AND p.sede_id=?'} ORDER BY v.servicio,d.codigo,p.nombre`,['admin','jefe_hosteria'].includes(req.user.rol)?[fecha]:[fecha,req.user.sede_id])
  res.json(rows)
 }catch(e){res.status(500).json({error:'No fue posible consultar la programación.'})}
}

// Marcación MANUAL opcional de personal programado: el rol nunca marca asistencia por sí solo.
// Reutiliza turnos_diarios si ya existe; lo crea únicamente tras pulsar Guardar asistencia.
exports.marcarManual = async(req,res)=>{
  const {personal_id,fecha,servicio,estado,nota}=req.body||{}
  const id=Number(personal_id)
  if(!Number.isSafeInteger(id)||id<1||!SERVICIOS.includes(servicio)||!/^20\d\d-\d\d-\d\d$/.test(String(fecha))||!['presente','tardanza','ausente'].includes(estado))
    return res.status(400).json({error:'Datos de asistencia inválidos.'})
  let con
  try{
    con=await db.getConnection();await con.beginTransaction()
    const [dias]=await con.query(`SELECT d.codigo,p.sede_id,p.nombre FROM roles_excel_dias d
      JOIN personal p ON p.id=d.personal_id AND p.activo=1
      JOIN roles_excel_versiones v ON v.id=d.version_id
      JOIN roles_excel_periodos pe ON pe.servicio=v.servicio AND pe.periodo=v.periodo AND pe.ultima_version=v.version
      WHERE v.servicio=? AND d.personal_id=? AND d.fecha=? FOR UPDATE`,[servicio,id,fecha])
    if(dias.length!==1||!['A','B','C'].includes(dias[0].codigo))throw Error('La persona no tiene turno laboral A/B/C vigente para ese día.')
    const turno={A:'Mañana',B:'Tarde',C:'Noche'}[dias[0].codigo]
    const info=dias[0]
    if(!['admin','jefe_hosteria'].includes(req.user.rol)&&Number(info.sede_id)!==Number(req.user.sede_id))throw Error('No tenés permiso sobre la sede de esta persona.')
    const [prev]=await con.query('SELECT id,turno FROM turnos_diarios WHERE personal_id=? AND fecha=? FOR UPDATE',[id,fecha])
    if(prev.length && prev[0].turno!==turno)throw Error('Hay un turno diario diferente. Revisá el conflicto antes de marcar.')
    let turnoId=prev[0]?.id
    if(!turnoId){
      const [r]=await con.query('INSERT INTO turnos_diarios (personal_id,fecha,turno,sede_id,creado_por) VALUES (?,?,?,?,?)',[id,fecha,turno,info.sede_id,req.user.id]);turnoId=r.insertId
    }
    await con.query(`INSERT INTO asistencia (personal_id,turno_id,fecha,turno,estado,nota,registrado_por)
      VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE estado=VALUES(estado),nota=VALUES(nota),registrado_por=VALUES(registrado_por)`,
      [id,turnoId,fecha,turno,estado,String(nota||'').slice(0,300)||null,req.user.id])
    await con.commit();con.release();con=null
    try{await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'ASISTENCIA_DESDE_ROL_MANUAL',modulo:'Asistencia',detalle:`${info.nombre}: ${estado}, ${fecha}, ${turno}`,ip:req.ip})}catch(e){console.error('Auditoría:',e.message)}
    res.json({ok:true})
  }catch(e){if(con){try{await con.rollback()}catch{}con.release()}res.status(400).json({error:e.message||'No se pudo marcar asistencia.'})}
}

exports.reportePDF = async (req,res)=>{
  try{
    const {servicio,periodo,version}=req.query
    const v=await buscarVersion(servicio,periodo,version)
    await validarAccesoVersion(req.user,v.id)
    const dias=await diasVersion(v.id)
    const PDFDocument=require('pdfkit')
    const pdf=new PDFDocument({size:'LEGAL',layout:'landscape',margin:34,bufferPages:true})
    const ancho=pdf.page.width,alto=pdf.page.height,izq=34,celda=23,nombreAncho=194
    const filas=new Map()
    for(const d of dias){if(!filas.has(d.personal_id))filas.set(d.personal_id,{nombre:d.nombre_actual,codigos:{}});filas.get(d.personal_id).codigos[Number(d.fecha.slice(-2))]=d.codigo}
    const matriz=[...filas.values()]
    const [a,m]=periodo.split('-').map(Number)
    const numDias=new Date(Date.UTC(a,m,0)).getUTCDate()
    const colores={A:'#D5EDF9',B:'#E9DFFC',C:'#DDDDF9',L:'#F1F5F9',F:'#FEF0CC',V:'#DAF5E3',IN:'#FCE0E0'}
    const filasPagina=Math.max(1,Math.floor((alto-65-148)/23))
    const paginas=Math.max(1,Math.ceil(matriz.length/filasPagina))
    res.set('Content-Type','application/pdf');res.set('Content-Disposition',`attachment; filename="Rol-${servicio}-${periodo}-v${v.version}.pdf"`)
    pdf.pipe(res)
    for(let pag=0;pag<paginas;pag++){
      if(pag)pdf.addPage()
      pdf.fillColor('#0F2744').rect(0,0,ancho,104).fill()
      const logo=path.resolve(__dirname,'../../assets/logo-hospital.png')
      if(fs.existsSync(logo))pdf.image(logo,izq,18,{fit:[66,66]})
      pdf.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(16).text('HOSPITAL SAN LORENZO',112,22,{width:540})
      pdf.font('Helvetica').fontSize(11).text(`ROL MENSUAL DE TURNOS · ${servicio.toUpperCase()} · ${periodo}`,112,47,{width:720})
      pdf.fontSize(9).text(`Versión ${v.version}  ·  Personal programado: ${matriz.length}  ·  Página ${pag+1} de ${paginas}`,112,67)
      const yCab=123,filaH=23
      pdf.fillColor('#17365E').rect(izq,yCab,nombreAncho+numDias*celda,25).fill()
      pdf.fillColor('white').fontSize(8).font('Helvetica-Bold').text('PERSONAL',izq+7,yCab+9,{width:nombreAncho-10})
      for(let dia=1;dia<=numDias;dia++)pdf.text(String(dia),izq+nombreAncho+(dia-1)*celda,yCab+9,{width:celda,align:'center'})
      for(let r=0;r<filasPagina;r++){
        const p=matriz[pag*filasPagina+r];if(!p)break
        const y=yCab+25+r*filaH
        pdf.fillColor(r%2?'#F3F7FB':'#FFFFFF').rect(izq,y,nombreAncho+numDias*celda,filaH).fill()
        pdf.fillColor('#17253C').font('Helvetica').fontSize(8).text(p.nombre.slice(0,38),izq+6,y+7,{width:nombreAncho-9})
        for(let dia=1;dia<=numDias;dia++){
          const c=p.codigos[dia]||'';const x=izq+nombreAncho+(dia-1)*celda
          if(colores[c])pdf.fillColor(colores[c]).rect(x+1,y+1,celda-2,filaH-2).fill()
          pdf.fillColor('#15263B').font('Helvetica-Bold').fontSize(8).text(c,x,y+7,{width:celda,align:'center'})
        }
      }
      const footerY=alto-45
      pdf.fillColor('#415169').font('Helvetica').fontSize(8).text('A: turno A · B: turno B · C: turno C · L: libre · F: feriado · V: vacaciones · IN: incapacidad',izq,footerY-10,{width:ancho-68})
      pdf.fillColor('#A5B5C8').moveTo(izq,footerY+4).lineTo(ancho-izq,footerY+4).stroke()
      pdf.fillColor('#596B7D').fontSize(8).text('Documento generado por HSL Hostería. La programación no certifica asistencia.',izq,footerY+12,{width:ancho-68})
    }
    pdf.end()
  }catch(e){if(!res.headersSent)res.status(400).json({error:e.message||'No se pudo generar PDF.'});else res.end()}
}

// Descarga una plantilla vacía adaptada al período, sin importar ni modificar datos.
exports.descargarPlantilla=async (req,res)=>{
  try{
    const {servicio,periodo}=req.query
    const {crearPlantilla}=require('../services/plantillasRolesExcel')
    const buffer=await crearPlantilla(servicio,periodo)
    res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.set('Content-Disposition',`attachment; filename="Plantilla-Rol-${servicio}-${periodo}.xlsx"`)
    res.send(buffer)
  }catch(e){res.status(400).json({error:e.message||'No se pudo generar la plantilla.'})}
}
