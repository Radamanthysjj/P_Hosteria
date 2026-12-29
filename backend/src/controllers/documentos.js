// Archivos adjuntos por registro del inventario o las solicitudes de cocina.
// Reutiliza el almacenamiento del módulo Archivos; no duplica archivos.
const db = require('../config/db')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const { registrarAuditoria } = require('./auditoria')
const DIR = path.resolve(__dirname, '..', '..', 'uploads')
const TABLAS = Object.freeze({
  solicitud: 'cocina_solicitudes', recepcion: 'cocina_recepciones',
  inventario_item: 'inventario_items', inventario_movimiento: 'inventario_movimientos'
})
const idValido = n => /^\d{1,15}$/.test(String(n || '')) && Number(n) > 0
const validarReferencia = async (entidad, id) => {
  if (!Object.hasOwn(TABLAS, entidad) || !idValido(id)) return false
  const [r] = await db.query(`SELECT id FROM \`${TABLAS[entidad]}\` WHERE id=? LIMIT 1`,[id])
  return !!r.length
}
const registrar = async (req, accion, detalle) => {
  await registrarAuditoria({ usuario_id:req.user.id, usuario_nombre:req.user.nombre, accion, modulo:'Documentos', detalle, ip:req.ip })
}
exports.listar = async (req,res) => {
  const {entidad, entidad_id, buscar} = req.query
  if (entidad && !Object.hasOwn(TABLAS,entidad)) return res.status(400).json({error:'Tipo de registro inválido'})
  if (entidad_id && (!entidad || !idValido(entidad_id))) return res.status(400).json({error:'Referencia inválida'})
  try {
    let sql = `SELECT v.id, v.entidad, v.entidad_id, v.sha256, v.creado,
      a.nombre_orig, a.mimetype, a.tamano, a.descripcion, a.fecha, u.nombre AS usuario_nombre
      FROM documentos_vinculados v JOIN archivos a ON a.id=v.archivo_id
      LEFT JOIN usuarios u ON u.id=a.usuario_id WHERE v.eliminado_en IS NULL`
    const params=[]
    if(entidad){ sql+=' AND v.entidad=?'; params.push(entidad) }
    if(entidad_id){ sql+=' AND v.entidad_id=?'; params.push(entidad_id) }
    if(buscar){ sql+=' AND (a.nombre_orig LIKE ? OR a.descripcion LIKE ?)'; params.push('%'+String(buscar).slice(0,80)+'%','%'+String(buscar).slice(0,80)+'%') }
    sql+=' ORDER BY v.creado DESC LIMIT 200'
    const [rows]=await db.query(sql,params)
    res.json(rows)
  } catch(e){ console.error('Documentos listar:',e); res.status(500).json({error:'Error al consultar documentos'}) }
}
exports.subir = async (req,res) => {
  const file=req.file
  if(!file) return res.status(400).json({error:'Seleccioná un archivo válido'})
  const ruta=path.join(DIR,file.filename)
  const {entidad,entidad_id,descripcion}=req.body
  let cx
  try {
    if(!(await validarReferencia(entidad,entidad_id))) return res.status(400).json({error:'Registro no encontrado o tipo inválido'})
    if(file.size>15*1024*1024) return res.status(413).json({error:'Tamaño máximo de 15 MB'})
    const hash=crypto.createHash('sha256').update(await fs.promises.readFile(ruta)).digest('hex')
    // Comprobación básica del contenido, no solo el MIME declarado por el navegador.
    const header=await fs.promises.readFile(ruta).then(b=>b.subarray(0,12))
    const starts=(hex)=>header.subarray(0,hex.length/2).toString('hex')===hex.toLowerCase()
    const mime=file.mimetype
    const correcto=(mime==='application/pdf'&&header.subarray(0,5).toString()==='%PDF-')
       ||(mime==='image/png'&&starts('89504e470d0a1a0a'))
       ||(mime==='image/jpeg'&&starts('ffd8ff'))
       ||(mime==='image/gif'&&(header.toString('ascii',0,6)==='GIF87a'||header.toString('ascii',0,6)==='GIF89a'))
       ||(mime==='image/webp'&&header.toString('ascii',0,4)==='RIFF'&&header.toString('ascii',8,12)==='WEBP')
       ||(['application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'].includes(mime)&&starts('504b0304'))
       ||(['application/msword','application/vnd.ms-excel'].includes(mime)&&starts('d0cf11e0a1b11ae1'))
    if(!correcto)return res.status(400).json({error:'El contenido del archivo no corresponde al formato declarado'})
    const tipo=file.mimetype.startsWith('image/')?'foto':'documento'
    cx=await db.getConnection();await cx.beginTransaction()
    const [a]=await cx.query('INSERT INTO archivos(usuario_id,tipo,nombre,nombre_orig,mimetype,tamano,descripcion) VALUES (?,?,?,?,?,?,?)',
      [req.user.id,tipo,file.filename,path.basename(file.originalname),file.mimetype,file.size,String(descripcion||'').slice(0,300)||null])
    const [v]=await cx.query('INSERT INTO documentos_vinculados(archivo_id,entidad,entidad_id,sha256) VALUES (?,?,?,?)',[a.insertId,entidad,entidad_id,hash])
    await cx.commit()
    await registrar(req,'DOCUMENTO_ADJUNTADO',`${entidad} ${entidad_id}; documento ${v.insertId}`).catch(console.warn)
    res.status(201).json({id:v.insertId,nombre_orig:file.originalname,sha256:hash})
  } catch(e){if(cx) await cx.rollback().catch(()=>{});console.error('Documentos subir:',e);res.status(500).json({error:'No se pudo adjuntar el documento'})}
  finally {if(cx)cx.release(); if(!res.headersSent || res.statusCode>=400) await fs.promises.unlink(ruta).catch(()=>{})}
}
exports.contenido = async (req,res) => {
  if(!idValido(req.params.id))return res.status(400).json({error:'ID inválido'})
  try {
    const [[a]]=await db.query(`SELECT a.nombre,a.nombre_orig,a.mimetype,v.sha256
      FROM documentos_vinculados v JOIN archivos a ON a.id=v.archivo_id
      WHERE v.id=? AND v.eliminado_en IS NULL`,[req.params.id])
    if(!a)return res.status(404).json({error:'Documento no encontrado'})
    if(!/^[a-zA-Z0-9._-]+$/.test(a.nombre) || path.basename(a.nombre)!==a.nombre)return res.status(400).json({error:'Archivo inválido'})
    const file=path.join(DIR,a.nombre)
    if(!fs.existsSync(file)) return res.status(404).json({error:'Archivo no disponible'})
    res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff')
    res.type(a.mimetype||'application/octet-stream')
    const modo=req.query.descargar==='1'?'attachment':'inline'
    res.set('Content-Disposition',`${modo}; filename*=UTF-8''${encodeURIComponent(a.nombre_orig||'documento')}`)
    return res.sendFile(file)
  } catch(e){console.error('Documentos contenido:',e);res.status(500).json({error:'Error de lectura'})}
}
exports.eliminar = async (req,res) => {
  if(!idValido(req.params.id))return res.status(400).json({error:'ID inválido'})
  try {
    const [r]=await db.query('UPDATE documentos_vinculados SET eliminado_en=NOW(), eliminado_por=? WHERE id=? AND eliminado_en IS NULL',[req.user.id,req.params.id])
    if(!r.affectedRows)return res.status(404).json({error:'Documento no encontrado'})
    await registrar(req,'DOCUMENTO_DESVINCULADO',`Documento ${req.params.id} retirado de la vista; archivo conservado`).catch(console.warn)
    res.json({ok:true})
  } catch(e){console.error('Documentos eliminar:',e);res.status(500).json({error:'No se pudo retirar documento'})}
}
