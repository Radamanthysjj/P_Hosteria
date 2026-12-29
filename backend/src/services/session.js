const crypto = require('crypto')
const db = require('../config/db')
const COOKIE = 'hsl_sesion'
const IDLE_MIN = 30
const HOURS_MAX = 8
const secure = /^https:\/\//i.test(process.env.APP_URL || '')
function parseCookie(req) {
  const cookie = (req.headers.cookie || '').split(';').map(v => v.trim()).find(v => v.startsWith(COOKIE + '='))
  return cookie ? decodeURIComponent(cookie.slice(COOKIE.length + 1)) : null
}
function hash(token) { return crypto.createHash('sha256').update(token).digest('hex') }
function cookieOptions(){return ['Path=/','HttpOnly','SameSite=Strict',...(secure ? ['Secure'] : [])].join('; ')}
async function createSession(req,res,user) {
  const token = crypto.randomBytes(32).toString('base64url')
  const principal = user.rol === 'empleado' ? 'empleado' : 'usuario'
  await db.query(`INSERT INTO auth_sesiones (token_hash,tipo,principal_id,vence,ultima_actividad,ultima_interaccion)
     VALUES (?,?,?,DATE_ADD(NOW(),INTERVAL ? HOUR), NOW(),NOW())`,[hash(token),principal,user.id,HOURS_MAX])
  res.setHeader('Set-Cookie',`${COOKIE}=${token}; ${cookieOptions()}`)
}
function clearCookie(res){res.setHeader('Set-Cookie',`${COOKIE}=; ${cookieOptions()}; Max-Age=0`)}
async function verifySession(req) {
  const token = parseCookie(req)
  if (!token) return null
  const [rows] = await db.query(`SELECT tipo,principal_id FROM auth_sesiones WHERE token_hash=?
    AND vence>NOW() AND COALESCE(ultima_interaccion,ultima_actividad)>DATE_SUB(NOW(),INTERVAL ? MINUTE) LIMIT 1`, [hash(token),IDLE_MIN])
  if (!rows.length) return null
  const s = rows[0]
  let user
  if(s.tipo==='empleado'){
    const [[r]] = await db.query(`SELECT p.id,p.nombre,p.sede_id,s.nombre sede_nombre FROM personal p JOIN sedes s ON s.id=p.sede_id WHERE p.id=? AND p.activo=1`,[s.principal_id])
    if(!r) return null
    user={...r,rol:'empleado',personal_id:r.id}
  } else {
    const [[r]] = await db.query(`SELECT u.id,u.nombre,u.email,u.rol,u.sede_id,s.nombre sede_nombre FROM usuarios u LEFT JOIN sedes s ON s.id=u.sede_id WHERE u.id=? AND u.activo=1`,[s.principal_id])
    if(!r) return null
    user=r
    if(user?.rol?.startsWith('rol_')) {
      const [[customRole]]=await db.query('SELECT nombre FROM roles_personalizados WHERE id=? AND activo=1',[user.rol])
      if(!customRole) return null // un rol desactivado no puede iniciar una sesión
      user.rol_nombre=customRole.nombre
    }
  }
  await db.query('UPDATE auth_sesiones SET ultima_actividad=NOW() WHERE token_hash=?',[hash(token)])
  return user
}
async function destroy(req,res){
  const token=parseCookie(req)
  if(token) await db.query('DELETE FROM auth_sesiones WHERE token_hash=?',[hash(token)])
  clearCookie(res)
}
async function registrarInteraccion(req){
  const token = parseCookie(req)
  if (!token) return
  await db.query(`UPDATE auth_sesiones SET ultima_interaccion=NOW(), vence=DATE_ADD(NOW(),INTERVAL ? HOUR)
    WHERE token_hash=? AND vence>NOW() AND COALESCE(ultima_interaccion,ultima_actividad)>DATE_SUB(NOW(),INTERVAL ? MINUTE)`,[HOURS_MAX,hash(token),IDLE_MIN])
}
module.exports={createSession,verifySession,destroy,clearCookie,parseCookie,registrarInteraccion}
