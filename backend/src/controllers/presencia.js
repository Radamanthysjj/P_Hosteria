const fs=require('fs')
const path=require('path')
const crypto=require('crypto')
const db=require('../config/db')
const { registrarInteraccion }=require('../services/session')
const { registrarAuditoria }=require('./auditoria')
const DIR=path.resolve(__dirname,'../../uploads')
const STAFF=['admin','jefe_hosteria']
const ownType=(user)=>user.rol==='empleado'?'empleado':'usuario'
const autorizado=(user,tipo,id)=>STAFF.includes(user.rol)||(tipo===ownType(user)&&Number(id)===Number(user.id))
const okTipo=(tipo)=>tipo==='usuario'||tipo==='empleado'
function destino(req){
 const tipo=String(req.body?.destino_tipo||req.query?.destino_tipo||ownType(req.user))
 const id=Number(req.body?.destino_id||req.query?.destino_id||req.user.id)
 if(!okTipo(tipo)||!Number.isSafeInteger(id)||id<=0)return null
 if(!autorizado(req.user,tipo,id)||(!STAFF.includes(req.user.rol)&&Number(id)!==Number(req.user.id)))return null
 // La modificación de una fotografía ajena queda reservada al administrador general.
 if((tipo!==ownType(req.user)||id!==Number(req.user.id))&&req.user.rol!=='admin')return null
 return {tipo,id}
}

