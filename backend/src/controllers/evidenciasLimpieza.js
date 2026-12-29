// Módulo independiente de Archivos: fotografías vinculadas a la actividad real.
const db = require('../config/db')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { registrarAuditoria } = require('./auditoria')
const { fechaSQL, hoyLocal } = require('../utils/fecha')
const { cierreChecklist, codigoTurno } = require('../utils/ventanaChecklist')
const DIR = path.resolve(__dirname, '..', '..', 'uploads')
const fechaValida = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s+'T12:00:00Z'))
const idValido = v => Number.isSafeInteger(Number(v)) && Number(v)>0
const global = u => ['admin','jefe_hosteria'].includes(u?.rol)
const supervisor = u => ['admin','jefe_hosteria','responsable_modulo','supervisor'].includes(u?.rol)
const nulo = v => v==null||v===''?null:v
const jsBool = v => !!Number(v)
const fallo = (res,e,lugar) => {console.error('Evidencias',lugar,e);return res.status(500).json({error:'No se pudo procesar la solicitud de evidencias.'})}

function detectarImagen(b) {
  if(!Buffer.isBuffer(b)||b.length<16)return null
  if(b[0]===255&&b[1]===216&&b[2]===255)return {mime:'image/jpeg',ext:'.jpg'}
  if(b.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return {mime:'image/png',ext:'.png'}
  if(b.subarray(0,4).toString()==='RIFF'&&b.subarray(8,12).toString()==='WEBP')return {mime:'image/webp',ext:'.webp'}
  return null
}
function incluyeArea(tarea,areaId){
  if(!idValido(areaId))return false
  if(!tarea.area_ids_json)return true
  try{const ids=JSON.parse(tarea.area_ids_json);return Array.isArray(ids)&&ids.map(Number).includes(Number(areaId))}
  catch{return false}
}
async function tareaPermitida(req,asigId,lectura=false){
  if(!idValido(asigId))return null
  const [[tarea]]=await db.query(`SELECT ad.id,ad.personal_id,ad.fecha,ad.zona,ad.area_ids_json,td.sede_id,td.turno,p.nombre AS empleado
    FROM asignaciones_diarias ad JOIN turnos_diarios td ON td.id=ad.turno_diario_id JOIN personal p ON p.id=ad.personal_id
    WHERE ad.id=? AND p.servicio='limpieza' AND (?=1 OR (ad.activo=1 AND p.activo=1))`,[asigId,lectura?1:0])
  if(!tarea)return null
  if(req.user.rol==='empleado'){
    if(Number(tarea.personal_id)!==Number(req.user.personal_id)||Number(tarea.sede_id)!==Number(req.user.sede_id))return null
  }else if(!global(req.user)&&Number(tarea.sede_id)!==Number(req.user.sede_id))return null
  return tarea
}
async function areaYActividad(areaId,itemId){
  if(!idValido(areaId))return null
  const [[area]]=await db.query('SELECT id,nombre FROM areas WHERE id=?',[areaId])
  if(!area)return null
  if(itemId!=null){
    if(!idValido(itemId))return null
    const [[actividad]]=await db.query('SELECT id,descripcion FROM items_checklist WHERE id=? AND area_id=? AND activo=1',[itemId,areaId])
    if(!actividad)return null
    return {area,actividad}
  }
  return {area,actividad:null}
}
async function politicaVigente(areaId,itemId,fecha){
  const tipo=itemId?'actividad':'area',referenciaId=itemId||areaId
  const [[pol]]=await db.query(`SELECT obligatoria FROM limpieza_evidencia_reglas_historial
    WHERE tipo=? AND referencia_id=? AND vigente_desde<=? ORDER BY vigente_desde DESC,id DESC LIMIT 1`,[tipo,referenciaId,fechaSQL(fecha)])
  return jsBool(pol?.obligatoria)
}
async function datosAsignacion(asigId,areaId,itemId){
  const [fotos]=await db.query(`SELECT id,momento,nota,creado,tamano FROM limpieza_evidencias
    WHERE asignacion_id=? AND area_id=? AND item_id <=> ? ORDER BY id DESC`,[asigId,areaId,itemId])
  const [revisiones]=await db.query(`SELECT r.id,r.estado,r.observacion,r.creado,r.hasta_evidencia_id,u.nombre AS supervisor
    FROM limpieza_evidencia_revisiones r LEFT JOIN usuarios u ON u.id=r.revisado_por
    WHERE r.asignacion_id=? AND r.area_id=? AND r.item_id <=> ? ORDER BY r.id DESC`,[asigId,areaId,itemId])
  const ultima={antes:fotos.find(f=>f.momento==='antes')||null,despues:fotos.find(f=>f.momento==='despues')||null}
  const rev=revisiones[0]
  const estado=rev&&Number(rev.hasta_evidencia_id)>=Number(fotos[0]?.id||0)?rev.estado:fotos.length?'en_revision':'pendiente'
  return {fotos,revisiones,ultima,estado}
}
function contexto(obj){return {asig:obj?.asignacion_id,area:obj?.area_id,item:nulo(obj?.item_id)}}
async function validarContexto(req,obj,lectura=false){
  const {asig,area,item}=contexto(obj)
  const tarea=await tareaPermitida(req,asig,lectura)
  if(!tarea||!incluyeArea(tarea,area))return null
  const catalogo=await areaYActividad(area,item)
  if(!catalogo)return null
  return {tarea,area:catalogo.area,actividad:catalogo.actividad,itemId:catalogo.actividad?.id||null}
}

exports.reglas=async(req,res)=>{
  try{
    const [areas]=await db.query(`SELECT a.id,a.nombre,COALESCE(r.obligatoria,0) AS obligatoria
      FROM areas a LEFT JOIN limpieza_evidencia_reglas r ON r.area_id=a.id ORDER BY a.orden,a.nombre`)
    const [items]=await db.query(`SELECT i.id,i.area_id,i.descripcion,COALESCE(r.obligatoria,0) AS obligatoria
      FROM items_checklist i LEFT JOIN limpieza_evidencia_reglas_items r ON r.item_id=i.id
      WHERE i.activo=1 ORDER BY i.orden,i.descripcion`)
    res.json(areas.map(a=>({...a,obligatoria:jsBool(a.obligatoria),items:items.filter(i=>Number(i.area_id)===Number(a.id)).map(i=>({...i,obligatoria:jsBool(i.obligatoria)}))})))
  }catch(e){fallo(res,e,'consultar reglas')}
}
async function actualizarRegla(req,res,tipo){
  if(!supervisor(req.user))return res.status(403).json({error:'Solo supervisión puede cambiar los requisitos.'})
  const id=tipo==='area'?req.params.area_id:req.params.item_id
  if(!idValido(id)||typeof req.body?.obligatoria!=='boolean')return res.status(400).json({error:'Requisito inválido.'})
  const cx=await db.getConnection()
  try{
    const [[catalogo]]=await cx.query(tipo==='area'?'SELECT id FROM areas WHERE id=?':'SELECT id FROM items_checklist WHERE id=? AND activo=1',[id])
    if(!catalogo)return res.status(404).json({error:'No se encontró el área o actividad.'})
    await cx.beginTransaction()
    const tabla=tipo==='area'?'limpieza_evidencia_reglas':'limpieza_evidencia_reglas_items'
    const columna=tipo==='area'?'area_id':'item_id'
    await cx.query(`INSERT INTO ${tabla}(${columna},obligatoria,actualizado_por) VALUES(?,?,?)
      ON DUPLICATE KEY UPDATE obligatoria=VALUES(obligatoria),actualizado_por=VALUES(actualizado_por),actualizado_en=NOW()`,[id,req.body.obligatoria,req.user.id])
    await cx.query(`INSERT INTO limpieza_evidencia_reglas_historial(tipo,referencia_id,obligatoria,vigente_desde,actualizado_por)
      VALUES(?,?,?,?,?)`,[tipo,id,req.body.obligatoria,hoyLocal(),req.user.id])
    await cx.commit()
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'CONFIGURAR_EVIDENCIA',modulo:'Limpieza',detalle:`${tipo} ${id} · Fotos ${req.body.obligatoria?'obligatorias':'opcionales'}`,ip:req.ip})
    res.json({ok:true})
  }catch(e){await cx.rollback().catch(()=>{});fallo(res,e,'cambiar regla')}
  finally{cx.release()}
}
exports.guardarRegla=(req,res)=>actualizarRegla(req,res,'area')
exports.guardarReglaItem=(req,res)=>actualizarRegla(req,res,'actividad')
exports.consultar=async(req,res)=>{
  try{
    const ctx=await validarContexto(req,req.query,true)
    if(!ctx)return res.status(404).json({error:'No existe esa asignación o no tenés acceso.'})
    const datos=await datosAsignacion(ctx.tarea.id,ctx.area.id,ctx.itemId)
    res.json({area:ctx.area,actividad:ctx.actividad,asignacion:{id:ctx.tarea.id,zona:ctx.tarea.zona,fecha:fechaSQL(ctx.tarea.fecha),empleado:ctx.tarea.empleado,personal_id:ctx.tarea.personal_id},obligatoria:await politicaVigente(ctx.area.id,ctx.itemId,ctx.tarea.fecha),...datos})
  }catch(e){fallo(res,e,'consultar actividad')}
}
exports.subir=async(req,res)=>{
  const archivo=req.file, imagen=detectarImagen(archivo?.buffer)
  if(!archivo||!imagen)return res.status(400).json({error:'Seleccioná una imagen válida JPG, PNG o WEBP.'})
  if(!['antes','despues'].includes(req.body?.momento))return res.status(400).json({error:'Seleccioná Antes o Después.'})
  const nota=String(req.body?.nota||'').trim()
  if(nota.length>500)return res.status(400).json({error:'Observación demasiado larga.'})
  if(req.user.rol!=='empleado'&&!supervisor(req.user))return res.status(403).json({error:'Sin permiso para subir fotografías.'})
  let ruta
  try{
    const ctx=await validarContexto(req,req.body,false)
    if(!ctx)return res.status(404).json({error:'No existe la actividad o no tenés autorización para cargar fotos.'})
    if(req.user.rol==='empleado'){
      const codigo=codigoTurno(ctx.tarea.turno)
      const [horarios]=await db.query('SELECT hora_inicio,hora_fin FROM turnos_laborales WHERE departamento_id=1 AND codigo=? AND activo=TRUE ORDER BY id DESC LIMIT 1',[codigo||''])
      const ventana=cierreChecklist(ctx.tarea.fecha,ctx.tarea.turno,horarios.length?{[codigo]:[horarios[0].hora_inicio,horarios[0].hora_fin]}:{})
      if(!ventana.abierto)return res.status(409).json({error:'El turno está cerrado para agregar evidencias. Solo podés consultarlas.'})
    }
    const nombre='evid_'+crypto.randomUUID()+imagen.ext
    await fs.promises.mkdir(DIR,{recursive:true})
    ruta=path.join(DIR,nombre)
    await fs.promises.writeFile(ruta,archivo.buffer,{flag:'wx',mode:0o600})
    const hash=crypto.createHash('sha256').update(archivo.buffer).digest('hex')
    const [r]=await db.query(`INSERT INTO limpieza_evidencias
      (asignacion_id,area_id,item_id,personal_id,sede_id,fecha,momento,archivo,mime,tamano,sha256,nota,cargado_por_tipo,cargado_por_id)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,[ctx.tarea.id,ctx.area.id,ctx.itemId,ctx.tarea.personal_id,ctx.tarea.sede_id,fechaSQL(ctx.tarea.fecha),req.body.momento,nombre,imagen.mime,archivo.size,hash,nota||null,req.user.rol==='empleado'?'empleado':'usuario',req.user.rol==='empleado'?req.user.personal_id:req.user.id])
    await registrarAuditoria({usuario_id:req.user.rol==='empleado'?null:req.user.id,usuario_nombre:req.user.nombre,accion:'SUBIR_EVIDENCIA',modulo:'Limpieza',detalle:`Asignación ${ctx.tarea.id}, área ${ctx.area.id}, actividad ${ctx.itemId||'general'}, imagen ${r.insertId}`,ip:req.ip})
    res.status(201).json({ok:true,id:r.insertId})
  }catch(e){if(ruta)await fs.promises.unlink(ruta).catch(()=>{});fallo(res,e,'subir fotografía')}
}
exports.imagen=async(req,res)=>{
  try{
    const [[foto]]=await db.query('SELECT id,personal_id,sede_id,archivo,mime FROM limpieza_evidencias WHERE id=?',[req.params.id])
    if(!foto)return res.status(404).json({error:'Imagen no encontrada.'})
    if(req.user.rol==='empleado'&&(Number(req.user.personal_id)!==Number(foto.personal_id)||Number(req.user.sede_id)!==Number(foto.sede_id)))return res.status(404).json({error:'Imagen no encontrada.'})
    if(req.user.rol!=='empleado'&&!global(req.user)&&Number(req.user.sede_id)!==Number(foto.sede_id))return res.status(404).json({error:'Imagen no encontrada.'})
    if(!/^evid_[a-z0-9-]+\.(jpg|png|webp)$/.test(foto.archivo))return res.status(400).json({error:'Identificador de archivo inválido.'})
    const archivo=path.join(DIR,foto.archivo)
    if(!fs.existsSync(archivo))return res.status(404).json({error:'Archivo no disponible.'})
    res.set('Content-Type',foto.mime)
    res.set('Cache-Control','no-store, private')
    res.set('Content-Disposition','inline')
    res.sendFile(archivo)
  }catch(e){fallo(res,e,'ver imagen')}
}
exports.revisar=async(req,res)=>{
  if(!supervisor(req.user))return res.status(403).json({error:'Solo supervisión puede revisar fotografías.'})
  if(!['verificada','observada','no_aplica'].includes(req.body?.estado))return res.status(400).json({error:'Estado no permitido.'})
  const obs=String(req.body.observacion||'').trim()
  if(obs.length>600 || (req.body.estado!=='verificada'&&!obs))return res.status(400).json({error:'Indicá el motivo de la observación o excepción.'})
  try{
    const ctx=await validarContexto(req,req.body,true)
    if(!ctx)return res.status(404).json({error:'Asignación no encontrada.'})
    const datos=await datosAsignacion(ctx.tarea.id,ctx.area.id,ctx.itemId)
    const requerida=await politicaVigente(ctx.area.id,ctx.itemId,ctx.tarea.fecha)
    if(req.body.estado==='verificada' && requerida && (!datos.ultima.antes||!datos.ultima.despues))return res.status(409).json({error:'Se requieren fotografías de antes y después. Si no es seguro fotografiar, registrá una excepción justificada.'})
    if(req.body.estado==='verificada'&&!datos.fotos.length)return res.status(409).json({error:'No hay fotografías para verificar.'})
    await db.query(`INSERT INTO limpieza_evidencia_revisiones
      (asignacion_id,area_id,item_id,sede_id,personal_id,fecha,estado,observacion,hasta_evidencia_id,revisado_por)
      VALUES(?,?,?,?,?,?,?,?,?,?)`,[ctx.tarea.id,ctx.area.id,ctx.itemId,ctx.tarea.sede_id,ctx.tarea.personal_id,fechaSQL(ctx.tarea.fecha),req.body.estado,obs||null,datos.fotos[0]?.id||0,req.user.id])
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'REVISAR_EVIDENCIA',modulo:'Limpieza',detalle:`Asignación ${ctx.tarea.id}, área ${ctx.area.id}, actividad ${ctx.itemId||'general'}: ${req.body.estado}`,ip:req.ip})
    res.json({ok:true,estado:req.body.estado})
  }catch(e){fallo(res,e,'revisar fotografías')}
}

// Resumen sin consultas N+1: hasta 100 asignaciones y sus áreas/actividades.
async function construirHistorial(req){
  const fecha=String(req.query.fecha||'')
  if(fecha && !fechaValida(fecha)){const err=new Error('Fecha inválida.');err.status=400;throw err}
  const params=[]
  let sql=`SELECT ad.id AS asignacion_id,ad.zona,ad.fecha,ad.area_ids_json,p.nombre AS empleado,td.sede_id
    FROM asignaciones_diarias ad JOIN turnos_diarios td ON td.id=ad.turno_diario_id JOIN personal p ON p.id=ad.personal_id
    WHERE p.servicio='limpieza' AND (ad.activo=1 OR EXISTS(SELECT 1 FROM limpieza_evidencias e WHERE e.asignacion_id=ad.id)
      OR EXISTS(SELECT 1 FROM limpieza_evidencia_revisiones r WHERE r.asignacion_id=ad.id))`
  if(fecha){sql+=' AND ad.fecha=?';params.push(fecha)}
  if(!global(req.user)){sql+=' AND td.sede_id=?';params.push(req.user.sede_id)}
  sql+=' ORDER BY ad.fecha DESC,p.nombre LIMIT 100'
  const [tareas]=await db.query(sql,params)
  const [areas]=await db.query(`SELECT id,nombre FROM areas ORDER BY orden,nombre`)
  const [items]=await db.query(`SELECT id,area_id,descripcion FROM items_checklist WHERE activo=1 ORDER BY orden,descripcion`)
  const [politicas]=await db.query(`SELECT tipo,referencia_id,obligatoria,vigente_desde FROM limpieza_evidencia_reglas_historial ORDER BY vigente_desde DESC,id DESC`)
  const vigencia=(tipo,id,fecha)=>{const p=politicas.find(x=>x.tipo===tipo&&Number(x.referencia_id)===Number(id)&&fechaSQL(x.vigente_desde)<=fecha);return jsBool(p?.obligatoria)}
  const resultado=[]
  if(tareas.length){
    const ids=tareas.map(x=>x.asignacion_id)
    const [fotos]=await db.query(`SELECT id,asignacion_id,area_id,item_id,momento FROM limpieza_evidencias WHERE asignacion_id IN (?) ORDER BY id DESC`,[ids])
    const [revisiones]=await db.query(`SELECT id,asignacion_id,area_id,item_id,estado,hasta_evidencia_id FROM limpieza_evidencia_revisiones WHERE asignacion_id IN (?) ORDER BY id DESC`,[ids])
    const key=(asig,area,item)=>`${asig}:${area}:${item||0}`,fotosMap=new Map(),revMap=new Map()
    for(const f of fotos){const k=key(f.asignacion_id,f.area_id,f.item_id);if(!fotosMap.has(k))fotosMap.set(k,[]);fotosMap.get(k).push(f)}
    for(const r of revisiones){const k=key(r.asignacion_id,r.area_id,r.item_id);if(!revMap.has(k))revMap.set(k,r)}
    for(const t of tareas){
      const fechaTarea=fechaSQL(t.fecha)
      for(const a of areas){
        if(!incluyeArea(t,a.id))continue
        const relacionadas=items.filter(i=>Number(i.area_id)===Number(a.id))
        const registradas=new Set([...fotos,...revisiones].filter(x=>Number(x.asignacion_id)===Number(t.asignacion_id)&&Number(x.area_id)===Number(a.id)&&x.item_id).map(x=>Number(x.item_id)))
        const scopes=[null,...relacionadas.filter(i=>vigencia('actividad',i.id,fechaTarea)||registradas.has(Number(i.id)))]
        for(const item of scopes){
          const k=key(t.asignacion_id,a.id,item?.id)
          const fotosScope=fotosMap.get(k)||[],rev=revMap.get(k)
          const obligatoria=vigencia(item?'actividad':'area',item?.id||a.id,fechaTarea)
          if(!obligatoria && !fotosScope.length && !rev)continue // Opcional sin evidencia no es pendiente.
          const estado=rev&&Number(rev.hasta_evidencia_id)>=Number(fotosScope[0]?.id||0)?rev.estado:fotosScope.length?'en_revision':'pendiente'
          resultado.push({asignacion_id:t.asignacion_id,fecha:fechaTarea,empleado:t.empleado,zona:t.zona,area_id:a.id,area:a.nombre,item_id:item?.id||null,actividad:item?.descripcion||null,obligatoria,estado,antes:!!fotosScope.find(f=>f.momento==='antes'),despues:!!fotosScope.find(f=>f.momento==='despues')})
        }
      }
    }
  }
  const resumen={total:resultado.length,verificadas:resultado.filter(x=>x.estado==='verificada').length,en_revision:resultado.filter(x=>x.estado==='en_revision').length,observadas:resultado.filter(x=>x.estado==='observada').length,pendientes:resultado.filter(x=>x.estado==='pendiente').length,excepciones:resultado.filter(x=>x.estado==='no_aplica').length}
  return {resumen,registros:resultado}
}
exports.historial=async(req,res)=>{
  if(!supervisor(req.user))return res.status(403).json({error:'Consulta para supervisión.'})
  try{res.json(await construirHistorial(req))}
  catch(e){if(e.status)return res.status(e.status).json({error:e.message});fallo(res,e,'consultar historial')}
}
const etiquetas={verificada:'Verificada',observada:'Con observaciones',no_aplica:'No aplica',en_revision:'En revisión',pendiente:'Pendiente'}
exports.reporte=async(req,res)=>{
  if(!supervisor(req.user))return res.status(403).json({error:'Consulta para supervisión.'})
  try{
    const {resumen,registros}=await construirHistorial(req)
    if(req.params.formato==='xlsx'){
      const ExcelJS=require('exceljs'),libro=new ExcelJS.Workbook()
      libro.creator='Hospital San Lorenzo · HSL Hostería'
      const hoja=libro.addWorksheet('Evidencias',{views:[{state:'frozen',ySplit:4}]})
      hoja.mergeCells('C1:H1');hoja.getCell('C1').value='HOSPITAL SAN LORENZO · EVIDENCIAS DE LIMPIEZA'
      hoja.getCell('C1').font={bold:true,size:14,color:{argb:'FFFFFFFF'}}
      hoja.getCell('C1').fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF17449B'}}
      hoja.mergeCells('C2:H2');hoja.getCell('C2').value=`Fecha: ${req.query.fecha||'Sin filtro'} · Generado por: ${req.user.nombre}`
      hoja.mergeCells('C3:H3');hoja.getCell('C3').value=`Total ${resumen.total} | Verificadas ${resumen.verificadas} | En revisión ${resumen.en_revision} | Pendientes ${resumen.pendientes} | Observadas ${resumen.observadas} | Excepciones ${resumen.excepciones}`
      hoja.getCell('C3').alignment={wrapText:true,vertical:'middle'}
      hoja.getRow(1).height=28;hoja.getRow(2).height=23;hoja.getRow(3).height=32
      const logo=path.resolve(__dirname,'..','..','assets','logo-hospital.png')
      if(fs.existsSync(logo)){const imageId=libro.addImage({buffer:fs.readFileSync(logo),extension:'png'});hoja.addImage(imageId,{tl:{col:0.15,row:0.1},ext:{width:66,height:66}})}
      hoja.addRow(['Fecha','Empleado','Zona','Área','Actividad','Antes','Después','Estado'])
      hoja.getRow(4).font={bold:true,color:{argb:'FFFFFFFF'}}
      hoja.getRow(4).eachCell(c=>c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF215EB3'}})
      for(const x of registros)hoja.addRow([x.fecha,x.empleado,x.zona,x.area,x.actividad||'Área completa',x.antes?'Sí':'No',x.despues?'Sí':'No',etiquetas[x.estado]])
      for(const [col,w] of Object.entries({A:15,B:32,C:28,D:25,E:33,F:11,G:11,H:22}))hoja.getColumn(col).width=w
      hoja.autoFilter={from:'A4',to:`H${Math.max(5,4+registros.length)}`}
      res.set('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.set('Content-Disposition','attachment; filename="HSL_Evidencias_Limpieza.xlsx"')
      require('../services/reportLayout').excelPrint(hoja,{headerRow:4}); return res.end(await libro.xlsx.writeBuffer())
    }
    if(req.params.formato!=='pdf')return res.status(400).json({error:'Formato no disponible.'})
    const PDFDocument=require('pdfkit'),pdf=new PDFDocument({size:'LETTER',margin:45,bufferPages:true})
    res.set('Content-Type','application/pdf')
    res.set('Content-Disposition','attachment; filename="HSL_Evidencias_Limpieza.pdf"')
    pdf.pipe(res)
    const logo=path.resolve(__dirname,'..','..','assets','logo-hospital.png')
    if(fs.existsSync(logo))pdf.image(logo,46,37,{fit:[45,45]})
    pdf.font('Helvetica-Bold').fontSize(14).fillColor('#133d88').text('HOSPITAL SAN LORENZO',102,42)
    pdf.font('Helvetica').fontSize(10).fillColor('#334155').text('Evidencias de Limpieza · Control y Supervisión',102,62)
    pdf.moveDown(3).fontSize(9).text(`Período: ${req.query.fecha||'Últimas 100 asignaciones'} · Emitido por: ${req.user.nombre}`)
    pdf.moveDown().text(`Total ${resumen.total} · Verificadas ${resumen.verificadas} · En revisión ${resumen.en_revision} · Pendientes ${resumen.pendientes}`)
    pdf.moveDown().text(`Con observaciones ${resumen.observadas} · Excepciones justificadas ${resumen.excepciones}`)
    pdf.moveDown(1.5)
    if(!registros.length)pdf.text('No se encontraron registros para el período consultado.')
    for(const x of registros){if(pdf.y>696)pdf.addPage()
      pdf.font('Helvetica-Bold').fontSize(9).fillColor('#172554').text(`${x.fecha} · ${x.empleado} · ${x.area}${x.actividad?' · '+x.actividad:''}`)
      pdf.font('Helvetica').fontSize(8).fillColor('#475569').text(`Zona: ${x.zona} · Antes: ${x.antes?'Sí':'No'} · Después: ${x.despues?'Sí':'No'} · ${etiquetas[x.estado]}`)
      pdf.moveDown(.6)
    }
    const rango=pdf.bufferedPageRange()
    for(let i=0;i<rango.count;i++){pdf.switchToPage(rango.start+i);pdf.font('Helvetica').fontSize(8).fillColor('#64748b').text(`HSL Hostería · Página ${i+1} de ${rango.count}`,45,735,{width:510,align:'right'})}
    pdf.end()
  }catch(e){if(e.status)return res.status(e.status).json({error:e.message});console.error('Reporte de evidencias',e);if(!res.headersSent)res.status(500).json({error:'No se pudo generar el reporte.'});else res.end()}
}
module.exports._interno={detectarImagen,incluyeArea,fechaValida}
