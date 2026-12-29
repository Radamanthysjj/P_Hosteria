const bcrypt = require('bcrypt')
const {createSession} = require('../services/session')
const db     = require('../config/db')
const { registrarAuditoria } = require('./auditoria')
const { hoyLocal, mesActualLocal, fechaSQL, TZ, horaLocal, desplazarFechaSQL, esTurnoNoche } = require('../utils/fecha')

const { cierreChecklist, codigoTurno } = require('../utils/ventanaChecklist')
const cumplimientoLimpieza = require('../services/cumplimientoLimpieza')

const SOLO_LETRAS = /^[\p{L}]+(?: [\p{L}]+)*$/u


function validarPassword(p) {
  if (!p || p.length < 8)       return 'Mínimo 8 caracteres'
  if (p.length > 20)            return 'Máximo 20 caracteres'
  if (!/[A-Z]/.test(p))         return 'Debe incluir al menos una mayúscula'
  if (!/[a-z]/.test(p))         return 'Debe incluir al menos una minúscula'
  if (!/[0-9]/.test(p))         return 'Debe incluir al menos un número'
  if (!/[^A-Za-z0-9]/.test(p)) return 'Debe incluir al menos un símbolo (!@#$%...)'
  return null
}

// ── AUTH ──────────────────────────────────────────────────────
const MAX_INTENTOS   = 5    // bloquear después de 5 intentos
const BLOQUEO_MIN    = 15   // minutos de bloqueo