function mimeReal(b){
  if(b?.length>4&&b.subarray(0,3).equals(Buffer.from([0xff,0xd8,0xff])))return 'image/jpeg'
  if(b?.length>8&&b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png'
  if(b?.length>12&&b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP')return 'image/webp'
  return null
}
exports.actividad=async(req,res)=>{
  try{await registrarInteraccion(req);res.json({ok:true})}catch(e){console.error('Presencia:',e);res.status(500).json({error:'No se pudo actualizar el estado.'})}
}
exports.foto=async(req,res)=>{
  try{
    const {tipo,id}=req.params
    if(!okTipo(tipo)||!/^[1-9]\d*$/.test(id))return res.status(400).json({error:'Perfil no válido'})
    if(!autorizado(req.user,tipo,id))return res.status(403).json({error:'Acceso no permitido'})
    const [[row]]=await db.query('SELECT archivo,mime FROM perfil_fotos WHERE tipo=? AND principal_id=?',[tipo,id])
    if(!row)return res.status(404).end()
    if(!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(row.archivo))return res.status(404).end()
    res.set('Cache-Control','private, max-age=60')
    res.type(row.mime)
    res.sendFile(path.join(DIR,row.archivo),err=>{if(err&&!res.headersSent)res.status(404).end()})
  }catch(e){console.error('Foto perfil:',e);if(!res.headersSent)res.status(500).end()}
}
exports.guardarFoto=async(req,res)=>{
  const target=destino(req)
  if(!target)return res.status(403).json({error:'No tenés permiso para editar esta fotografía.'})
  const {tipo,id}=target
  if(!req.file?.buffer)return res.status(400).json({error:'Seleccioná una fotografía.'})
  const mime=mimeReal(req.file.buffer)
  if(!mime||req.file.mimetype!==mime)return res.status(400).json({error:'Solo JPG, PNG y WebP válidos.'})
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[mime]
  const archivo=crypto.randomUUID()+'.'+ext
  try{
    await fs.promises.mkdir(DIR,{recursive:true,mode:0o700})
    await fs.promises.writeFile(path.join(DIR,archivo),req.file.buffer,{flag:'wx',mode:0o600})
    const [[old]]=await db.query('SELECT archivo FROM perfil_fotos WHERE tipo=? AND principal_id=?',[tipo,id])
    await db.query(`INSERT INTO perfil_fotos (tipo,principal_id,archivo,mime) VALUES (?,?,?,?)
      ON DUPLICATE KEY UPDATE archivo=VALUES(archivo),mime=VALUES(mime),actualizado=NOW()`,[tipo,id,archivo,mime])
    if(old?.archivo&&/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(old.archivo))await fs.promises.unlink(path.join(DIR,old.archivo)).catch(()=>{})
    await registrarAuditoria({usuario_id:tipo==='usuario'?id:null,usuario_nombre:req.user.nombre,accion:'FOTO_PERFIL',modulo:'Usuarios',detalle:`Fotografía ${tipo} ID:${id} actualizada`,ip:req.ip})
    res.json({ok:true,actualizado:Date.now()})
  }catch(e){await fs.promises.unlink(path.join(DIR,archivo)).catch(()=>{});console.error('Guardar foto:',e);res.status(500).json({error:'No se pudo guardar la fotografía.'})}
}
exports.eliminarFoto=async(req,res)=>{
  const target=destino(req)
  if(!target)return res.status(403).json({error:'No tenés permiso para editar esta fotografía.'})
  const {tipo,id}=target
  try{
    const [[old]]=await db.query('SELECT archivo FROM perfil_fotos WHERE tipo=? AND principal_id=?',[tipo,id])
    await db.query('DELETE FROM perfil_fotos WHERE tipo=? AND principal_id=?',[tipo,id])
    if(old?.archivo&&/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(old.archivo))await fs.promises.unlink(path.join(DIR,old.archivo)).catch(()=>{})
    res.json({ok:true})
  }catch(e){console.error(e);res.status(500).json({error:'No fue posible eliminar la fotografía.'})}
}
const idPublico=(tokenHash)=>crypto.createHash('sha256').update(tokenHash).digest('hex').slice(0,24)
async function buscarSesiones(){
 const [rows]=await db.query(`SELECT s.token_hash,s.tipo,s.principal_id,s.ultima_interaccion,s.ultima_actividad,
  CASE WHEN s.tipo='usuario' THEN u.nombre ELSE p.nombre END nombre,
  CASE WHEN s.tipo='usuario' THEN u.rol ELSE 'empleado' END rol,
  CASE WHEN s.tipo='usuario' THEN u.activo ELSE p.activo END cuenta_activa
  FROM auth_sesiones s LEFT JOIN usuarios u ON s.tipo='usuario' AND u.id=s.principal_id
  LEFT JOIN personal p ON s.tipo='empleado' AND p.id=s.principal_id
  WHERE s.vence>NOW() AND COALESCE(s.ultima_interaccion,s.ultima_actividad)>DATE_SUB(NOW(),INTERVAL 30 MINUTE)
  ORDER BY s.ultima_actividad DESC LIMIT 200`)
 return rows.filter(r=>r.cuenta_activa&&r.nombre)
}
exports.conectados=async(req,res)=>{
 if(!STAFF.includes(req.user.rol))return res.status(403).json({error:'Acceso restringido.'})
 try{
  const rows=await buscarSesiones()
  const now=Date.now()
  const ses=rows.map(r=>{
   const last=r.ultima_interaccion||r.ultima_actividad
   const mins=Math.max(0,Math.floor((now-new Date(last).getTime())/60000))
   return {id:idPublico(r.token_hash),tipo:r.tipo,principal_id:r.principal_id,nombre:r.nombre,rol:r.rol,
    ultima_interaccion:last,estado:mins<5?'activo':'inactivo'}
  })
  res.set('Cache-Control','no-store')
  res.json({sesiones:ses,usuarios_unicos:new Set(ses.map(x=>x.tipo+':'+x.principal_id)).size})
 }catch(e){console.error('Conectados:',e);res.status(500).json({error:'No se pudieron consultar las sesiones.'})}
}
exports.cerrarSesion=async(req,res)=>{
 try{
  const sesiones=await buscarSesiones()
  const row=sesiones.find(x=>idPublico(x.token_hash)===req.params.id)
  if(!row)return res.status(404).json({error:'Sesión no encontrada o expirada.'})
  await db.query('DELETE FROM auth_sesiones WHERE token_hash=?',[row.token_hash])
  await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,
    accion:'CERRAR_SESION_REMOTA',modulo:'Seguridad',detalle:`Sesión revocada para ${row.tipo} ID:${row.principal_id}`,ip:req.ip})
  res.json({ok:true})
 }catch(e){console.error(e);res.status(500).json({error:'No se pudo cerrar la sesión.'})}
}

exports.historial=async(req,res)=>{
 if(!STAFF.includes(req.user.rol))return res.status(403).json({error:'Acceso restringido.'})
 try{
  const [rows]=await db.query(`SELECT usuario_nombre,accion,fecha,detalle FROM auditoria
    WHERE accion IN ('LOGIN','LOGIN_EMPLEADO','LOGOUT','CERRAR_SESION_REMOTA')
    ORDER BY fecha DESC,id DESC LIMIT 100`)
  res.set('Cache-Control','no-store');res.json(rows)
 }catch(e){console.error('Historial:',e);res.status(500).json({error:'No se pudo consultar el historial de sesiones.'})}
}
