// Catálogo persistente de roles personalizados; autorización efectiva siempre en servidor.
const db = require('../config/db')
const ROLES = [
  {id:'jefe_hosteria',nombre:'Jefe de Hostería'},
  {id:'responsable_modulo',nombre:'Responsable de módulo'},
  {id:'supervisor',nombre:'Supervisor'},
  {id:'digitador',nombre:'Digitador'},
  {id:'auditoria',nombre:'Consulta / Auditoría'}
]
const CATALOGO = require('./catalogoModulos.json')
const MODULOS = CATALOGO.filter(m=>!m.adminOnly).map(m=>m.id)
const LEGACY = ['personal','checklist','inventario','ausentismo','asistencia','reportes','archivos','auditoria','backup']
const CATALOGO_BY_ID = new Map(CATALOGO.map(m=>[m.id,m]))
let schemaPromise
async function asegurarTabla(){
  if (!schemaPromise) schemaPromise=(async()=>{
    await db.query(`CREATE TABLE IF NOT EXISTS roles_personalizados (
      id VARCHAR(40) PRIMARY KEY, nombre VARCHAR(100) NOT NULL UNIQUE,
      descripcion VARCHAR(255) NOT NULL DEFAULT '', activo BOOLEAN NOT NULL DEFAULT TRUE,
      creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
    await db.query(`CREATE TABLE IF NOT EXISTS permisos_rol (
      rol VARCHAR(40) NOT NULL, modulo VARCHAR(40) NOT NULL,
      puede_ver BOOLEAN NOT NULL DEFAULT TRUE, puede_editar BOOLEAN NOT NULL DEFAULT FALSE,
      PRIMARY KEY(rol,modulo)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
  })().catch(e=>{schemaPromise=null;throw e})
  return schemaPromise
}
function inicial(rol){if(rol==='auditoria')return {ver:true,editar:false};return {ver:['jefe_hosteria','responsable_modulo','supervisor','digitador'].includes(rol),editar:['jefe_hosteria','responsable_modulo','supervisor','digitador'].includes(rol)}}
async function rolValido(id){
  if(id==='admin'||ROLES.some(r=>r.id===id))return true
  await asegurarTabla()
  const [[row]]=await db.query('SELECT id FROM roles_personalizados WHERE id=? AND activo=1',[id])
  return !!row
}
async function efectivo(usuario,modulo){
  if(usuario.rol==='admin')return {ver:true,editar:true}
  if(usuario.rol==='empleado')return {ver:modulo==='checklist',editar:modulo==='checklist'}
  if(CATALOGO_BY_ID.get(modulo)?.adminOnly)return {ver:false,editar:false}
  await asegurarTabla()
  const [[custom]]=await db.query('SELECT puede_ver,puede_editar FROM permisos_usuario WHERE usuario_id=? AND modulo=?',[usuario.id,modulo])
  if(custom)return {ver:!!custom.puede_ver,editar:!!custom.puede_editar}
  const [[rol]]=await db.query('SELECT puede_ver,puede_editar FROM permisos_rol WHERE rol=? AND modulo=?',[usuario.rol,modulo])
  if(rol)return {ver:!!rol.puede_ver,editar:!!rol.puede_editar}
  // Fallback para roles existentes: no se pierden permisos del catálogo anterior.
  const parent=CATALOGO_BY_ID.get(modulo)?.legacy
  if(parent && parent!==modulo){
    const [[old]]=await db.query('SELECT puede_ver,puede_editar FROM permisos_rol WHERE rol=? AND modulo=?',[usuario.rol,parent])
    if(old)return {ver:!!old.puede_ver,editar:!!old.puede_editar}
  }
  if(usuario.rol.startsWith('rol_'))return {ver:false,editar:false}
  return inicial(usuario.rol)
}
// Consulta masiva para evitar decenas de consultas secuenciales al abrir el menú.
async function efectivos(usuario) {
  if(usuario.rol==='admin')return CATALOGO.map(m=>({modulo:m.id,puede_ver:true,puede_editar:true}))
  if(usuario.rol==='empleado')return CATALOGO.map(m=>({modulo:m.id,puede_ver:m.id==='checklist',puede_editar:m.id==='checklist'}))
  await asegurarTabla()
  const [[usuarios],[roles]]=await Promise.all([
    db.query('SELECT modulo,puede_ver,puede_editar FROM permisos_usuario WHERE usuario_id=?',[usuario.id]),
    db.query('SELECT modulo,puede_ver,puede_editar FROM permisos_rol WHERE rol=?',[usuario.rol])
  ])
  const overrides=new Map(usuarios.map(x=>[x.modulo,x]))
  const byRole=new Map(roles.map(x=>[x.modulo,x]))
  return CATALOGO.map(m=>{
    if(m.adminOnly)return {modulo:m.id,puede_ver:false,puede_editar:false}
    const p=overrides.get(m.id)||byRole.get(m.id)||
      (m.legacy&&(overrides.get(m.legacy)||byRole.get(m.legacy)))
    const base=usuario.rol.startsWith('rol_')?{ver:false,editar:false}:inicial(usuario.rol)
    return {modulo:m.id,puede_ver:p?!!p.puede_ver:base.ver,puede_editar:p?!!p.puede_editar:base.editar}
  })
}
async function todos(){
  await asegurarTabla()
  const [personalizados]=await db.query('SELECT id,nombre,descripcion,activo FROM roles_personalizados ORDER BY nombre')
  return [...ROLES.map(r=>({...r,activo:true,predefinido:true})),...personalizados.map(r=>({...r,activo:!!r.activo,predefinido:false}))]
}
async function listar(req,res){
  try{
    const roles=await todos()
    const [rows]=await db.query('SELECT rol,modulo,puede_ver,puede_editar FROM permisos_rol')
    res.json({roles:roles.map(r=>({...r,permisos:CATALOGO.map(item=>{
      const hit=rows.find(x=>x.rol===r.id&&x.modulo===item.id)
      const legacy=rows.find(x=>x.rol===r.id&&x.modulo===item.legacy)
      const d=r.id.startsWith('rol_')?{ver:false,editar:false}:inicial(r.id)
      const p=hit||legacy
      return {modulo:item.id,puede_ver:!item.adminOnly&&(p?!!p.puede_ver:d.ver),puede_editar:!item.adminOnly&&(p?!!p.puede_editar:d.editar)}
    })})),modulos:CATALOGO})
  }catch(e){console.error('roles list',e);res.status(500).json({error:'Error consultando roles'})}
}
function validarFilas(filas){return Array.isArray(filas)&&filas.length===CATALOGO.length&&new Set(filas.map(p=>p.modulo)).size===CATALOGO.length&&!filas.some(p=>{const c=CATALOGO_BY_ID.get(p.modulo);return !c||typeof p.puede_ver!=='boolean'||typeof p.puede_editar!=='boolean'||p.puede_editar&&!p.puede_ver||(c.adminOnly&&(p.puede_ver||p.puede_editar))})}
async function auditar(cx,req,accion,detalle){await cx.query('INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES(?,?,?,?,?,?)',[req.user.id,req.user.nombre,accion,'Usuarios',detalle,req.ip||null])}
async function guardar(req,res){
  const rol=req.params.rol,filas=req.body?.permisos
  if(!(await rolValido(rol))||rol==='admin'||!validarFilas(filas))return res.status(400).json({error:'Configuración de permisos inválida'})
  const cx=await db.getConnection()
  try{
    await cx.beginTransaction()
    for(const p of filas.filter(p=>!CATALOGO_BY_ID.get(p.modulo)?.adminOnly))await cx.query('INSERT INTO permisos_rol(rol,modulo,puede_ver,puede_editar) VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE puede_ver=VALUES(puede_ver),puede_editar=VALUES(puede_editar)',[rol,p.modulo,p.puede_ver,p.puede_editar])
    await auditar(cx,req,'ACTUALIZAR_ROL',`Permisos modificados para ${rol}`)
    await cx.commit();res.json({ok:true})
  }catch(e){await cx.rollback();console.error(e);res.status(500).json({error:'No fue posible actualizar el rol'})}finally{cx.release()}
}
async function crear(req,res){
  const nombre=String(req.body?.nombre||'').trim(),descripcion=String(req.body?.descripcion||'').trim()
  if(!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,79}$/u.test(nombre)||descripcion.length>255)return res.status(400).json({error:'Nombre de rol inválido (3 a 80 caracteres)'})
  const id='rol_'+require('crypto').randomBytes(9).toString('hex')
  const cx=await db.getConnection()
  try{
    await asegurarTabla();await cx.beginTransaction()
    await cx.query('INSERT INTO roles_personalizados(id,nombre,descripcion) VALUES(?,?,?)',[id,nombre,descripcion])
    for(const m of CATALOGO.filter(m=>!m.adminOnly))await cx.query('INSERT INTO permisos_rol(rol,modulo,puede_ver,puede_editar) VALUES(?,?,0,0)',[id,m.id])
    await auditar(cx,req,'CREAR_ROL',`Rol creado ${nombre} (${id})`)
    await cx.commit();res.status(201).json({id,nombre,descripcion})
  }catch(e){await cx.rollback();res.status(e.code==='ER_DUP_ENTRY'?409:500).json({error:e.code==='ER_DUP_ENTRY'?'El rol ya existe':'No fue posible crear el rol'})}finally{cx.release()}
}
async function actualizar(req,res){
  const id=req.params.rol,nombre=String(req.body?.nombre||'').trim(),descripcion=String(req.body?.descripcion||'').trim()
  if(!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{2,79}$/u.test(nombre)||descripcion.length>255||typeof req.body?.activo!=='boolean')return res.status(400).json({error:'Datos inválidos'})
  try{
    await asegurarTabla()
    const [[r]]=await db.query('SELECT id FROM roles_personalizados WHERE id=?',[id]);if(!r)return res.status(404).json({error:'Rol personalizado no encontrado'})
    if(!req.body.activo){const [[u]]=await db.query('SELECT COUNT(*) n FROM usuarios WHERE rol=? AND activo=1',[id]);if(Number(u.n))return res.status(409).json({error:'Reasigna los usuarios activos antes de desactivar el rol'})}
    await db.query('UPDATE roles_personalizados SET nombre=?,descripcion=?,activo=? WHERE id=?',[nombre,descripcion,req.body.activo,id])
    await db.query('INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES(?,?,?,?,?,?)',[req.user.id,req.user.nombre,'EDITAR_ROL','Usuarios',`Rol ${id}, activo: ${req.body.activo}`,req.ip||null]);res.json({ok:true})
  }catch(e){res.status(e.code==='ER_DUP_ENTRY'?409:500).json({error:e.code==='ER_DUP_ENTRY'?'Nombre duplicado':'No fue posible editar el rol'})}
}
module.exports={ROLES,MODULOS,CATALOGO,efectivos,inicial,efectivo,listar,guardar,crear,actualizar,rolValido,todos,asegurarTabla}