exports.login = async (req, res) => {
  const { email, password } = req.body || {}
  if (typeof email !== 'string' || !email.trim() || email.length>150 || typeof password !== 'string' || !password || password.length>1024) return res.status(400).json({ error: 'Usuario y contraseña requeridos' })
  const ip = req.ip
  try {
    // Verificar si la cuenta está bloqueada (más de MAX_INTENTOS en los últimos BLOQUEO_MIN minutos)
    const [intentos] = await db.query(
      `SELECT COUNT(*) AS total FROM login_intentos
       WHERE email=? AND fecha >= DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [email, BLOQUEO_MIN]
    )
    if (intentos[0].total >= MAX_INTENTOS) {
      await registrarAuditoria({
        usuario_id: null, usuario_nombre: email,
        accion: 'LOGIN_BLOQUEADO', modulo: 'Auth',
        detalle: `Cuenta bloqueada por ${intentos[0].total} intentos fallidos en ${BLOQUEO_MIN} minutos | IP: ${ip}`,
        ip
      })
      return res.status(429).json({
        error: `Cuenta bloqueada temporalmente por múltiples intentos fallidos. Intenta de nuevo en ${BLOQUEO_MIN} minutos.`
      })
    }

    // Buscar usuario
    const [rows] = await db.query(
      'SELECT u.*, s.nombre AS sede_nombre FROM usuarios u LEFT JOIN sedes s ON s.id=u.sede_id WHERE u.email=? AND u.activo=TRUE',
      [email]
    )

    const user = rows[0]
    // Misma respuesta y comparación bcrypt para usuario inexistente o clave inválida.
    const passwordOk = await bcrypt.compare(password, user?.password_hash || '$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy')
    if (!user || !passwordOk) {
      await db.query('INSERT INTO login_intentos (email, ip) VALUES (?,?)', [email, ip])
      await registrarAuditoria({usuario_id:user?.id??null,usuario_nombre:user?.nombre??email,
        accion:'LOGIN_FALLIDO',modulo:'Auth',detalle:`Credenciales inválidas | IP: ${ip}`,ip})
      return res.status(401).json({error:'Usuario o contraseña incorrectos.'})
    }

    // Login exitoso — limpiar intentos fallidos y registrar
    await db.query('DELETE FROM login_intentos WHERE email=?', [email])
    try {
      await db.query('UPDATE usuarios SET ultimo_login=NOW() WHERE id=?', [user.id])
    } catch(e) { /* columna puede no existir en BD antigua */ }

    const payload = { id:user.id, nombre:user.nombre, email:user.email, rol:user.rol, sede_id:user.sede_id, sede_nombre:user.sede_nombre }
    await createSession(req,res,payload)
    await registrarAuditoria({
      usuario_id: user.id, usuario_nombre: user.nombre,
      accion: 'LOGIN', modulo: 'Auth',
      detalle: `Login exitoso — Rol: ${user.rol} | IP: ${ip}`, ip
    })
    res.json({ user: payload })
  } catch (e) {
    console.error('ERROR login:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}
exports.me = (req, res) => res.json({ user: req.user })

// ── LOGIN EMPLEADO (PIN) ───────────────────────────────────────
exports.loginEmpleado = async (req, res) => {
  const { personal_id, pin } = req.body
  if (!personal_id || !pin) return res.status(400).json({ error: 'personal_id y PIN requeridos' })
  if (!/^\d+$/.test(pin)) return res.status(400).json({ error: 'El PIN solo debe contener números' })
  if (pin.length < 4) return res.status(400).json({ error: 'El PIN debe tener al menos 4 dígitos' })
  try {
    const [[persona]] = await db.query(
      'SELECT p.*, s.nombre AS sede_nombre FROM personal p JOIN sedes s ON s.id=p.sede_id WHERE p.id=? AND p.activo=1',
      [personal_id]
    )
    if (!persona) return res.status(401).json({ error: 'Empleado no encontrado' })
    if (!persona.pin_hash) return res.status(401).json({ error: 'Este empleado no tiene PIN asignado. Contacta al supervisor.' })
    const ok = await bcrypt.compare(pin, persona.pin_hash)
    if (!ok) return res.status(401).json({ error: 'PIN incorrecto' })
    const payload = {
      id: persona.id, nombre: persona.nombre,
      rol: 'empleado', sede_id: persona.sede_id,
      sede_nombre: persona.sede_nombre, personal_id: persona.id
    }
    await createSession(req,res,payload)
    await registrarAuditoria({ usuario_id: null, usuario_nombre: persona.nombre, accion: 'LOGIN_EMPLEADO', modulo: 'Auth', detalle: `Login con PIN — Empleado: ${persona.nombre}`, ip: req.ip })
    res.json({ user: payload })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// Lista personal para pantalla de login empleado
exports.listarPersonalLogin = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id, nombre, sede_id FROM personal WHERE activo=1 AND pin_hash IS NOT NULL ORDER BY nombre'
    )
    res.json(rows)
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── SEDES ─────────────────────────────────────────────────────
exports.listarSedes = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT s.*, COUNT(p.id) AS total_personal FROM sedes s LEFT JOIN personal p ON p.sede_id=s.id AND p.activo=TRUE WHERE s.activo=TRUE GROUP BY s.id ORDER BY s.nombre'
    )
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.crearSede = async (req, res) => {
  const { nombre, direccion } = req.body
  if (!nombre) return res.status(400).json({ error: 'Nombre requerido' })
  try {
    const [r] = await db.query('INSERT INTO sedes (nombre,direccion) VALUES (?,?)', [nombre, direccion||null])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'CREAR_SEDE', modulo: 'Sedes', detalle: `Sede creada: ${nombre}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, nombre, direccion })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.editarSede = async (req, res) => {
  const { nombre, direccion } = req.body
  try {
    await db.query('UPDATE sedes SET nombre=?,direccion=? WHERE id=?', [nombre, direccion||null, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'EDITAR_SEDE', modulo: 'Sedes', detalle: `Sede editada ID:${req.params.id} → ${nombre}`, ip: req.ip })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.eliminarSede = async (req, res) => {
  try {
    await db.query('UPDATE sedes SET activo=FALSE WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'ELIMINAR_SEDE', modulo: 'Sedes', detalle: `Sede eliminada ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── USUARIOS ──────────────────────────────────────────────────

exports.listarUsuarios = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT u.id,u.nombre,u.email,u.rol,u.activo,u.creado,u.sede_id,s.nombre AS sede_nombre FROM usuarios u LEFT JOIN sedes s ON s.id=u.sede_id ORDER BY u.nombre'
    )
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.crearUsuario = async (req, res) => {
  const { nombre, email, password, rol, sede_id } = req.body
  if (!nombre||!email||!password||!rol) return res.status(400).json({ error: 'Faltan campos obligatorios' })
  if (!SOLO_LETRAS.test(String(nombre||'').trim())) return res.status(400).json({ error: 'El nombre solo debe contener letras y espacios.' })
  if (!(await require('../services/rolesPermisos').rolValido(rol))) return res.status(400).json({ error: 'Rol de usuario no válido o inactivo' })
  const pwError = validarPassword(password)
  if (pwError) return res.status(400).json({ error: pwError })
  try {
    const hash = await bcrypt.hash(password, 10)
    const [r] = await db.query('INSERT INTO usuarios (nombre,email,password_hash,rol,sede_id) VALUES (?,?,?,?,?)',
      [nombre,email,hash,rol,sede_id||null])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'CREAR_USUARIO', modulo: 'Usuarios', detalle: `Usuario creado: ${nombre} (${email}) — Rol: ${rol}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, nombre, email, rol, sede_id })
  } catch (e) {
    if (e.code==='ER_DUP_ENTRY') return res.status(409).json({ error: 'El email ya está registrado' })
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}
exports.editarUsuario = async (req, res) => {
  const { nombre, email, password, rol, sede_id, activo } = req.body
  if (!SOLO_LETRAS.test(String(nombre||'').trim())) return res.status(400).json({ error: 'El nombre solo debe contener letras y espacios.' })
  if (!(await require('../services/rolesPermisos').rolValido(rol))) return res.status(400).json({ error: 'Rol de usuario no válido o inactivo' })
  if (password) {
    const pwError = validarPassword(password)
    if (pwError) return res.status(400).json({ error: pwError })
  }
  try {
    if (password) {
      const hash = await bcrypt.hash(password, 10)
      await db.query('UPDATE usuarios SET nombre=?,email=?,password_hash=?,rol=?,sede_id=?,activo=? WHERE id=?',
        [nombre,email,hash,rol,sede_id||null,activo??true,req.params.id])
    } else {
      await db.query('UPDATE usuarios SET nombre=?,email=?,rol=?,sede_id=?,activo=? WHERE id=?',
        [nombre,email,rol,sede_id||null,activo??true,req.params.id])
    }
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'EDITAR_USUARIO', modulo: 'Usuarios', detalle: `Usuario editado ID:${req.params.id} — ${nombre} (${email}) Rol:${rol}`, ip: req.ip })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
// Lista fija de módulos que se pueden restringir por usuario. Se usa tanto
// para validar lo que el admin configura como para que el frontend sepa
// qué casillas mostrar.
const MODULOS_PERMISOS = require('../services/catalogoModulos.json').map(m=>({id:m.id,label:m.label,adminOnly:m.adminOnly}))
exports.listarModulosPermisos = (req, res) => res.json(MODULOS_PERMISOS)

// GET /usuarios/:id/permisos — trae lo configurado, completando con los
// valores por defecto (permitido) para los módulos que no tengan fila.
exports.obtenerPermisosUsuario = async (req,res) => {
  try {
    const [[u]]=await db.query('SELECT id,rol FROM usuarios WHERE id=?',[req.params.id])
    if(!u)return res.status(404).json({error:'Usuario no encontrado'})
    const {efectivos}=require('../services/rolesPermisos')
    const result=await efectivos(u)
    res.json(result.map(p=>({...p,label:MODULOS_PERMISOS.find(m=>m.id===p.modulo)?.label||p.modulo})))
  }catch(e){console.error(e);res.status(500).json({error:'Error consultando permisos'})}
}

// PUT /usuarios/:id/permisos — { permisos: [{modulo, puede_ver, puede_editar}, ...] }
exports.actualizarPermisosUsuario = async (req, res) => {
  const { permisos } = req.body
  if (!Array.isArray(permisos)) return res.status(400).json({ error: 'permisos debe ser una lista' })
  try {
    for (const p of permisos) {
      if (!MODULOS_PERMISOS.find(m => m.id === p.modulo && !m.adminOnly)) continue
      await db.query(
        `INSERT INTO permisos_usuario (usuario_id, modulo, puede_ver, puede_editar) VALUES (?,?,?,?)
         ON DUPLICATE KEY UPDATE puede_ver=VALUES(puede_ver), puede_editar=VALUES(puede_editar)`,
        [req.params.id, p.modulo, !!p.puede_ver, !!p.puede_editar]
      )
    }
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'PERMISOS_ACTUALIZADOS', modulo: 'Usuarios',
      detalle: `Permisos actualizados para usuario ID ${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// GET /auth/mis-permisos — cada usuario consulta los suyos al entrar, para
// que el menú y las pantallas se ajusten sin tener que volver a iniciar
// sesión cuando el admin cambia algo.
exports.misPermisos = async (req,res) => {
  try {
    const {efectivos}=require('../services/rolesPermisos')
    res.json(await efectivos(req.user))
  }catch(e){console.error(e);res.status(500).json({error:'Error consultando permisos'})}
}

exports.eliminarUsuario = async (req, res) => {
  try {
    await db.query('UPDATE usuarios SET activo=FALSE WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'ELIMINAR_USUARIO', modulo: 'Usuarios', detalle: `Usuario desactivado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── PERSONAL ──────────────────────────────────────────────────
// Identidad y RTN conservan ceros iniciales: siempre cadenas, nunca Number.
const SERVICIOS_PERSONAL = new Set(['limpieza','cocina','lavanderia','sastreria'])
const EMAIL_PERSONAL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
function validarFichaPersonal(body) {
  const identidad = String(body.identidad||'').replace(/[-\s]/g,'')
  const correo = String(body.correo||'').trim().toLowerCase()
  const celular = String(body.celular||'').replace(/[\s-]/g,'')
  const rtn = String(body.rtn||'').replace(/[-\s]/g,'')
  const servicio = String(body.servicio||'').toLowerCase()
  if (!/^\d{13}$/.test(identidad)) return {error:'El número de identidad es obligatorio y debe contener 13 dígitos.'}
  if (correo && (correo.length>254||!EMAIL_PERSONAL.test(correo))) return {error:'Ingresá un correo electrónico válido.'}
  if (celular && !/^\d{8}$/.test(celular)) return {error:'El celular debe contener 8 dígitos.'}
  if (rtn && !/^\d{14}$/.test(rtn)) return {error:'El RTN debe contener 14 dígitos.'}
  if (!SERVICIOS_PERSONAL.has(servicio)) return {error:'Seleccioná un servicio válido.'}
  return {identidad, correo:correo||null,celular:celular||null,rtn:rtn||null,servicio}
}

exports.listarPersonal = async (req, res) => {
  const sedeId = ['admin','jefe_hosteria'].includes(req.user.rol) ? (req.query.sede_id||null) : req.user.sede_id
  try {
    let sql = `SELECT p.*, s.nombre AS sede_nombre, d.nombre AS departamento_nombre
               FROM personal p
               JOIN sedes s ON s.id=p.sede_id
               LEFT JOIN departamentos d ON d.id=p.departamento_id
               WHERE p.activo=TRUE`
    const params = []
    if (sedeId) { sql+=' AND p.sede_id=?'; params.push(sedeId) }
    if (req.query.servicio) { if (!SERVICIOS_PERSONAL.has(String(req.query.servicio))) return res.status(400).json({error:'Servicio no válido.'}); sql+=' AND p.servicio=?';params.push(req.query.servicio) }
    const [rows] = await db.query(sql+' ORDER BY p.nombre', params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.crearPersonal = async (req, res) => {
  const { nombre, sede_id, departamento_id, fecha_ingreso } = req.body
  if (!nombre?.trim() || !sede_id) return res.status(400).json({ error: 'Nombre y sede son obligatorios' })
  if (!SOLO_LETRAS.test(nombre.trim())) return res.status(400).json({ error: 'El nombre solo puede contener letras y espacios' })
  const ficha=validarFichaPersonal(req.body)
  if (ficha.error) return res.status(400).json({error:ficha.error})
  if (!['admin','jefe_hosteria'].includes(req.user.rol) && Number(req.user.sede_id)!==Number(sede_id))
    return res.status(403).json({error:'Solo podés registrar personal de tu sede.'})
  try {
    const [r] = await db.query(`INSERT INTO personal
      (nombre,zona,turno,sede_id,departamento_id,fecha_ingreso,servicio,identidad,correo,celular,rtn)
      VALUES (?,'-',NULL,?,?,?,?,?,?,?,?)`,
      [nombre.trim(),sede_id,departamento_id||null,fecha_ingreso||null,ficha.servicio,ficha.identidad,ficha.correo,ficha.celular,ficha.rtn])
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,
      accion:'CREAR_PERSONAL',modulo:'Personal',detalle:`Empleado creado ID:${r.insertId}`,ip:req.ip})
    res.status(201).json({id:r.insertId,ok:true})
  } catch(e) {
    if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Este número de identidad ya pertenece a un trabajador.'})
    console.error('Crear personal:',e);res.status(500).json({error:'No se pudo registrar el trabajador.'})
  }
}

exports.editarPersonal = async (req,res) => {
  const {nombre,activo,departamento_id,fecha_ingreso}=req.body
  if (!nombre?.trim() || !SOLO_LETRAS.test(nombre.trim()))return res.status(400).json({error:'Ingresá un nombre válido.'})
  const ficha=validarFichaPersonal(req.body)
  if(ficha.error)return res.status(400).json({error:ficha.error})
  try {
    const [[actual]]=await db.query('SELECT sede_id FROM personal WHERE id=?',[req.params.id])
    if(!actual)return res.status(404).json({error:'Trabajador no encontrado.'})
    if(!['admin','jefe_hosteria'].includes(req.user.rol) && Number(actual.sede_id)!==Number(req.user.sede_id))
      return res.status(403).json({error:'No podés modificar trabajadores de otra sede.'})
    await db.query(`UPDATE personal SET nombre=?,activo=?,departamento_id=?,fecha_ingreso=?,
      servicio=?,identidad=?,correo=?,celular=?,rtn=? WHERE id=?`,
      [nombre.trim(),activo??true,departamento_id||null,fecha_ingreso||null,
      ficha.servicio,ficha.identidad,ficha.correo,ficha.celular,ficha.rtn,req.params.id])
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,
      accion:'EDITAR_PERSONAL',modulo:'Personal',detalle:`Ficha laboral actualizada ID:${req.params.id}`,ip:req.ip})
    res.json({ok:true})
  }catch(e){
    if(e.code==='ER_DUP_ENTRY')return res.status(409).json({error:'Este número de identidad ya pertenece a un trabajador.'})
    console.error('Editar personal:',e);res.status(500).json({error:'No se pudo actualizar el trabajador.'})
  }
}

exports.eliminarPersonal = async (req, res) => {
  try {
    await db.query('UPDATE personal SET activo=FALSE WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'ELIMINAR_PERSONAL', modulo: 'Personal', detalle: `Empleado desactivado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.asignarPin = async (req, res) => {
  const { pin } = req.body
  if (!pin || !/^\d+$/.test(pin)) return res.status(400).json({ error: 'El PIN solo debe contener números' })
  if (pin.length < 4) return res.status(400).json({ error: 'El PIN debe tener al menos 4 dígitos' })
  try {
    const hash = await bcrypt.hash(pin, 10)
    await db.query('UPDATE personal SET pin_hash=? WHERE id=?', [hash, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'ASIGNAR_PIN', modulo: 'Personal', detalle: `PIN asignado/cambiado al empleado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.quitarPin = async (req, res) => {
  try {
    await db.query('UPDATE personal SET pin_hash=NULL WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre, accion: 'QUITAR_PIN', modulo: 'Personal', detalle: `PIN removido al empleado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── ASIGNACIONES ──────────────────────────────────────────────
// Consulta masiva para evitar una solicitud de red por cada empleado.
exports.resumenAsignacionesPersonal = async (req,res)=>{
  const sedeId=['admin','jefe_hosteria'].includes(req.user.rol)?(req.query.sede_id||null):req.user.sede_id
  try{
    let sql=`SELECT a.id,a.personal_id,a.zona,a.activo FROM asignaciones a
      JOIN personal p ON p.id=a.personal_id WHERE a.activo=TRUE AND p.activo=TRUE`
    const params=[]
    if(sedeId){sql+=' AND p.sede_id=?';params.push(sedeId)}
    const [rows]=await db.query(sql+' ORDER BY a.personal_id,a.id',params)
    res.json(rows)
  }catch(e){console.error('Resumen asignaciones:',e);res.status(500).json({error:'No se pudo consultar el resumen de asignaciones.'})}
}

exports.listarAsignaciones = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT * FROM asignaciones WHERE personal_id=? AND activo=TRUE ORDER BY id',
      [req.params.personal_id]
    )
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.crearAsignacion = async (req, res) => {
  const { zona } = req.body
  if (!zona) return res.status(400).json({ error: 'Zona requerida' })
  try {
    const [r] = await db.query('INSERT INTO asignaciones (personal_id,zona) VALUES (?,?)',
      [req.params.personal_id, zona])
    res.status(201).json({ id: r.insertId, personal_id: parseInt(req.params.personal_id), zona })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}
exports.eliminarAsignacion = async (req, res) => {
  try {
    await db.query('UPDATE asignaciones SET activo=FALSE WHERE id=?', [req.params.id])
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── ÁREAS ─────────────────────────────────────────────────────
exports.listarAreas = async (req, res) => {
  try {
    const [areas] = await db.query('SELECT * FROM areas ORDER BY orden')
    const filtroActivo = req.query.todos ? '' : 'WHERE activo=TRUE'
    const [items] = await db.query(`SELECT * FROM items_checklist ${filtroActivo} ORDER BY area_id,orden`)
    res.json(areas.map(a => ({ ...a, items: items.filter(i => i.area_id===a.id) })))
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.crearArea = async (req, res) => {
  const { nombre, orden } = req.body
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  try {
    const [r] = await db.query('INSERT INTO areas (nombre, orden) VALUES (?,?)', [nombre.trim(), orden||0])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CREAR_AREA', modulo: 'Checklist', detalle: `Área creada: ${nombre}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, nombre, orden })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.editarArea = async (req, res) => {
  const { nombre, orden } = req.body
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  try {
    await db.query('UPDATE areas SET nombre=?, orden=? WHERE id=?', [nombre.trim(), orden||0, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'EDITAR_AREA', modulo: 'Checklist', detalle: `Área ID ${req.params.id} → ${nombre}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.eliminarArea = async (req, res) => {
  try {
    const [[chk]] = await db.query('SELECT COUNT(*) AS n FROM chequeos WHERE area_id=?', [req.params.id])
    if (chk.n > 0) return res.status(400).json({ error: 'No se puede eliminar: ya tiene checklist registrado. Puedes editarla en su lugar.' })
    await db.query('DELETE FROM areas WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'ELIMINAR_AREA', modulo: 'Checklist', detalle: `Área ID ${req.params.id} eliminada`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.crearItemChecklist = async (req, res) => {
  const { area_id, descripcion, orden } = req.body
  if (!area_id || !descripcion?.trim()) return res.status(400).json({ error: 'area_id y descripción son obligatorios' })
  try {
    const [r] = await db.query('INSERT INTO items_checklist (area_id, descripcion, orden) VALUES (?,?,?)', [area_id, descripcion.trim(), orden||0])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CREAR_ITEM_CHECKLIST', modulo: 'Checklist', detalle: `Ítem creado: ${descripcion}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, area_id, descripcion, orden })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.editarItemChecklist = async (req, res) => {
  const { descripcion, orden, activo } = req.body
  if (!descripcion?.trim()) return res.status(400).json({ error: 'La descripción es obligatoria' })
  try {
    await db.query('UPDATE items_checklist SET descripcion=?, orden=?, activo=? WHERE id=?',
      [descripcion.trim(), orden||0, activo ?? true, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'EDITAR_ITEM_CHECKLIST', modulo: 'Checklist', detalle: `Ítem ID ${req.params.id} → ${descripcion}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// No se borra físicamente: si ya hay checklist histórico con este ítem, se
// desactiva (deja de aparecer para marcar) en vez de perder el historial.
exports.eliminarItemChecklist = async (req, res) => {
  try {
    const [[chk]] = await db.query('SELECT COUNT(*) AS n FROM chequeos WHERE item_id=?', [req.params.id])
    if (chk.n > 0) {
      await db.query('UPDATE items_checklist SET activo=0 WHERE id=?', [req.params.id])
      await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
        accion: 'DESACTIVAR_ITEM_CHECKLIST', modulo: 'Checklist', detalle: `Ítem ID ${req.params.id} desactivado (tenía historial)`, ip: req.ip })
      return res.json({ ok: true, desactivado: true })
    }
    await db.query('DELETE FROM items_checklist WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'ELIMINAR_ITEM_CHECKLIST', modulo: 'Checklist', detalle: `Ítem ID ${req.params.id} eliminado`, ip: req.ip })
    res.json({ ok: true, desactivado: false })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── CHEQUEOS ──────────────────────────────────────────────────
// Resuelve y valida el contexto de una asignación diaria. Esto evita que un
// empleado pueda enviar manualmente otro personal_id y, además, obtiene un
// usuario supervisor válido para las FK de chequeos/observaciones.
async function contextoAsignacion(req, personalId, asignacionId, fecha) {
  const [[asig]] = await db.query(`
    SELECT ad.id, ad.personal_id, ad.fecha, ad.area_ids_json, ad.turno_diario_id, td.sede_id, td.creado_por, td.turno
    FROM asignaciones_diarias ad
    JOIN turnos_diarios td ON td.id = ad.turno_diario_id
    WHERE ad.id=? AND ad.activo=1
    LIMIT 1`, [asignacionId])

  if (!asig) return { error: 'La asignación ya no existe o está inactiva', status: 404 }

  const pid = Number(personalId)
  if (Number(asig.personal_id) !== pid)
    return { error: 'La asignación no corresponde al empleado indicado', status: 403 }

  if (req.user.rol === 'empleado' && Number(req.user.personal_id) !== pid)
    return { error: 'Solo puedes actualizar tus propias tareas', status: 403 }

  if (!['admin','jefe_hosteria'].includes(req.user.rol) && Number(req.user.sede_id)!==Number(asig.sede_id))
    return { error:'La asignación pertenece a otra sede', status:403 }

  // DATE puede venir como Date o string según mysql2.
  const fechaAsig = fechaSQL(asig.fecha)
  if (fecha && fechaAsig !== fechaSQL(fecha))
    return { error: 'La fecha no corresponde a la asignación seleccionada', status: 409 }

  // Se consulta la configuración del turno para todos los roles. La hora
  // del cliente no interviene en la autorización del cierre.
  const codigo=codigoTurno(asig.turno)
  if (!codigo) return { error:'Turno sin horario válido para el checklist', status:409 }
  const [horarios] = await db.query(
    'SELECT codigo,hora_inicio,hora_fin FROM turnos_laborales WHERE departamento_id=1 AND codigo=? AND activo=TRUE ORDER BY id DESC LIMIT 1',
    [codigo]
  )
  if (!horarios.length) return { error:'No hay un horario activo para este turno. Contacta a supervisión.', status:409 }
  const ventana=cierreChecklist(fechaAsig,asig.turno,{[codigo]:[horarios[0].hora_inicio,horarios[0].hora_fin]})
  if (req.user.rol === 'empleado' && !ventana.abierto) return {
    error:`El checklist de este turno está cerrado. Se permite consultar, pero no modificar. Hora límite: ${ventana.limite.replace(' ', ' a las ')} (Honduras).`,
    status:409
  }

  let supervisorId = asig.creado_por || null
  if (supervisorId) {
    const [[u]] = await db.query('SELECT id FROM usuarios WHERE id=? AND activo=TRUE', [supervisorId])
    if (!u) supervisorId = null
  }
  if (!supervisorId) {
    const [[u]] = await db.query(
      `SELECT id FROM usuarios
       WHERE activo=TRUE AND (sede_id=? OR sede_id IS NULL)
       ORDER BY CASE WHEN sede_id=? THEN 0 ELSE 1 END, CASE WHEN rol='admin' THEN 0 ELSE 1 END, id
       LIMIT 1`, [asig.sede_id, asig.sede_id]
    )
    supervisorId = u?.id || null
  }
  if (!supervisorId)
    return { error: 'No hay un supervisor/administrador activo para registrar el checklist', status: 409 }

  return { asig, fecha: fechaAsig, supervisorId, ventana }
}
// Privacidad: el empleado solo consulta las tareas actuales; el turno nocturno
// del día anterior se considera actual únicamente mientras continúa abierto.
async function fechaChecklistVisibleEmpleado(usuario, fecha) {
  if (usuario.rol !== 'empleado') return true
  const hoy = hoyLocal()
  if (fecha === hoy) return true
  const ayer = desplazarFechaSQL(hoy, -1)
  if (fecha !== ayer) return false
  const [turnos] = await db.query(
    `SELECT td.turno FROM turnos_diarios td
     JOIN asignaciones_diarias ad ON ad.turno_diario_id = td.id AND ad.activo=1
     WHERE td.personal_id=? AND td.fecha=? AND LOWER(TRIM(td.turno)) IN ('noche','c','turno c') LIMIT 2`,
    [usuario.personal_id, ayer]
  )
  if (!turnos.length) return false
  const [laborales] = await db.query(
    'SELECT codigo,hora_inicio,hora_fin FROM turnos_laborales WHERE departamento_id=1 AND activo=TRUE'
  )
  const horarios = Object.fromEntries(laborales.map(h=>[h.codigo,[h.hora_inicio,h.hora_fin]]))
  return turnos.some(t => cierreChecklist(ayer,t.turno,horarios).abierto)
}

exports.listarChequeos = async (req, res) => {
  const fecha  = fechaSQL(req.query.fecha || hoyLocal())
  const sedeId = ['admin','jefe_hosteria'].includes(req.user.rol) ? (req.query.sede_id||null) : req.user.sede_id
  try {
    if (!(await fechaChecklistVisibleEmpleado(req.user, fecha)))
      return res.status(403).json({error:'Solo puedes consultar tus checklist del día actual.'})
    let sql = 'SELECT * FROM chequeos WHERE fecha=?'
    const params = [fecha]
    if (sedeId) { sql+=' AND sede_id=?'; params.push(sedeId) }
    if (req.user.rol === 'empleado') { sql += ' AND personal_id=?'; params.push(req.user.personal_id) }
    const [rows] = await db.query(sql+' ORDER BY asig_diaria_id IS NOT NULL, id', params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.toggleChequeo = async (req, res) => {
  const { personal_id, item_id, asignacion_id, completado, no_realizado, fecha } = req.body
  if (!personal_id || !item_id || !asignacion_id)
    return res.status(400).json({ error: 'personal_id, item_id y asignacion_id son requeridos' })
  if (no_realizado) return res.status(403).json({ error:'Para marcar No realizado utilizá la acción administrativa con motivo.' })
  try {
    const ctx = await contextoAsignacion(req, personal_id, asignacion_id, fecha)
    if (ctx.error) return res.status(ctx.status).json({ error: ctx.error })
    const fueraDeTurno=!ctx.ventana.abierto
    const motivo=String(req.body.motivo||'').trim()
    if(fueraDeTurno){
      if(!['admin','jefe_hosteria'].includes(req.user.rol))
        return res.status(403).json({error:'El turno terminó. Solo Administrador General o Jefe de Hostería puede corregirlo.'})
      if(motivo.length<8 || motivo.length>500)
        return res.status(400).json({error:'La corrección fuera del horario requiere motivo de 8 a 500 caracteres.'})
    }
    const f = ctx.fecha

    const [[persona]] = await db.query(
      'SELECT sede_id FROM personal WHERE id=? AND activo=TRUE', [personal_id]
    )
    if (!persona) return res.status(404).json({ error: 'Personal no encontrado' })
    const [[item]] = await db.query(
      'SELECT area_id FROM items_checklist WHERE id=? AND activo=TRUE', [item_id]
    )
    if (!item) return res.status(404).json({ error: 'La tarea no existe o está inactiva' })

    const {idsAreas}=await import('../services/cumplimientoCore.mjs')
    const permitidas=idsAreas(ctx.asig)
    if(permitidas!==null&&!permitidas.includes(Number(item.area_id)))return res.status(403).json({error:'La actividad no pertenece a las áreas asignadas.'})
    const hora = completado ? new Date() : null
    const [existing] = await db.query(
      `SELECT id,completado,no_realizado FROM chequeos
       WHERE personal_id=? AND item_id=? AND fecha=?
         AND (asig_diaria_id=? OR (asig_diaria_id IS NULL AND asignacion_id=?))
       ORDER BY asig_diaria_id IS NOT NULL DESC, id DESC LIMIT 1`,
      [personal_id, item_id, f, asignacion_id, asignacion_id]
    )
    const cambioSobreMarcacion=!!(existing[0] && (Number(existing[0].completado)===1 || Number(existing[0].no_realizado)===1))
    const correccionAdministrativa=req.user.rol!=='empleado' && (fueraDeTurno || cambioSobreMarcacion)
    if(correccionAdministrativa){
      if(!['admin','jefe_hosteria'].includes(req.user.rol))
        return res.status(403).json({error:'Solo Administrador General o Jefe de Hostería puede corregir actividades ya registradas o turnos cerrados.'})
      if(motivo.length<8 || motivo.length>500)
        return res.status(400).json({error:'La corrección administrativa requiere un motivo de 8 a 500 caracteres.'})
    }
    if (existing.length > 0) {
      await db.query(
        `UPDATE chequeos
         SET completado=?, no_realizado=?, hora_completado=?, supervisor_id=?,
             asig_diaria_id=?, turno_diario_id=?
         WHERE id=?`,
        [completado?1:0, no_realizado?1:0, hora, ctx.supervisorId,
         asignacion_id, ctx.asig.turno_diario_id, existing[0].id]
      )
    } else {
      await db.query(
        `INSERT INTO chequeos
          (personal_id,sede_id,item_id,area_id,supervisor_id,asignacion_id,turno_diario_id,asig_diaria_id,fecha,completado,no_realizado,hora_completado)
         VALUES (?,?,?,?,?,NULL,?,?,?,?,?,?)`,
        [personal_id, persona.sede_id, item_id, item.area_id, ctx.supervisorId,
         ctx.asig.turno_diario_id, asignacion_id, f, completado?1:0, no_realizado?1:0, hora]
      )
    }

    if (completado || no_realizado) {
      const [[p]] = await db.query('SELECT nombre FROM personal WHERE id=?', [personal_id])
      const [[it]] = await db.query('SELECT descripcion FROM items_checklist WHERE id=?', [item_id])
      const accion = completado ? 'TAREA_COMPLETADA' : 'TAREA_NO_REALIZADA'
      const estado = completado ? '✓ Completada' : '✕ No realizada'
      await registrarAuditoria({
        usuario_id: req.user.rol === 'empleado' ? null : req.user.id,
        usuario_nombre: req.user.nombre,
        accion, modulo: 'Checklist',
        detalle: `${estado} | Empleado: ${p?.nombre||personal_id} | Tarea: ${it?.descripcion||item_id} | Fecha: ${f}`,
        ip: req.ip
      })
    }
    if(correccionAdministrativa) await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'CORREGIR_CHECKLIST_FUERA_HORARIO',modulo:'Checklist',detalle:`Asignación ${asignacion_id} | Ítem ${item_id} | Marcación ${completado?'realizado':'pendiente'} | Motivo: ${motivo}`,ip:req.ip})
    const [[guardado]] = await db.query(
      `SELECT * FROM chequeos
       WHERE personal_id=? AND item_id=? AND fecha=? AND asig_diaria_id=?
       ORDER BY id DESC LIMIT 1`,
      [personal_id, item_id, f, asignacion_id]
    )
    res.json(guardado || {
      ok: true, personal_id: Number(personal_id), item_id: Number(item_id),
      asig_diaria_id: Number(asignacion_id), fecha: f,
      completado: completado ? 1 : 0, no_realizado: no_realizado ? 1 : 0,
      hora_completado: hora
    })
  } catch (e) {
    console.error('ERROR toggleChequeo:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

// Corrección individual, limitada a administrador general y jefe de Hostería.
exports.marcarItemNoRealizado = async (req, res) => {
  if (!['admin','jefe_hosteria'].includes(req.user.rol))
    return res.status(403).json({ error:'No tienes autorización para esta corrección.' })
  const { personal_id, asignacion_id, item_id, fecha } = req.body
  const motivo=String(req.body.motivo || '').trim()
  if (!personal_id || !asignacion_id || !item_id || motivo.length < 8 || motivo.length > 500)
    return res.status(400).json({ error:'Empleado, asignación, actividad y motivo (8 a 500 caracteres) son obligatorios.' })
  try {
    const ctx=await contextoAsignacion(req, personal_id, asignacion_id, fecha)
    if (ctx.error) return res.status(ctx.status).json({ error:ctx.error })
    const [[item]]=await db.query('SELECT id,area_id,descripcion FROM items_checklist WHERE id=? AND activo=TRUE',[item_id])
    if (!item) return res.status(404).json({error:'Actividad no encontrada'})
    const {idsAreas}=await import('../services/cumplimientoCore.mjs')
    const permitidas=idsAreas(ctx.asig)
    if(permitidas!==null&&!permitidas.includes(Number(item.area_id)))return res.status(403).json({error:'La actividad no pertenece a las áreas asignadas.'})
    const [[persona]]=await db.query('SELECT sede_id FROM personal WHERE id=? AND activo=TRUE',[personal_id])
    if (!persona || (req.user.sede_id && !['admin','jefe_hosteria'].includes(req.user.rol) && Number(persona.sede_id)!==Number(req.user.sede_id)))
      return res.status(404).json({error:'Empleado no encontrado'})
    const [previos]=await db.query(`SELECT id,completado,no_realizado FROM chequeos WHERE personal_id=? AND item_id=? AND fecha=?
      AND (asig_diaria_id=? OR (asig_diaria_id IS NULL AND asignacion_id=?)) ORDER BY asig_diaria_id IS NOT NULL DESC, id DESC LIMIT 1`,
      [personal_id,item_id,ctx.fecha,asignacion_id,asignacion_id])
    const anterior=previos[0]
    if (anterior) await db.query(`UPDATE chequeos SET completado=0,no_realizado=1,hora_completado=NULL,supervisor_id=?,
      asig_diaria_id=?,turno_diario_id=? WHERE id=?`,[ctx.supervisorId,asignacion_id,ctx.asig.turno_diario_id,anterior.id])
    else await db.query(`INSERT INTO chequeos
      (personal_id,sede_id,item_id,area_id,supervisor_id,asignacion_id,turno_diario_id,asig_diaria_id,fecha,completado,no_realizado,hora_completado)
      VALUES (?,?,?,?,?,NULL,?,?,?,0,1,NULL)`,[personal_id,persona.sede_id,item_id,item.area_id,ctx.supervisorId,ctx.asig.turno_diario_id,asignacion_id,ctx.fecha])
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'ITEM_NO_REALIZADO',modulo:'Checklist',
      detalle:`Asignación ${asignacion_id} | Actividad ${item.id}: ${item.descripcion} | Antes: ${anterior?.completado?'realizado':anterior?.no_realizado?'no realizado':'pendiente'} | Después: no realizado | Motivo: ${motivo}`,ip:req.ip})
    res.json({ok:true})
  } catch(e) {console.error('ERROR marcarItemNoRealizado:',e.message);res.status(500).json({error:'No se pudo registrar la corrección.'})}
}

exports.marcarAreaNoRealizada = async (req, res) => {
  if (!['admin','jefe_hosteria'].includes(req.user.rol)) return res.status(403).json({ error:'Solo el Administrador General o el Jefe de Hostería puede marcar No realizado.' })
  const motivo = String(req.body.motivo || '').trim()
  if (motivo.length < 8 || motivo.length > 500) return res.status(400).json({ error:'Indicá un motivo de entre 8 y 500 caracteres.' })
  const { personal_id, area_id, asignacion_id, fecha } = req.body
  const f = fecha || hoyLocal()
  try {
    const [[persona]] = await db.query('SELECT sede_id FROM personal WHERE id=?', [personal_id])
    if (!persona) return res.status(404).json({ error: 'Personal no encontrado' })
    const ctx = await contextoAsignacion(req, personal_id, asignacion_id, fecha)
    if (ctx.error) return res.status(ctx.status).json({ error: ctx.error })
    const supervisorId = ctx.supervisorId
    const fechaReal = ctx.fecha
    const {idsAreas}=await import('../services/cumplimientoCore.mjs')
    const permitidas=idsAreas(ctx.asig)
    if(permitidas!==null&&!permitidas.includes(Number(area_id)))return res.status(403).json({error:'El área no pertenece a la asignación.'})
    const [items] = await db.query('SELECT * FROM items_checklist WHERE area_id=? AND activo=TRUE', [area_id])
    for (const item of items) {
      const [existing] = await db.query(
        `SELECT id FROM chequeos
         WHERE personal_id=? AND item_id=? AND fecha=?
           AND (asig_diaria_id=? OR (asig_diaria_id IS NULL AND asignacion_id=?))
         ORDER BY asig_diaria_id IS NOT NULL DESC, id DESC LIMIT 1`,
        [personal_id, item.id, fechaReal, asignacion_id, asignacion_id]
      )
      if (existing.length > 0) {
        await db.query(
          `UPDATE chequeos SET completado=0, no_realizado=1, hora_completado=NULL,
             supervisor_id=?, asig_diaria_id=?, turno_diario_id=? WHERE id=?`,
          [supervisorId, asignacion_id, ctx.asig.turno_diario_id, existing[0].id]
        )
      } else {
        await db.query(
          `INSERT INTO chequeos
            (personal_id,sede_id,item_id,area_id,supervisor_id,asignacion_id,turno_diario_id,asig_diaria_id,fecha,completado,no_realizado,hora_completado)
           VALUES (?,?,?,?,?,NULL,?,?,?,0,1,NULL)`,
          [personal_id, persona.sede_id, item.id, area_id, supervisorId, ctx.asig.turno_diario_id, asignacion_id, fechaReal]
        )
      }
    }
    const [[p]] = await db.query('SELECT nombre FROM personal WHERE id=?', [personal_id])
    const [[a]] = await db.query('SELECT nombre FROM areas WHERE id=?', [area_id])
    await registrarAuditoria({
      usuario_id: req.user.rol === 'empleado' ? null : req.user.id,
      usuario_nombre: req.user.nombre,
      accion: 'AREA_NO_REALIZADA',
      modulo: 'Checklist',
      detalle: `Área marcada como no realizada | Empleado: ${p?.nombre||personal_id} | Área: ${a?.nombre||area_id} | Fecha: ${fechaReal} | Motivo: ${motivo}`,
      ip: req.ip
    })
    res.json({ ok: true })
  } catch (e) {
    console.error('ERROR marcarAreaNoRealizada:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

exports.marcarAsignacionNoRealizada = async (req, res) => {
  if (!['admin','jefe_hosteria'].includes(req.user.rol)) return res.status(403).json({ error:'Solo el Administrador General o el Jefe de Hostería puede marcar No realizado.' })
  const motivo = String(req.body.motivo || '').trim()
  if (motivo.length < 8 || motivo.length > 500) return res.status(400).json({ error:'Indicá un motivo de entre 8 y 500 caracteres.' })
  const { personal_id, asignacion_id, fecha } = req.body
  const f = fecha || hoyLocal()
  try {
    const [[persona]] = await db.query('SELECT sede_id FROM personal WHERE id=?', [personal_id])
    if (!persona) return res.status(404).json({ error: 'Personal no encontrado' })
    const ctx = await contextoAsignacion(req, personal_id, asignacion_id, fecha)
    if (ctx.error) return res.status(ctx.status).json({ error: ctx.error })
    const supervisorId = ctx.supervisorId
    const fechaReal = ctx.fecha
    const {idsAreas}=await import('../services/cumplimientoCore.mjs')
    const permitidas=idsAreas(ctx.asig)
    const [catalogo] = await db.query('SELECT * FROM items_checklist WHERE activo=TRUE')
    const items=permitidas===null?catalogo:catalogo.filter(i=>permitidas.includes(Number(i.area_id)))
    for (const item of items) {
      const [existing] = await db.query(
        `SELECT id FROM chequeos
         WHERE personal_id=? AND item_id=? AND fecha=?
           AND (asig_diaria_id=? OR (asig_diaria_id IS NULL AND asignacion_id=?))
         ORDER BY asig_diaria_id IS NOT NULL DESC, id DESC LIMIT 1`,
        [personal_id, item.id, fechaReal, asignacion_id, asignacion_id]
      )
      if (existing.length > 0) {
        await db.query(
          `UPDATE chequeos SET completado=0, no_realizado=1, hora_completado=NULL,
             supervisor_id=?, asig_diaria_id=?, turno_diario_id=? WHERE id=?`,
          [supervisorId, asignacion_id, ctx.asig.turno_diario_id, existing[0].id]
        )
      } else {
        await db.query(
          `INSERT INTO chequeos
            (personal_id,sede_id,item_id,area_id,supervisor_id,asignacion_id,turno_diario_id,asig_diaria_id,fecha,completado,no_realizado,hora_completado)
           VALUES (?,?,?,?,?,NULL,?,?,?,0,1,NULL)`,
          [personal_id, persona.sede_id, item.id, item.area_id, supervisorId, ctx.asig.turno_diario_id, asignacion_id, fechaReal]
        )
      }
    }
    const [[p]] = await db.query('SELECT nombre FROM personal WHERE id=?', [personal_id])
    await registrarAuditoria({
      usuario_id: req.user.rol === 'empleado' ? null : req.user.id,
      usuario_nombre: req.user.nombre,
      accion: 'ASIGNACION_NO_REALIZADA',
      modulo: 'Checklist',
      detalle: `Asignación completa marcada como no realizada | Empleado: ${p?.nombre||personal_id} | Fecha: ${fechaReal} | Motivo: ${motivo}`,
      ip: req.ip
    })
    res.json({ ok: true })
  } catch (e) {
    console.error('ERROR marcarAsignacionNoRealizada:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

exports.resetChequeos = async (req, res) => {
  const fecha  = req.query.fecha || hoyLocal()
  const sedeId = ['admin','jefe_hosteria'].includes(req.user.rol) ? req.query.sede_id : req.user.sede_id
  try {
    let sql = 'DELETE FROM chequeos WHERE fecha=?'
    const params = [fecha]
    if (sedeId) { sql+=' AND sede_id=?'; params.push(sedeId) }
    const [r] = await db.query(sql, params)
    res.json({ ok: true, eliminados: r.affectedRows })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── OBSERVACIONES ─────────────────────────────────────────────
exports.listarObs = async (req, res) => {
  const fecha  = fechaSQL(req.query.fecha || hoyLocal())
  const sedeId = ['admin','jefe_hosteria'].includes(req.user.rol) ? (req.query.sede_id||null) : req.user.sede_id
  try {
    if (!(await fechaChecklistVisibleEmpleado(req.user, fecha)))
      return res.status(403).json({error:'Solo puedes consultar tus checklist del día actual.'})
    let sql = 'SELECT * FROM observaciones WHERE fecha=?'
    const params = [fecha]
    if (sedeId) { sql+=' AND sede_id=?'; params.push(sedeId) }
    if (req.user.rol === 'empleado') { sql+=' AND personal_id=?'; params.push(req.user.personal_id) }
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

exports.guardarObs = async (req, res) => {
  const { personal_id, asignacion_id, texto, fecha } = req.body
  if (!personal_id || !asignacion_id || !texto?.trim())
    return res.status(400).json({ error: 'personal_id, asignacion_id y observación son requeridos' })
  try {
    const ctx = await contextoAsignacion(req, personal_id, asignacion_id, fecha)
    if (ctx.error) return res.status(ctx.status).json({ error: ctx.error })
    const [[persona]] = await db.query('SELECT sede_id FROM personal WHERE id=? AND activo=TRUE', [personal_id])
    if (!persona) return res.status(404).json({ error: 'Personal no encontrado' })
    const [existing] = await db.query(
      'SELECT id FROM observaciones WHERE personal_id=? AND fecha=? AND asignacion_id=?',
      [personal_id, ctx.fecha, asignacion_id]
    )
    if (existing.length > 0) {
      await db.query('UPDATE observaciones SET texto=?, supervisor_id=?, creado=NOW() WHERE id=?',
        [texto.trim(), ctx.supervisorId, existing[0].id])
    } else {
      await db.query(
        'INSERT INTO observaciones (personal_id,sede_id,supervisor_id,asignacion_id,fecha,texto) VALUES (?,?,?,?,?,?)',
        [personal_id, persona.sede_id, ctx.supervisorId, asignacion_id, ctx.fecha, texto.trim()]
      )
    }
    res.json({ ok: true })
  } catch (e) {
    console.error('ERROR guardarObs:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

exports.eliminarObs = async (req, res) => {
  try {
    await db.query('DELETE FROM observaciones WHERE id=?', [req.params.id])
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── REPORTE ───────────────────────────────────────────────────
exports.reporte = async (req, res) => {
  const fecha = req.query.fecha || hoyLocal()
  try {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(Date.parse(fecha+'T00:00:00Z'))||new Date(fecha+'T00:00:00Z').toISOString().slice(0,10)!==fecha)
      return res.status(400).json({error:'Fecha inválida'})
    const sede = cumplimientoLimpieza.sedeAutorizada(req.user,req.query.sede_id)
    res.json(await cumplimientoLimpieza.diario(db,{fecha,sede,incluirArrastre:req.query.exacta!=='1'}))
  } catch(e) {
    console.error('ERROR reporte:', e.message)
    res.status(e.status||500).json({error:e.status?e.message:'Error interno del servidor.'})
  }
}

// ── TURNOS DIARIOS ────────────────────────────────────────────

// GET /turnos-diarios?fecha=&sede_id=
// Turno Noche/C corre de 8:00 PM a 6:00 AM del día siguiente. Antes de esa
// hora de corte, el turno de la noche anterior sigue activo y debe seguir
// apareciendo (con su fecha original) cuando se consulta "hoy".
exports.listarTurnosDiarios = async (req, res) => {
  const { fecha, sede_id } = req.query
  const f = fecha || hoyLocal()
  // También tratar como "hoy" una fecha explícita igual a la fecha local.
  // Esto es importante para el portal del empleado durante el turno Noche.
  const esConsultaDeHoy = !fecha || fecha === hoyLocal()
  // El empleado nunca puede solicitar listados de turnos históricos.
  // Una noche C activa se incluye en la respuesta de HOY desde el servidor.
  if (req.user.rol === 'empleado' && !esConsultaDeHoy)
    return res.status(403).json({error:'El portal del empleado solo muestra asignaciones de hoy.'})
  try {
    let sql = `
      SELECT td.id, td.personal_id, td.fecha, td.turno, td.sede_id, td.creado_por,
             p.nombre AS personal_nombre, p.servicio,
             s.nombre AS sede_nombre
      FROM turnos_diarios td
      JOIN personal p ON p.id = td.personal_id
      JOIN sedes s ON s.id = td.sede_id
      WHERE td.fecha = ?`
    const params = [f]
    if (sede_id && ['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND td.sede_id = ?'; params.push(sede_id) }
    else if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND td.sede_id = ?'; params.push(req.user.sede_id) }
    if (req.user.rol === 'empleado') { sql += ' AND td.personal_id = ?'; params.push(req.user.personal_id) }
    sql += ' ORDER BY p.nombre'
    let [turnos] = await db.query(sql, params)

    // La continuidad del turno nocturno usa su horario configurado,
    // incluido el margen de 15 minutos, no una hora fija en la interfaz.
    const [laborales] = await db.query('SELECT codigo,hora_inicio,hora_fin FROM turnos_laborales WHERE departamento_id=1 AND activo=TRUE')
    const horarios=Object.fromEntries(laborales.map(h=>[h.codigo,[h.hora_inicio,h.hora_fin]]))
    const ayer=desplazarFechaSQL(f,-1)
    const nocheVigente=esConsultaDeHoy && cierreChecklist(ayer,'C',horarios).abierto
    if (esConsultaDeHoy && nocheVigente) {
      let sqlAyer = sql.replace('WHERE td.fecha = ?', "WHERE td.fecha = ? AND LOWER(TRIM(td.turno)) IN ('noche','c','turno c')")
      const paramsAyer = [ayer, ...params.slice(1)]
      const [turnosNoche] = await db.query(sqlAyer, paramsAyer)
      turnos = [...turnosNoche, ...turnos]
    }

    // Cargar asignaciones de cada turno por separado
    const ids = turnos.map(t => t.id)
    const {idsAreas}=await import('../services/cumplimientoCore.mjs')
    let asigMap = {}
    if (ids.length) {
      const [asigs] = await db.query(
        'SELECT * FROM asignaciones_diarias WHERE turno_diario_id IN (?) AND activo = 1',
        [ids]
      )
      asigs.forEach(a => {
        if (!asigMap[a.turno_diario_id]) asigMap[a.turno_diario_id] = []
        asigMap[a.turno_diario_id].push({ id: a.id, zona: a.zona, area_ids: idsAreas(a) })
      })
    }

    const data = turnos.map(t => {
      const fechaTurno = fechaSQL(t.fecha)
      const ventana = cierreChecklist(fechaTurno,t.turno,horarios)
      const continua = esConsultaDeHoy && fechaTurno !== f && esTurnoNoche(t.turno) && nocheVigente
      return {
        ...t,
        turno: cumplimientoLimpieza.nombreTurno(t.turno),
        fecha: fechaTurno,
        turno_no_iniciado: !!(ventana.inicio && require('../utils/fecha').fechaHoraLocalSQL() < ventana.inicio),
        continua_del_dia_anterior: continua,
        activo_hasta: continua ? ventana.limite.slice(11,16) : null,
        puede_editar: req.user.rol==='empleado' ? ventana.abierto : true,
        turno_cerrado: !ventana.abierto,
        limite_edicion: ventana?.limite || null,
        asignaciones: asigMap[t.id] || []
      }
    })
    res.json(data)
  } catch(e) {
    console.error('ERROR listarTurnosDiarios:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

// POST /turnos-diarios { personal_id, fecha, turno, asignaciones:[{zona,area_ids:[1,2]}] } (también acepta strings antiguos)
exports.crearTurnoDiario = async (req, res) => {
  const { personal_id, fecha, turno, sede_id, asignaciones = [] } = req.body
  if (!personal_id || !fecha || !turno) return res.status(400).json({ error: 'personal_id, fecha y turno son obligatorios' })
  try {
    const [[personaDestino]] = await db.query('SELECT sede_id,servicio FROM personal WHERE id=? AND activo=1',[personal_id])
    if (!personaDestino || personaDestino.servicio!=='limpieza')
      return res.status(400).json({error:'Turnos del día es exclusivo para personal de Limpieza.'})
    if (!['admin','jefe_hosteria'].includes(req.user.rol) && Number(personaDestino.sede_id)!==Number(req.user.sede_id))
      return res.status(403).json({error:'El empleado pertenece a otra sede.'})
    // Obtener sede del personal si no viene en el body y el usuario es admin sin sede
    const sid = personaDestino.sede_id
    if (!sid) return res.status(400).json({ error: 'No se pudo determinar la sede' })
    // Upsert turno diario
    const [existing] = await db.query('SELECT id FROM turnos_diarios WHERE personal_id=? AND fecha=?', [personal_id, fecha])
    let turnoId
    if (existing.length) {
      turnoId = existing[0].id
      // No destruir asignaciones que tengan fotografías o revisiones de supervisor.
      const [[conEvidencia]] = await db.query(`SELECT COUNT(*) AS total FROM asignaciones_diarias ad
        WHERE ad.turno_diario_id=? AND
        (EXISTS (SELECT 1 FROM limpieza_evidencias e WHERE e.asignacion_id=ad.id) OR
         EXISTS (SELECT 1 FROM limpieza_evidencia_revisiones r WHERE r.asignacion_id=ad.id))`,[turnoId])
      if (Number(conEvidencia.total)>0)return res.status(409).json({error:'Esta programación ya tiene evidencias o revisiones. No se puede reemplazar eliminando sus asignaciones; contactá al supervisor para gestionar el cambio.'})
      const [[conChecklist]]=await db.query(`SELECT COUNT(*) total FROM asignaciones_diarias ad
        WHERE ad.turno_diario_id=? AND EXISTS(SELECT 1 FROM chequeos c
          WHERE COALESCE(c.asig_diaria_id,c.asignacion_id)=ad.id AND c.personal_id=ad.personal_id AND c.fecha=ad.fecha
          AND (c.completado=1 OR c.no_realizado=1))`,[turnoId])
      if(Number(conChecklist.total)>0)return res.status(409).json({error:'Esta programación tiene actividades registradas. No se puede reemplazar eliminando sus asignaciones. Corrige las marcaciones desde Checklist.'})
      await db.query('UPDATE turnos_diarios SET turno=?, sede_id=?, creado_por=? WHERE id=?', [turno, sid, req.user.id, turnoId])
      await db.query('DELETE FROM asignaciones_diarias WHERE turno_diario_id=?', [turnoId])
    } else {
      const [r] = await db.query(
        'INSERT INTO turnos_diarios (personal_id, fecha, turno, sede_id, creado_por) VALUES (?,?,?,?,?)',
        [personal_id, fecha, turno, sid, req.user.id]
      )
      turnoId = r.insertId
    }
    // Insertar asignaciones del día
    for (const entrada of asignaciones) {
      const zona = typeof entrada === 'string' ? entrada.trim() : String(entrada?.zona || '').trim()
      if (!zona) continue
      const areaIds = Array.isArray(entrada?.area_ids)
        ? [...new Set(entrada.area_ids.map(Number).filter(Number.isInteger))]
        : null
      await db.query(
        'INSERT INTO asignaciones_diarias (turno_diario_id, personal_id, fecha, zona, area_ids_json) VALUES (?,?,?,?,?)',
        [turnoId, personal_id, fecha, zona, areaIds ? JSON.stringify(areaIds) : null]
      )
    }
    const { registrarAuditoria } = require('./auditoria')
    await registrarAuditoria({
      usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'TURNO_ASIGNADO', modulo: 'Personal',
      detalle: `Turno ${turno} asignado a personal_id ${personal_id} para ${fecha} con ${asignaciones.length} área(s)`,
      ip: req.ip
    })
    res.status(201).json({ ok: true, turno_diario_id: turnoId })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// DELETE /turnos-diarios/:id
exports.eliminarTurnoDiario = async (req, res) => {
  try {
    const [[conEvidencia]] = await db.query(`SELECT COUNT(*) AS total FROM asignaciones_diarias ad
      WHERE ad.turno_diario_id=? AND
      (EXISTS (SELECT 1 FROM limpieza_evidencias e WHERE e.asignacion_id=ad.id) OR
       EXISTS (SELECT 1 FROM limpieza_evidencia_revisiones r WHERE r.asignacion_id=ad.id))`,[req.params.id])
    if(Number(conEvidencia.total)>0)return res.status(409).json({error:'No se puede eliminar una programación con evidencias o revisiones registradas.'})
    const [[conChecklist]]=await db.query(`SELECT COUNT(*) total FROM asignaciones_diarias ad
      WHERE ad.turno_diario_id=? AND EXISTS(SELECT 1 FROM chequeos c
        WHERE COALESCE(c.asig_diaria_id,c.asignacion_id)=ad.id AND c.personal_id=ad.personal_id AND c.fecha=ad.fecha
        AND (c.completado=1 OR c.no_realizado=1))`,[req.params.id])
    if(Number(conChecklist.total)>0)return res.status(409).json({error:'No se puede eliminar una programación con actividades registradas.'})
    await db.query('DELETE FROM turnos_diarios WHERE id=?', [req.params.id])
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// GET /turnos-diarios/personal/:personal_id?mes=2026-06
exports.historialTurnosPersonal = async (req, res) => {
  if (req.user.rol === 'empleado') return res.status(403).json({error:'El historial de turnos está reservado a supervisión.'})
  const { mes } = req.query
  const m = mes || mesActualLocal()
  try {
    const [rows] = await db.query(`
      SELECT td.*, JSON_ARRAYAGG(JSON_OBJECT('id',ad.id,'zona',ad.zona,'area_ids_json',ad.area_ids_json)) AS asigs_raw
      FROM turnos_diarios td
      LEFT JOIN asignaciones_diarias ad ON ad.turno_diario_id=td.id AND ad.activo=1
      WHERE td.personal_id=? AND DATE_FORMAT(td.fecha,'%Y-%m')=?
      GROUP BY td.id ORDER BY td.fecha DESC`, [req.params.personal_id, m])
    res.json(rows.map(r => ({ ...r, asignaciones: JSON.parse(r.asigs_raw||'[]').filter(a=>a.id).map(a => ({...a, area_ids: (()=>{ try{return a.area_ids_json?JSON.parse(a.area_ids_json):null}catch{return null}})()})) })))
  } catch(e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// GET /dashboard/historico?mes=2026-06&sede_id=
exports.historicoMensual = async (req, res) => {
  const m = req.query.mes || mesActualLocal()
  try {
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m))return res.status(400).json({error:'Mes inválido'})
    const [y,n]=m.split('-').map(Number)
    const hasta=`${n===12?y+1:y}-${String(n===12?1:n+1).padStart(2,'0')}-01`
    const sede=cumplimientoLimpieza.sedeAutorizada(req.user,req.query.sede_id)
    res.json(await cumplimientoLimpieza.porFecha(db,{desde:m+'-01',hasta,sede}))
  } catch(e) { res.status(e.status||500).json({ error: e.status?e.message:'Error interno del servidor.' }) }
}

// ── RECUPERACIÓN DE CUENTA ────────────────────────────────────
const crypto = require('crypto')
const { enviarCorreo, verificarConexion } = require('../config/mailer')

function obtenerUrlPublica() {
  // Nunca construir enlaces sensibles desde Host, Origin o X-Forwarded-* enviados por clientes.
  const configurada = String(process.env.APP_URL || '').trim()
  if (!/^https?:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(configurada)) {
    throw new Error('APP_URL requiere una URL explícita y válida para la recuperación de contraseñas.')
  }
  return configurada.replace(/\/$/, '')
}

// GET /admin/correo/estado — solo admin, para autodiagnosticar la configuración
// de Gmail sin tener que revisar logs del servidor por SSH.
exports.verificarCorreo = async (req, res) => {
  const r = await verificarConexion()
  res.json(r)
}


// POST /admin/correo/prueba — envía un mensaje real al correo del administrador.
exports.probarCorreo = async (req, res) => {
  try {
    const [[usuario]] = await db.query('SELECT email, nombre FROM usuarios WHERE id=? LIMIT 1', [req.user.id])
    const destino = usuario?.email || req.user?.email
    if (!destino) return res.status(400).json({ ok: false, error: 'El administrador no tiene un correo registrado.' })

    const { enviado, error, messageId } = await enviarCorreo({
      para: destino,
      asunto: 'Prueba de correo — Sistema Hospital',
      html: `<div style="font-family:Arial,sans-serif"><h2>Prueba de correo correcta</h2><p>Hola ${usuario?.nombre || req.user?.nombre || 'Administrador'}, este mensaje confirma que el sistema puede enviar correos de recuperación.</p><p>Fecha: ${new Date().toISOString()}</p></div>`
    })
    if (!enviado) return res.status(502).json({ ok: false, error })
    res.json({ ok: true, mensaje: `Correo de prueba enviado a ${destino}`, messageId })
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message })
  }
}

// POST /auth/recuperar  { email }
exports.solicitarRecuperacion = async (req, res) => {
  const { email } = req.body
  if (!email) return res.status(400).json({ error: 'Email requerido' })
  const respuestaGenerica = { ok: true, mensaje: 'Contacta al administrador.' }

  try {
    const [rows] = await db.query(
      'SELECT id, nombre, email FROM usuarios WHERE email=? AND activo=TRUE', [email]
    )
    if (!rows.length) {
      // No se le revela nada al solicitante (mismo mensaje genérico), pero
      // sí queda registro interno para que el admin pueda diagnosticar por
      // qué "no llegó el correo" — normalmente porque el correo escrito no
      // coincide con ningún usuario del sistema.
      await registrarAuditoria({ usuario_id: null, usuario_nombre: 'Desconocido',
        accion: 'RECUPERACION_SOLICITADA', modulo: 'Auth',
        detalle: `Solicitud de recuperación para "${email}" — no coincide con ningún usuario activo del sistema`,
        ip: req.ip }).catch(()=>{})
      return res.json(respuestaGenerica)
    }

    const user = rows[0]

    // Verificar si la cuenta está efectivamente bloqueada
    const [intentos] = await db.query(
      `SELECT COUNT(*) AS total FROM login_intentos
       WHERE email=? AND fecha >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`,
      [email]
    )
    // Generar token aunque no esté bloqueado (para cambio de contraseña también)

    // Invalidar tokens anteriores
    await db.query('UPDATE recovery_tokens SET usado=TRUE WHERE usuario_id=?', [user.id])

    // Crear token seguro
    const token = crypto.randomBytes(32).toString('hex')
    const expira = new Date(Date.now() + 60 * 60 * 1000) // 1 hora

    await db.query(
      'INSERT INTO recovery_tokens (usuario_id, token, expira) VALUES (?,?,?)',
      [user.id, crypto.createHash('sha256').update(token).digest('hex'), expira]
    )

    // URL base del sistema
    const baseUrl = obtenerUrlPublica()
    const enlace  = `${baseUrl}/recuperar/${token}`

    // HTML del correo
    const html = `
<!DOCTYPE html>
<html>
<head><meta charset="UTF-8"/></head>
<body style="font-family:'Segoe UI',Arial,sans-serif;background:#f1f5f9;margin:0;padding:20px;">
  <div style="max-width:520px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#1e3a5f,#2563eb);padding:32px;text-align:center;">
      <div style="font-size:40px;margin-bottom:10px;">🏥</div>
      <h1 style="color:#fff;font-size:20px;margin:0;font-weight:700;">HSL Hostería · Hospital San Lorenzo</h1>
      <p style="color:#93c5fd;font-size:13px;margin:6px 0 0;">Recuperación de acceso</p>
    </div>
    <div style="padding:32px;">
      <p style="color:#334155;font-size:15px;margin:0 0 8px;">Hola, <strong>${user.nombre}</strong></p>
      <p style="color:#64748b;font-size:14px;line-height:1.6;margin:0 0 24px;">
        Recibimos una solicitud para desbloquear tu cuenta en el HSL Hostería · Hospital San Lorenzo.
        Haz clic en el botón de abajo para recuperar el acceso.
      </p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${enlace}"
           style="background:#2563eb;color:#fff;text-decoration:none;padding:14px 32px;border-radius:10px;font-weight:700;font-size:15px;display:inline-block;">
          🔓 Desbloquear mi cuenta
        </a>
      </div>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin:20px 0;">
        <p style="color:#64748b;font-size:12px;margin:0 0 4px;font-weight:600;">⏱ Este enlace es válido por 1 hora</p>
        <p style="color:#64748b;font-size:12px;margin:0;">Si no solicitaste este desbloqueo, ignora este correo. Tu cuenta permanece segura.</p>
      </div>
      <p style="color:#94a3b8;font-size:11px;margin:16px 0 0;text-align:center;">
        Si el botón no funciona, copia este enlace en tu navegador:<br/>
        <span style="color:#2563eb;word-break:break-all;">${enlace}</span>
      </p>
    </div>
    <div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:16px;text-align:center;">
      <p style="color:#94a3b8;font-size:11px;margin:0;">HSL Hostería · Hospital San Lorenzo — Correo automático, no responder</p>
    </div>
  </div>
</body>
</html>`

    const { enviado, error: errorCorreo } = await enviarCorreo({
      para: user.email,
      asunto: '🔓 Desbloqueo de cuenta — Sistema Hospital',
      html
    })

    await registrarAuditoria({
      usuario_id: user.id, usuario_nombre: user.nombre,
      accion: 'RECUPERACION_SOLICITADA', modulo: 'Auth',
      detalle: `Solicitud de recuperación enviada a ${email} — Correo ${enviado ? 'enviado' : 'falló: ' + errorCorreo}`,
      ip: req.ip
    })

    res.json(respuestaGenerica)
  } catch (e) {
    console.error('ERROR recuperación:', e.message)
    res.json(respuestaGenerica) // no revelar el error
  }
}

// GET /auth/verificar-token/:token
exports.verificarToken = async (req, res) => {
  const { token } = req.params
  try {
    const [rows] = await db.query(
      `SELECT rt.*, u.nombre, u.email FROM recovery_tokens rt
       JOIN usuarios u ON u.id=rt.usuario_id
       WHERE rt.token=? AND rt.usado=FALSE AND rt.expira > NOW()`,
      [crypto.createHash('sha256').update(String(token)).digest('hex')]
    )
    if (!rows.length) return res.status(400).json({ valido: false, error: 'El enlace no es válido o ha expirado.' })
    res.json({ valido: true, nombre: rows[0].nombre, email: rows[0].email })
  } catch (e) { res.status(500).json({ valido: false, error: e.message }) }
}

// POST /auth/desbloquear/:token  { nueva_password? }
exports.desbloquearConToken = async (req, res) => {
  const { token } = req.params
  const { nueva_password } = req.body
  try {
    const [rows] = await db.query(
      `SELECT rt.*, u.nombre, u.email FROM recovery_tokens rt
       JOIN usuarios u ON u.id=rt.usuario_id
       WHERE rt.token=? AND rt.usado=FALSE AND rt.expira > NOW()`,
      [crypto.createHash('sha256').update(String(token)).digest('hex')]
    )
    if (!rows.length) return res.status(400).json({ error: 'El enlace no es válido o ha expirado.' })

    const rec = rows[0]

    // Validar ANTES de consumir el token. Antes, una contraseña inválida
    // marcaba el enlace como usado y obligaba a solicitar otro correo.
    if (nueva_password) {
      const err = validarPassword(nueva_password)
      if (err) return res.status(400).json({ error: err })
    }

    const conn = await db.getConnection()
    try {
      await conn.beginTransaction()
      if (nueva_password) {
        const hash = await bcrypt.hash(nueva_password, 10)
        await conn.query('UPDATE usuarios SET password_hash=? WHERE id=?', [hash, rec.usuario_id])
      }
      await conn.query('DELETE FROM login_intentos WHERE email=?', [rec.email])
      await conn.query('UPDATE recovery_tokens SET usado=TRUE WHERE id=?', [rec.id])
      await conn.commit()
    } catch (e) {
      await conn.rollback()
      throw e
    } finally {
      conn.release()
    }

    await registrarAuditoria({
      usuario_id: rec.usuario_id, usuario_nombre: rec.nombre,
      accion: 'CUENTA_DESBLOQUEADA', modulo: 'Auth',
      detalle: `Cuenta desbloqueada via token de recuperación${nueva_password ? ' + contraseña cambiada' : ''}`,
      ip: req.ip
    })

    res.json({ ok: true, mensaje: 'Cuenta desbloqueada exitosamente. Ya puedes iniciar sesión.' })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── DESBLOQUEO MANUAL POR ADMIN ───────────────────────────────
// GET /auth/cuentas-bloqueadas
exports.cuentasBloqueadas = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT li.email, COUNT(*) AS intentos,
             MIN(li.fecha) AS primer_intento,
             MAX(li.fecha) AS ultimo_intento,
             MAX(li.ip) AS ultima_ip,
             u.id AS usuario_id, u.nombre
      FROM login_intentos li
      LEFT JOIN usuarios u ON u.email = li.email
      WHERE li.fecha >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)
      GROUP BY li.email, u.id, u.nombre
      HAVING COUNT(*) >= 5
      ORDER BY ultimo_intento DESC
    `)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// DELETE /auth/desbloquear-manual/:email
exports.desbloquearManual = async (req, res) => {
  const { email } = req.params
  try {
    await db.query('DELETE FROM login_intentos WHERE email=?', [decodeURIComponent(email)])
    await registrarAuditoria({
      usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'DESBLOQUEO_MANUAL', modulo: 'Auth',
      detalle: `Cuenta desbloqueada manualmente por admin: ${decodeURIComponent(email)}`,
      ip: req.ip
    })
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: 'Error interno del servidor.' }) }
}

// ── ASISTENCIA ────────────────────────────────────────────────

// GET /asistencia?fecha=&sede_id=&turno=
exports.listarAsistencia = async (req, res) => {
  const { fecha, sede_id, turno } = req.query
  const f = fecha || hoyLocal()
  try {
    let sql = `
      SELECT td.id AS turno_id, td.turno, td.fecha,
             p.id AS personal_id, p.nombre AS personal_nombre, p.servicio,
             s.nombre AS sede_nombre, td.sede_id,
             a.id AS asistencia_id, a.estado, a.nota, a.creado AS registrado_en
      FROM turnos_diarios td
      JOIN personal p ON p.id = td.personal_id
      JOIN sedes s ON s.id = td.sede_id
      LEFT JOIN asistencia a ON a.personal_id = td.personal_id
        AND a.fecha = td.fecha AND a.turno = td.turno
      WHERE td.fecha = ? AND p.activo = 1`
    const params = [f]
    if (sede_id) { sql += ' AND td.sede_id=?'; params.push(sede_id) }
    else if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND td.sede_id=?'; params.push(req.user.sede_id) }
    if (turno) { sql += ' AND td.turno=?'; params.push(turno) }
    sql += ' ORDER BY td.turno, p.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) {
    console.error('ERROR listarAsistencia:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

// POST /asistencia  { personal_id, turno_id, fecha, turno, estado, nota }
exports.registrarAsistencia = async (req, res) => {
  const { personal_id, turno_id, fecha, turno, estado, nota } = req.body
  if (!personal_id || !turno_id || !fecha || !turno || !estado)
    return res.status(400).json({ error: 'Faltan campos requeridos' })
  if (!['presente','tardanza','ausente'].includes(estado))
    return res.status(400).json({ error: 'Estado inválido' })
  try {
    // Upsert — insertar o actualizar
    const [existing] = await db.query(
      'SELECT id FROM asistencia WHERE personal_id=? AND fecha=? AND turno=?',
      [personal_id, fecha, turno]
    )
    if (existing.length) {
      await db.query(
        'UPDATE asistencia SET estado=?, nota=?, registrado_por=? WHERE id=?',
        [estado, nota||null, req.user.id, existing[0].id]
      )
    } else {
      await db.query(
        'INSERT INTO asistencia (personal_id, turno_id, fecha, turno, estado, nota, registrado_por) VALUES (?,?,?,?,?,?,?)',
        [personal_id, turno_id, fecha, turno, estado, nota||null, req.user.id]
      )
    }
    const [[p]] = await db.query('SELECT nombre FROM personal WHERE id=?', [personal_id])
    await registrarAuditoria({
      usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'ASISTENCIA_REGISTRADA', modulo: 'Asistencia',
      detalle: `${p?.nombre} — ${estado} en turno ${turno} del ${fecha}${nota ? ` (${nota})` : ''}`,
      ip: req.ip
    })
    res.json({ ok: true })
  } catch(e) {
    console.error('ERROR registrarAsistencia:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

// GET /asistencia/historial?mes=2026-06&sede_id=&personal_id=
exports.historialAsistencia = async (req, res) => {
  const { mes, sede_id, personal_id } = req.query
  const m = mes || mesActualLocal()
  try {
    let sql = `
      SELECT a.*, p.nombre AS personal_nombre, s.nombre AS sede_nombre,
             u.nombre AS registrado_por_nombre
      FROM asistencia a
      JOIN personal p ON p.id = a.personal_id
      JOIN sedes s ON s.id = (SELECT sede_id FROM personal WHERE id=a.personal_id)
      JOIN usuarios u ON u.id = a.registrado_por
      WHERE DATE_FORMAT(a.fecha,'%Y-%m') = ?`
    const params = [m]
    if (personal_id) { sql += ' AND a.personal_id=?'; params.push(personal_id) }
    if (sede_id) { sql += ' AND p.sede_id=?'; params.push(sede_id) }
    else if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND p.sede_id=?'; params.push(req.user.sede_id) }
    sql += ' ORDER BY a.fecha DESC, a.turno, p.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) {
    console.error('ERROR historialAsistencia:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}

// GET /asistencia/resumen-mensual?mes=&sede_id=
exports.resumenMensualAsistencia = async (req, res) => {
  const { mes, sede_id } = req.query
  const m = mes || mesActualLocal()
  try {
    let sql = `
      SELECT p.id AS personal_id, p.nombre,
        COUNT(CASE WHEN a.estado='presente'  THEN 1 END) AS presentes,
        COUNT(CASE WHEN a.estado='tardanza'  THEN 1 END) AS tardanzas,
        COUNT(CASE WHEN a.estado='ausente'   THEN 1 END) AS ausentes,
        COUNT(a.id) AS total_registrados,
        COUNT(td.id) AS total_turnos
      FROM personal p
      LEFT JOIN turnos_diarios td ON td.personal_id=p.id
        AND DATE_FORMAT(td.fecha,'%Y-%m')=?
      LEFT JOIN asistencia a ON a.personal_id=p.id
        AND DATE_FORMAT(a.fecha,'%Y-%m')=?
      WHERE p.activo=1`
    const params = [m, m]
    if (sede_id) { sql += ' AND p.sede_id=?'; params.push(sede_id) }
    else if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND p.sede_id=?'; params.push(req.user.sede_id) }
    sql += ' GROUP BY p.id, p.nombre ORDER BY p.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) {
    console.error('ERROR resumenMensualAsistencia:', e.message)
    res.status(500).json({ error: 'Error interno del servidor.' })
  }
}
