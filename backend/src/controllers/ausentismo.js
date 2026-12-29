const db     = require('../config/db')
const path   = require('path')
const fs     = require('fs')
const { registrarAuditoria } = require('./auditoria')
const { hoyLocal, mesActualLocal } = require('../utils/fecha')

const UPLOADS_DIR = path.resolve(__dirname, '..', '..', 'uploads')

// ── HELPERS ───────────────────────────────────────────────────
// Fechas de vacaciones/permisos llegan como 'YYYY-MM-DD'. Las forzamos a
// medianoche UTC y avanzamos con setUTCDate/getUTCDay para que el conteo de
// días no dependa de la zona horaria configurada en el contenedor.
function fechaISO(d) { return d.toISOString().slice(0, 10) }
function parseFechaUTC(f) { return new Date(f + 'T00:00:00Z') }

// Días hábiles entre dos fechas (inclusive), excluyendo sábado, domingo
// y los feriados activos que caigan dentro del rango.
async function diasHabiles(inicio, fin) {
  const [feriadosRows] = await db.query(
    'SELECT fecha FROM feriados WHERE activo=1 AND fecha BETWEEN ? AND ?',
    [inicio, fin]
  )
  const feriados = new Set(feriadosRows.map(f => fechaISO(new Date(f.fecha))))

  let count = 0
  const cur = parseFechaUTC(inicio)
  const end = parseFechaUTC(fin)
  while (cur <= end) {
    const dow = cur.getUTCDay()
    const esFeriado = feriados.has(fechaISO(cur))
    if (dow !== 0 && dow !== 6 && !esFeriado) count++
    cur.setUTCDate(cur.getUTCDate() + 1)
  }
  return count
}

function diasPorAntiguedad(fechaIngreso) {
  if (!fechaIngreso) return 0
  const hoy = new Date()
  const ing = new Date(fechaIngreso)
  // Años calendario completos (no aproximación por división de días,
  // que sub-cuenta la antigüedad de alguien que cumple años justo hoy).
  let anios = hoy.getUTCFullYear() - ing.getUTCFullYear()
  const aunNoCumple = (hoy.getUTCMonth() < ing.getUTCMonth()) ||
    (hoy.getUTCMonth() === ing.getUTCMonth() && hoy.getUTCDate() < ing.getUTCDate())
  if (aunNoCumple) anios--
  if (anios >= 5) return 30
  if (anios >= 2) return 15
  if (anios >= 1) return 12
  return 0
}

// ── FERIADOS ─────────────────────────────────────────────────
exports.listarFeriados = async (req, res) => {
  const anio = req.query.anio
  try {
    let sql = 'SELECT * FROM feriados WHERE activo=1'
    const params = []
    if (anio) { sql += ' AND YEAR(fecha)=?'; params.push(anio) }
    sql += ' ORDER BY fecha'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.crearFeriado = async (req, res) => {
  const { fecha, descripcion } = req.body
  if (!fecha || !descripcion) return res.status(400).json({ error: 'Fecha y descripción son obligatorias' })
  try {
    const [r] = await db.query(
      'INSERT INTO feriados (fecha, descripcion) VALUES (?,?) ON DUPLICATE KEY UPDATE descripcion=VALUES(descripcion), activo=1',
      [fecha, descripcion]
    )
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CREAR_FERIADO', modulo: 'Ausentismo',
      detalle: `Feriado agregado: ${fecha} - ${descripcion}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, fecha, descripcion })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.editarFeriado = async (req, res) => {
  const { fecha, descripcion } = req.body
  if (!fecha || !descripcion) return res.status(400).json({ error: 'Fecha y descripción son obligatorias' })
  try {
    await db.query('UPDATE feriados SET fecha=?, descripcion=? WHERE id=?', [fecha, descripcion, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'EDITAR_FERIADO', modulo: 'Ausentismo',
      detalle: `Feriado ID ${req.params.id} → ${fecha} - ${descripcion}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.eliminarFeriado = async (req, res) => {
  try {
    await db.query('UPDATE feriados SET activo=0 WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'ELIMINAR_FERIADO', modulo: 'Ausentismo',
      detalle: `Feriado desactivado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── DEPARTAMENTOS ─────────────────────────────────────────────
exports.listarDepartamentos = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM departamentos WHERE activo=1 ORDER BY nombre')
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.crearDepartamento = async (req, res) => {
  const { nombre, descripcion } = req.body
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  try {
    const [r] = await db.query(
      'INSERT INTO departamentos (nombre, descripcion) VALUES (?,?)',
      [nombre.trim(), descripcion?.trim() || null]
    )
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CREAR_DEPARTAMENTO', modulo: 'Departamentos',
      detalle: `Departamento creado: ${nombre}`, ip: req.ip })
    res.status(201).json({ id: r.insertId, nombre, descripcion })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.editarDepartamento = async (req, res) => {
  const { nombre, descripcion, activo } = req.body
  if (!nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
  try {
    await db.query('UPDATE departamentos SET nombre=?, descripcion=?, activo=? WHERE id=?',
      [nombre.trim(), descripcion?.trim() || null, activo ?? true, req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'EDITAR_DEPARTAMENTO', modulo: 'Departamentos',
      detalle: `Departamento editado ID:${req.params.id} → ${nombre}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.eliminarDepartamento = async (req, res) => {
  try {
    await db.query('UPDATE departamentos SET activo=0 WHERE id=?', [req.params.id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'ELIMINAR_DEPARTAMENTO', modulo: 'Departamentos',
      detalle: `Departamento desactivado ID:${req.params.id}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.listarTurnosLaborales = async (req, res) => {
  const { departamento_id } = req.query
  try {
    let sql = 'SELECT * FROM turnos_laborales WHERE activo=1'
    const params = []
    if (departamento_id) { sql += ' AND departamento_id=?'; params.push(departamento_id) }
    sql += ' ORDER BY departamento_id, codigo'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── PROGRAMACIÓN LABORAL ──────────────────────────────────────
exports.listarProgramacion = async (req, res) => {
  const { personal_id } = req.query
  try {
    let sql = `SELECT pl.*, p.nombre AS personal_nombre, d.nombre AS departamento_nombre,
               tl.codigo AS turno_codigo, tl.nombre AS turno_nombre,
               tl.hora_inicio, tl.hora_fin
               FROM programacion_laboral pl
               JOIN personal p ON p.id=pl.personal_id
               JOIN departamentos d ON d.id=pl.departamento_id
               JOIN turnos_laborales tl ON tl.id=pl.turno_laboral_id
               WHERE pl.activo=1`
    const params = []
    if (personal_id) { sql += ' AND pl.personal_id=?'; params.push(personal_id) }
    sql += ' ORDER BY p.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.guardarProgramacion = async (req, res) => {
  const { personal_id, departamento_id, turno_laboral_id, fecha_inicio, fecha_fin, dias_semana } = req.body
  if (!personal_id || !departamento_id || !turno_laboral_id || !fecha_inicio)
    return res.status(400).json({ error: 'Campos requeridos faltantes' })
  try {
    await db.query('UPDATE programacion_laboral SET activo=0 WHERE personal_id=?', [personal_id])
    const [r] = await db.query(
      'INSERT INTO programacion_laboral (personal_id,departamento_id,turno_laboral_id,fecha_inicio,fecha_fin,dias_semana) VALUES (?,?,?,?,?,?)',
      [personal_id, departamento_id, turno_laboral_id, fecha_inicio, fecha_fin||null, dias_semana||'1,2,3,4,5,6,7']
    )
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'PROGRAMACION_LABORAL', modulo: 'Ausentismo',
      detalle: `Programación laboral actualizada para personal_id ${personal_id}`, ip: req.ip })
    res.status(201).json({ id: r.insertId })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── SALDO DE VACACIONES ───────────────────────────────────────
exports.listarSaldoVacaciones = async (req, res) => {
  const anio = req.query.anio || new Date().getFullYear()
  try {
    const [rows] = await db.query(`
      SELECT sv.*, p.nombre AS personal_nombre, p.fecha_ingreso,
             (sv.dias_asignados + sv.dias_ajuste - sv.dias_usados) AS dias_disponibles
      FROM saldo_vacaciones sv
      JOIN personal p ON p.id=sv.personal_id
      WHERE sv.anio=? AND p.activo=1
      ORDER BY p.nombre`, [anio])

    // Para quien esté de vacaciones AHORA MISMO (aprobadas, hoy cae dentro
    // del rango), calculamos cuántos días hábiles ya pasaron, para mostrar
    // "en curso: día X de Y" sin tocar el saldo real (que se descuenta
    // completo al aprobar, no día a día — así se evita que dos personas
    // reserven encima de los mismos días).
    const hoy = hoyLocal()
    const [activas] = await db.query(
      `SELECT personal_id, fecha_inicio, fecha_fin, dias_habiles FROM ausentismo
       WHERE tipo='vacaciones' AND estado='aprobado' AND fecha_inicio<=? AND fecha_fin>=?`,
      [hoy, hoy]
    )
    const enCursoPorPersona = {}
    for (const a of activas) {
      const inicioStr = a.fecha_inicio.toISOString().slice(0,10)
      const transcurridos = await diasHabiles(inicioStr, hoy)
      enCursoPorPersona[a.personal_id] = { transcurridos, total: parseFloat(a.dias_habiles) }
    }

    res.json(rows.map(r => ({ ...r, en_curso: enCursoPorPersona[r.personal_id] || null })))
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.inicializarSaldos = async (req, res) => {
  const anio = req.body.anio || new Date().getFullYear()
  try {
    const [personal] = await db.query('SELECT id, fecha_ingreso FROM personal WHERE activo=1')
    let creados = 0, actualizados = 0
    for (const p of personal) {
      const dias = diasPorAntiguedad(p.fecha_ingreso)
      // Antes usaba INSERT IGNORE, que nunca tocaba una fila ya existente —
      // si el saldo se había creado sin fecha_ingreso o con el cálculo viejo
      // de antigüedad, quedaba congelado con el número equivocado para
      // siempre. Ahora sí se actualiza dias_asignados cada vez que se corre,
      // sin tocar dias_usados ni los ajustes manuales que ya tenga el admin.
      const [r] = await db.query(
        `INSERT INTO saldo_vacaciones (personal_id, anio, dias_asignados) VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE dias_asignados = VALUES(dias_asignados)`,
        [p.id, anio, dias]
      )
      if (r.affectedRows === 1) creados++
      else if (r.affectedRows === 2) actualizados++ // MySQL reporta 2 cuando el UPDATE sí cambió algo
    }
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'SALDOS_INICIALIZADOS', modulo: 'Ausentismo',
      detalle: `Saldos de vacaciones ${anio}: ${creados} creados, ${actualizados} recalculados`, ip: req.ip })
    res.json({ ok: true, creados, actualizados })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.ajustarSaldo = async (req, res) => {
  const { personal_id, anio, ajuste, nota } = req.body
  if (!personal_id || !anio || ajuste === undefined)
    return res.status(400).json({ error: 'personal_id, anio y ajuste son requeridos' })
  if (!nota || !nota.trim())
    return res.status(400).json({ error: 'Debes indicar el motivo del ajuste' })
  try {
    await db.query(
      `INSERT INTO saldo_vacaciones (personal_id, anio, dias_asignados, dias_ajuste, nota_ajuste)
       VALUES (?,?,0,?,?)
       ON DUPLICATE KEY UPDATE dias_ajuste=dias_ajuste+?, nota_ajuste=?`,
      [personal_id, anio, ajuste, nota.trim(), ajuste, nota.trim()]
    )
    await db.query(
      `INSERT INTO ajustes_saldo_vacaciones (personal_id, anio, dias, nota, usuario_id, usuario_nombre)
       VALUES (?,?,?,?,?,?)`,
      [personal_id, anio, ajuste, nota.trim(), req.user.id, req.user.nombre]
    )
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'AJUSTE_SALDO_VACACIONES', modulo: 'Ausentismo',
      detalle: `Ajuste de ${ajuste} días para personal_id ${personal_id} año ${anio}: ${nota.trim()}`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// POST /saldo-vacaciones/ajustar-masivo — aplica el mismo ajuste a varios
// empleados a la vez (ej: 2 días extra a todo un departamento).
exports.ajustarSaldoMasivo = async (req, res) => {
  const { personal_ids, anio, ajuste, nota } = req.body
  if (!Array.isArray(personal_ids) || !personal_ids.length || !anio || ajuste === undefined)
    return res.status(400).json({ error: 'personal_ids (lista), anio y ajuste son requeridos' })
  if (!nota || !nota.trim())
    return res.status(400).json({ error: 'Debes indicar el motivo del ajuste' })
  try {
    for (const pid of personal_ids) {
      await db.query(
        `INSERT INTO saldo_vacaciones (personal_id, anio, dias_asignados, dias_ajuste, nota_ajuste)
         VALUES (?,?,0,?,?)
         ON DUPLICATE KEY UPDATE dias_ajuste=dias_ajuste+?, nota_ajuste=?`,
        [pid, anio, ajuste, nota.trim(), ajuste, nota.trim()]
      )
      await db.query(
        `INSERT INTO ajustes_saldo_vacaciones (personal_id, anio, dias, nota, usuario_id, usuario_nombre)
         VALUES (?,?,?,?,?,?)`,
        [pid, anio, ajuste, nota.trim(), req.user.id, req.user.nombre]
      )
    }
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'AJUSTE_SALDO_MASIVO', modulo: 'Ausentismo',
      detalle: `Ajuste masivo de ${ajuste} días a ${personal_ids.length} empleados (año ${anio}): ${nota.trim()}`, ip: req.ip })
    res.json({ ok: true, empleados_afectados: personal_ids.length })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// GET /saldo-vacaciones/:personal_id/historial — historial completo de
// ajustes hechos a una persona (no solo el número final acumulado).
exports.historialAjustesSaldo = async (req, res) => {
  const { personal_id } = req.params
  try {
    const [rows] = await db.query(
      `SELECT * FROM ajustes_saldo_vacaciones WHERE personal_id=? ORDER BY creado DESC`,
      [personal_id]
    )
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── AUSENTISMO ────────────────────────────────────────────────
exports.listarAusentismo = async (req, res) => {
  const { personal_id, tipo, estado, desde, hasta, justificacion, limit=200 } = req.query
  try {
    let sql = `
      SELECT a.*, p.nombre AS personal_nombre,
             cb.nombre AS cubierto_nombre,
             u.nombre AS registrado_nombre,
             ua.nombre AS aprobado_nombre,
             COUNT(ae.id) AS num_evidencias
      FROM ausentismo a
      JOIN personal p ON p.id=a.personal_id
      LEFT JOIN personal cb ON cb.id=a.cubierto_por
      JOIN usuarios u ON u.id=a.registrado_por
      LEFT JOIN usuarios ua ON ua.id=a.aprobado_por
      LEFT JOIN ausentismo_evidencias ae ON ae.ausentismo_id=a.id
      WHERE 1=1`
    const params = []
    if (personal_id) { sql += ' AND a.personal_id=?'; params.push(personal_id) }
    if (tipo)        { sql += ' AND a.tipo=?'; params.push(tipo) }
    if (estado)      { sql += ' AND a.estado=?'; params.push(estado) }
    if (justificacion) { sql += ' AND a.justificacion=?'; params.push(justificacion) }
    if (desde)       { sql += ' AND a.fecha_inicio>=?'; params.push(desde) }
    if (hasta)       { sql += ' AND a.fecha_fin<=?'; params.push(hasta) }
    if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND p.sede_id=?'; params.push(req.user.sede_id) }
    sql += ` GROUP BY a.id ORDER BY a.creado DESC LIMIT ${parseInt(limit)}`
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.crearAusentismo = async (req, res) => {
  const { personal_id, tipo, fecha_inicio, fecha_fin, hora_inicio, hora_fin,
          motivo, justificacion, cubierto_por, impacto } = req.body
  if (!personal_id || !tipo || !fecha_inicio || !fecha_fin)
    return res.status(400).json({ error: 'personal_id, tipo, fecha_inicio y fecha_fin son requeridos' })
  try {
    // Calcular días hábiles
    const dh = tipo === 'permiso_horas' ? 0 : await diasHabiles(fecha_inicio, fecha_fin)

    // Verificar saldo si es vacaciones
    if (tipo === 'vacaciones') {
      const anio = new Date(fecha_inicio).getFullYear()
      const [[sv]] = await db.query(
        'SELECT dias_asignados+dias_ajuste-dias_usados AS disponibles FROM saldo_vacaciones WHERE personal_id=? AND anio=?',
        [personal_id, anio]
      )
      if (!sv) return res.status(400).json({ error: `El empleado no tiene saldo de vacaciones para el año ${anio}. Inicializa los saldos primero.` })
      if (sv.disponibles < dh) return res.status(400).json({ error: `Saldo insuficiente. Disponible: ${sv.disponibles} días, solicitado: ${dh} días.` })
    }

    // Detectar reincidencias (mismo tipo en los últimos 90 días)
    const [prev] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo
       WHERE personal_id=? AND tipo=? AND estado='aprobado'
       AND fecha_inicio >= DATE_SUB(NOW(), INTERVAL 90 DAY)`,
      [personal_id, tipo]
    )
    const reincidencia = prev[0].total > 0
    const numReincidencia = prev[0].total

    const [r] = await db.query(
      `INSERT INTO ausentismo (personal_id, tipo, fecha_inicio, fecha_fin, hora_inicio, hora_fin,
        dias_habiles, motivo, justificacion, cubierto_por, impacto,
        reincidencia, num_reincidencia, registrado_por)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [personal_id, tipo, fecha_inicio, fecha_fin,
       hora_inicio||null, hora_fin||null, dh,
       motivo||null, justificacion||'pendiente',
       cubierto_por||null, impacto||null,
       reincidencia, numReincidencia, req.user.id]
    )

    // Subir evidencias si vienen
    if (req.files && req.files.length) {
      for (const f of req.files) {
        await db.query(
          'INSERT INTO ausentismo_evidencias (ausentismo_id, nombre, nombre_orig, mimetype, tamano) VALUES (?,?,?,?,?)',
          [r.insertId, f.filename, f.originalname, f.mimetype, f.size]
        )
      }
    }

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'AUSENTISMO_CREADO', modulo: 'Ausentismo',
      detalle: `${tipo} registrado para personal_id ${personal_id} del ${fecha_inicio} al ${fecha_fin}${reincidencia?' ⚠ REINCIDENCIA':''}`,
      ip: req.ip })

    res.status(201).json({ id: r.insertId, dias_habiles: dh, reincidencia })
  } catch(e) {
    console.error('ERROR crearAusentismo:', e.message)
    res.status(500).json({ error: e.message })
  }
}

exports.actualizarEstado = async (req, res) => {
  const { estado, justificacion, nota_admin } = req.body
  const { id } = req.params
  if (!['aprobado','rechazado','anulado'].includes(estado))
    return res.status(400).json({ error: 'Estado inválido' })
  try {
    const [[aus]] = await db.query('SELECT * FROM ausentismo WHERE id=?', [id])
    if (!aus) return res.status(404).json({ error: 'Registro no encontrado' })

    await db.query(
      `UPDATE ausentismo SET estado=?, justificacion=COALESCE(?,justificacion),
       nota_admin=?, aprobado_por=?, fecha_aprobacion=NOW() WHERE id=?`,
      [estado, justificacion||null, nota_admin||null, req.user.id, id]
    )

    // Si se aprueba vacaciones, descontar del saldo
    if (estado === 'aprobado' && aus.tipo === 'vacaciones') {
      const anio = new Date(aus.fecha_inicio).getFullYear()
      await db.query(
        'UPDATE saldo_vacaciones SET dias_usados=dias_usados+? WHERE personal_id=? AND anio=?',
        [aus.dias_habiles, aus.personal_id, anio]
      )
    }

    // Si se aprueba y hay asignaciones ese día, retirar al empleado
    if (estado === 'aprobado') {
      await db.query(
        `UPDATE asignaciones_diarias SET activo=0
         WHERE personal_id=? AND fecha BETWEEN ? AND ?`,
        [aus.personal_id, aus.fecha_inicio, aus.fecha_fin]
      )
    }

    // Si se rechaza/anula y era vacaciones aprobado, devolver días
    if (['rechazado','anulado'].includes(estado) && aus.estado === 'aprobado' && aus.tipo === 'vacaciones') {
      const anio = new Date(aus.fecha_inicio).getFullYear()
      await db.query(
        'UPDATE saldo_vacaciones SET dias_usados=GREATEST(0,dias_usados-?) WHERE personal_id=? AND anio=?',
        [aus.dias_habiles, aus.personal_id, anio]
      )
    }

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: `AUSENTISMO_${estado.toUpperCase()}`, modulo: 'Ausentismo',
      detalle: `Ausentismo ID ${id} — ${estado}${nota_admin ? ': '+nota_admin : ''}`, ip: req.ip })

    res.json({ ok: true })
  } catch(e) {
    console.error('ERROR actualizarEstado:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// PUT /ausentismo/:id — corrige un registro mal capturado (fechas, tipo,
// empleado, etc.). Si el registro estaba aprobado como vacaciones, revierte
// el descuento viejo del saldo y aplica el nuevo, para que el saldo nunca
// quede desincronizado.
exports.editarAusentismo = async (req, res) => {
  const { id } = req.params
  const { personal_id, tipo, fecha_inicio, fecha_fin, hora_inicio, hora_fin,
          motivo, justificacion, cubierto_por, impacto } = req.body
  if (!personal_id || !tipo || !fecha_inicio || !fecha_fin)
    return res.status(400).json({ error: 'personal_id, tipo, fecha_inicio y fecha_fin son requeridos' })
  try {
    const [[actual]] = await db.query('SELECT * FROM ausentismo WHERE id=?', [id])
    if (!actual) return res.status(404).json({ error: 'Registro no encontrado' })

    const dhNuevo = tipo === 'permiso_horas' ? 0 : await diasHabiles(fecha_inicio, fecha_fin)

    // Si estaba aprobado y afectaba saldo, revertir el efecto viejo primero
    if (actual.estado === 'aprobado' && actual.tipo === 'vacaciones') {
      const anioViejo = new Date(actual.fecha_inicio).getFullYear()
      await db.query(
        'UPDATE saldo_vacaciones SET dias_usados=GREATEST(0,dias_usados-?) WHERE personal_id=? AND anio=?',
        [actual.dias_habiles, actual.personal_id, anioViejo]
      )
    }

    // Si sigue aprobado y es vacaciones, verificar saldo y aplicar el nuevo efecto
    if (actual.estado === 'aprobado' && tipo === 'vacaciones') {
      const anioNuevo = new Date(fecha_inicio).getFullYear()
      const [[sv]] = await db.query(
        'SELECT dias_asignados+dias_ajuste-dias_usados AS disponibles FROM saldo_vacaciones WHERE personal_id=? AND anio=?',
        [personal_id, anioNuevo]
      )
      if (!sv) {
        return res.status(400).json({ error: `El empleado no tiene saldo de vacaciones para el año ${anioNuevo}.` })
      }
      if (sv.disponibles < dhNuevo) {
        return res.status(400).json({ error: `Saldo insuficiente para el cambio. Disponible: ${sv.disponibles} días, solicitado: ${dhNuevo} días.` })
      }
      await db.query(
        'UPDATE saldo_vacaciones SET dias_usados=dias_usados+? WHERE personal_id=? AND anio=?',
        [dhNuevo, personal_id, anioNuevo]
      )
    }

    await db.query(
      `UPDATE ausentismo SET personal_id=?, tipo=?, fecha_inicio=?, fecha_fin=?, hora_inicio=?, hora_fin=?,
       dias_habiles=?, motivo=?, justificacion=?, cubierto_por=?, impacto=? WHERE id=?`,
      [personal_id, tipo, fecha_inicio, fecha_fin, hora_inicio||null, hora_fin||null,
       dhNuevo, motivo||null, justificacion||actual.justificacion,
       cubierto_por||null, impacto||null, id]
    )

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'AUSENTISMO_EDITADO', modulo: 'Ausentismo',
      detalle: `Registro ID ${id} corregido (antes: ${actual.tipo} ${actual.fecha_inicio}–${actual.fecha_fin}, ${actual.dias_habiles} días → ahora: ${tipo} ${fecha_inicio}–${fecha_fin}, ${dhNuevo} días)`,
      ip: req.ip })

    res.json({ ok: true, dias_habiles: dhNuevo })
  } catch(e) {
    console.error('ERROR editarAusentismo:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// DELETE /ausentismo/:id — elimina un registro capturado por error. Si
// estaba aprobado y descontaba vacaciones, devuelve los días al saldo antes
// de borrar.
exports.eliminarAusentismo = async (req, res) => {
  const { id } = req.params
  try {
    const [[actual]] = await db.query('SELECT * FROM ausentismo WHERE id=?', [id])
    if (!actual) return res.status(404).json({ error: 'Registro no encontrado' })

    if (actual.estado === 'aprobado' && actual.tipo === 'vacaciones') {
      const anio = new Date(actual.fecha_inicio).getFullYear()
      await db.query(
        'UPDATE saldo_vacaciones SET dias_usados=GREATEST(0,dias_usados-?) WHERE personal_id=? AND anio=?',
        [actual.dias_habiles, actual.personal_id, anio]
      )
    }

    await db.query('DELETE FROM ausentismo WHERE id=?', [id])

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'AUSENTISMO_ELIMINADO', modulo: 'Ausentismo',
      detalle: `Registro ID ${id} eliminado (${actual.tipo}, ${actual.fecha_inicio}–${actual.fecha_fin}, personal_id ${actual.personal_id})`,
      ip: req.ip })

    res.json({ ok: true })
  } catch(e) {
    console.error('ERROR eliminarAusentismo:', e.message)
    res.status(500).json({ error: e.message })
  }
}

exports.subirEvidencia = async (req, res) => {
  const { id } = req.params
  if (!req.files || !req.files.length)
    return res.status(400).json({ error: 'No se recibieron archivos' })
  try {
    for (const f of req.files) {
      await db.query(
        'INSERT INTO ausentismo_evidencias (ausentismo_id, nombre, nombre_orig, mimetype, tamano) VALUES (?,?,?,?,?)',
        [id, f.filename, f.originalname, f.mimetype, f.size]
      )
    }
    res.json({ ok: true, subidos: req.files.length })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.eliminarEvidencia = async (req, res) => {
  const { evidencia_id } = req.params
  try {
    const [[ev]] = await db.query('SELECT nombre FROM ausentismo_evidencias WHERE id=?', [evidencia_id])
    if (ev) {
      const filePath = path.join(UPLOADS_DIR, ev.nombre)
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath)
    }
    await db.query('DELETE FROM ausentismo_evidencias WHERE id=?', [evidencia_id])
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.listarEvidencias = async (req, res) => {
  const { id } = req.params
  try {
    const [rows] = await db.query('SELECT * FROM ausentismo_evidencias WHERE ausentismo_id=? ORDER BY creado', [id])
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// GET /ausentismo/evidencias/:evidencia_id/ver — muestra el archivo inline.
// Usa el mimetype guardado en la BD, no la extensión del archivo en disco
// (los subidos antes de este arreglo no tienen extensión).
exports.verEvidencia = async (req, res) => {
  const { evidencia_id } = req.params
  try {
    const [[ev]] = await db.query('SELECT * FROM ausentismo_evidencias WHERE id=?', [evidencia_id])
    if (!ev) return res.status(404).json({ error: 'Evidencia no encontrada' })
    const filePath = path.join(UPLOADS_DIR, ev.nombre)
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'El archivo ya no existe en el servidor' })
    res.setHeader('Content-Type', ev.mimetype || 'application/octet-stream')
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(ev.nombre_orig)}"`)
    fs.createReadStream(filePath).pipe(res)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// GET /ausentismo/evidencias/:evidencia_id/descargar — fuerza la descarga
// con el nombre original que tenía el archivo cuando se subió.
exports.descargarEvidencia = async (req, res) => {
  const { evidencia_id } = req.params
  try {
    const [[ev]] = await db.query('SELECT * FROM ausentismo_evidencias WHERE id=?', [evidencia_id])
    if (!ev) return res.status(404).json({ error: 'Evidencia no encontrada' })
    const filePath = path.join(UPLOADS_DIR, ev.nombre)
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'El archivo ya no existe en el servidor' })
    res.setHeader('Content-Type', ev.mimetype || 'application/octet-stream')
    res.download(filePath, ev.nombre_orig)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── CAMBIOS DE TURNO ──────────────────────────────────────────
exports.listarCambiosTurno = async (req, res) => {
  const { estado, fecha } = req.query
  try {
    let sql = `
      SELECT ct.*, ea.nombre AS empleado_a_nombre, eb.nombre AS empleado_b_nombre,
             d.nombre AS departamento_nombre, u.nombre AS registrado_nombre,
             ua.nombre AS aprobado_nombre
      FROM cambios_turno ct
      JOIN personal ea ON ea.id=ct.empleado_a
      JOIN personal eb ON eb.id=ct.empleado_b
      JOIN departamentos d ON d.id=ct.departamento_id
      JOIN usuarios u ON u.id=ct.registrado_por
      LEFT JOIN usuarios ua ON ua.id=ct.aprobado_por
      WHERE 1=1`
    const params = []
    if (estado) { sql += ' AND ct.estado=?'; params.push(estado) }
    if (fecha)  { sql += ' AND ct.fecha=?'; params.push(fecha) }
    sql += ' ORDER BY ct.creado DESC'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

exports.crearCambioTurno = async (req, res) => {
  const { empleado_a, empleado_b, fecha, motivo } = req.body
  if (!empleado_a || !empleado_b || !fecha || !motivo)
    return res.status(400).json({ error: 'Todos los campos son requeridos' })
  if (parseInt(empleado_a) === parseInt(empleado_b))
    return res.status(400).json({ error: 'Deben ser empleados diferentes' })
  try {
    // Obtener departamento de cada empleado
    const [[pA]] = await db.query('SELECT id, nombre, departamento_id FROM personal WHERE id=? AND activo=1', [empleado_a])
    const [[pB]] = await db.query('SELECT id, nombre, departamento_id FROM personal WHERE id=? AND activo=1', [empleado_b])
    if (!pA || !pB) return res.status(404).json({ error: 'Uno o ambos empleados no encontrados' })
    if (!pA.departamento_id || !pB.departamento_id)
      return res.status(400).json({ error: 'Ambos empleados deben tener un departamento asignado. Edita el empleado y asigna su departamento.' })
    if (pA.departamento_id !== pB.departamento_id)
      return res.status(400).json({ error: `Los empleados pertenecen a departamentos diferentes. ${pA.nombre} y ${pB.nombre} no pueden intercambiar turnos.` })
    // Sastrería no permite cambios (dept 4)
    if (pA.departamento_id === 4)
      return res.status(400).json({ error: 'El departamento de Sastrería no permite cambios de turno' })

    const departamento_id = pA.departamento_id

    // Verificar ausencias activas ese día
    const verificarAusencia = async (pid) => {
      const [aus] = await db.query(
        `SELECT id FROM ausentismo WHERE personal_id=? AND estado='aprobado'
         AND fecha_inicio<=? AND fecha_fin>=?`, [pid, fecha, fecha]
      )
      return aus.length > 0
    }
    if (await verificarAusencia(empleado_a))
      return res.status(400).json({ error: `${pA.nombre} tiene una ausencia aprobada en esa fecha` })
    if (await verificarAusencia(empleado_b))
      return res.status(400).json({ error: `${pB.nombre} tiene una ausencia aprobada en esa fecha` })

    // Obtener turnos asignados ese día
    const [[tdA]] = await db.query('SELECT turno FROM turnos_diarios WHERE personal_id=? AND fecha=?', [empleado_a, fecha])
    const [[tdB]] = await db.query('SELECT turno FROM turnos_diarios WHERE personal_id=? AND fecha=?', [empleado_b, fecha])
    const turnoA = tdA?.turno || 'Sin turno asignado'
    const turnoB = tdB?.turno || 'Sin turno asignado'

    const [r] = await db.query(
      `INSERT INTO cambios_turno (empleado_a, empleado_b, departamento_id, fecha,
        turno_a_original, turno_b_original, turno_a_efectivo, turno_b_efectivo,
        motivo, registrado_por)
       VALUES (?,?,?,?,?,?,?,?,?,?)`,
      [empleado_a, empleado_b, departamento_id, fecha,
       turnoA, turnoB, turnoB, turnoA, motivo, req.user.id]
    )

    // Subir evidencias si vienen
    if (req.files && req.files.length) {
      for (const f of req.files) {
        await db.query(
          'INSERT INTO cambios_turno_evidencias (cambio_id, nombre, nombre_orig, mimetype, tamano) VALUES (?,?,?,?,?)',
          [r.insertId, f.filename, f.originalname, f.mimetype, f.size]
        )
      }
    }

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CAMBIO_TURNO_SOLICITADO', modulo: 'Ausentismo',
      detalle: `Cambio de turno: ${pA.nombre} ↔ ${pB.nombre} para ${fecha}`, ip: req.ip })

    res.status(201).json({ id: r.insertId })
  } catch(e) {
    console.error('ERROR crearCambioTurno:', e.message)
    res.status(500).json({ error: e.message })
  }
}

exports.aprobarCambioTurno = async (req, res) => {
  const { id } = req.params
  const { estado, nota_admin } = req.body
  if (!['aprobado','rechazado'].includes(estado))
    return res.status(400).json({ error: 'Estado inválido' })
  try {
    const [[ct]] = await db.query('SELECT * FROM cambios_turno WHERE id=?', [id])
    if (!ct) return res.status(404).json({ error: 'Cambio no encontrado' })

    await db.query(
      'UPDATE cambios_turno SET estado=?, aprobado_por=?, fecha_aprobacion=NOW(), nota_admin=? WHERE id=?',
      [estado, req.user.id, nota_admin||null, id]
    )

    if (estado === 'aprobado') {
      // Intercambiar turnos en turnos_diarios
      await db.query(
        'UPDATE turnos_diarios SET turno=? WHERE personal_id=? AND fecha=?',
        [ct.turno_b_original, ct.empleado_a, ct.fecha]
      )
      await db.query(
        'UPDATE turnos_diarios SET turno=? WHERE personal_id=? AND fecha=?',
        [ct.turno_a_original, ct.empleado_b, ct.fecha]
      )

      // Si es Limpieza (dept 1), intercambiar asignaciones del día
      if (ct.departamento_id === 1) {
        const [asigA] = await db.query(
          'SELECT * FROM asignaciones_diarias WHERE personal_id=? AND fecha=? AND activo=1',
          [ct.empleado_a, ct.fecha]
        )
        const [asigB] = await db.query(
          'SELECT * FROM asignaciones_diarias WHERE personal_id=? AND fecha=? AND activo=1',
          [ct.empleado_b, ct.fecha]
        )
        // Mover asignaciones de A a B y viceversa
        const tdA = await db.query('SELECT id FROM turnos_diarios WHERE personal_id=? AND fecha=?', [ct.empleado_b, ct.fecha])
        const tdB = await db.query('SELECT id FROM turnos_diarios WHERE personal_id=? AND fecha=?', [ct.empleado_a, ct.fecha])
        if (tdA[0].length && asigA.length) {
          await db.query('UPDATE asignaciones_diarias SET personal_id=?, turno_diario_id=? WHERE personal_id=? AND fecha=? AND activo=1',
            [ct.empleado_b, tdA[0][0].id, ct.empleado_a, ct.fecha])
        }
        if (tdB[0].length && asigB.length) {
          await db.query('UPDATE asignaciones_diarias SET personal_id=?, turno_diario_id=? WHERE personal_id=? AND fecha=? AND activo=1',
            [ct.empleado_a, tdB[0][0].id, ct.empleado_b, ct.fecha])
        }
      }
    }

    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: `CAMBIO_TURNO_${estado.toUpperCase()}`, modulo: 'Ausentismo',
      detalle: `Cambio de turno ID ${id} — ${estado}`, ip: req.ip })

    res.json({ ok: true })
  } catch(e) {
    console.error('ERROR aprobarCambioTurno:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// DELETE /cambios-turno/:id — solo se permite borrar solicitudes que
// todavía están pendientes (no aplicadas). Si ya fue aprobada, el
// intercambio de turnos ya ocurrió en turnos_diarios y deshacerlo requiere
// revisar/corregir el turno manualmente desde "Turnos de día".
exports.eliminarCambioTurno = async (req, res) => {
  const { id } = req.params
  try {
    const [[ct]] = await db.query('SELECT * FROM cambios_turno WHERE id=?', [id])
    if (!ct) return res.status(404).json({ error: 'Registro no encontrado' })
    if (ct.estado !== 'pendiente')
      return res.status(400).json({ error: 'Solo se pueden eliminar solicitudes pendientes. Esta ya fue aprobada o rechazada — si fue un error, corrige el turno directamente en "Turnos de día".' })
    await db.query('DELETE FROM cambios_turno WHERE id=?', [id])
    await registrarAuditoria({ usuario_id: req.user.id, usuario_nombre: req.user.nombre,
      accion: 'CAMBIO_TURNO_ELIMINADO', modulo: 'Ausentismo',
      detalle: `Cambio de turno ID ${id} eliminado (pendiente)`, ip: req.ip })
    res.json({ ok: true })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── DASHBOARD AUSENTISMO ──────────────────────────────────────
exports.dashboardAusentismo = async (req, res) => {
  const hoy = hoyLocal()
  const mes = hoy.slice(0, 7)
  try {
    const [[ausHoy]] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo
       WHERE estado='aprobado' AND fecha_inicio<=? AND fecha_fin>=?`, [hoy, hoy]
    )
    const [[incapHoy]] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo
       WHERE tipo='incapacidad' AND estado='aprobado' AND fecha_inicio<=? AND fecha_fin>=?`, [hoy, hoy]
    )
    const [[vacHoy]] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo
       WHERE tipo='vacaciones' AND estado='aprobado' AND fecha_inicio<=? AND fecha_fin>=?`, [hoy, hoy]
    )
    const [[permHoy]] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo
       WHERE tipo IN ('permiso_horas','permiso_dia') AND estado='aprobado' AND fecha_inicio<=? AND fecha_fin>=?`, [hoy, hoy]
    )
    const [[pendientes]] = await db.query(
      `SELECT COUNT(*) AS total FROM ausentismo WHERE estado='pendiente'`
    )
    const [porTipo] = await db.query(
      `SELECT tipo, COUNT(*) AS total FROM ausentismo
       WHERE DATE_FORMAT(fecha_inicio,'%Y-%m')=? GROUP BY tipo`, [mes]
    )
    const [reincidencias] = await db.query(
      `SELECT p.nombre, COUNT(*) AS total FROM ausentismo a
       JOIN personal p ON p.id=a.personal_id
       WHERE a.reincidencia=1 AND DATE_FORMAT(a.fecha_inicio,'%Y-%m')=?
       GROUP BY a.personal_id ORDER BY total DESC LIMIT 10`, [mes]
    )
    const [cambiosPendientes] = await db.query(
      `SELECT COUNT(*) AS total FROM cambios_turno WHERE estado='pendiente'`
    )
    res.json({
      hoy: { ausentes: ausHoy.total, incapacitados: incapHoy.total,
             vacaciones: vacHoy.total, permisos: permHoy.total },
      pendientes: pendientes.total,
      cambios_pendientes: cambiosPendientes[0].total,
      porTipo, reincidencias
    })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── NOTIFICACIONES PENDIENTES ─────────────────────────────────
exports.notificacionesPendientes = async (req, res) => {
  try {
    const [[aus]] = await db.query("SELECT COUNT(*) AS total FROM ausentismo WHERE estado='pendiente'")
    const [[cam]] = await db.query("SELECT COUNT(*) AS total FROM cambios_turno WHERE estado='pendiente'")
    res.json({ ausentismo: aus.total, cambios_turno: cam.total, total: aus.total + cam.total })
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── CALENDARIO MENSUAL ────────────────────────────────────────
exports.calendarioMensual = async (req, res) => {
  const { mes, sede_id } = req.query
  const m = mes || mesActualLocal()
  try {
    let sql = `
      SELECT a.personal_id, p.nombre AS personal_nombre,
             a.tipo, a.estado, a.fecha_inicio, a.fecha_fin,
             a.justificacion, a.dias_habiles
      FROM ausentismo a
      JOIN personal p ON p.id=a.personal_id
      WHERE DATE_FORMAT(a.fecha_inicio,'%Y-%m')=?
         OR DATE_FORMAT(a.fecha_fin,'%Y-%m')=?`
    const params = [m, m]
    if (sede_id) { sql += ' AND p.sede_id=?'; params.push(sede_id) }
    else if (!['admin','jefe_hosteria'].includes(req.user.rol)) { sql += ' AND p.sede_id=?'; params.push(req.user.sede_id) }
    sql += " AND a.estado != 'anulado' ORDER BY a.fecha_inicio"
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch(e) { res.status(500).json({ error: e.message }) }
}

// ── REPORTE EXCEL/PDF ─────────────────────────────────────────
exports.reporteAusentismoExcel = async (req, res) => {
  const { desde, hasta, tipo, estado, justificacion, personal_id } = req.query
  try {
    const ExcelJS = require('exceljs')
    const wb = new ExcelJS.Workbook()
    wb.creator = 'Sistema de Limpieza Hospitalaria'
    const ws = wb.addWorksheet('Ausentismo')

    const AZUL = 'FF1E3A5F'
    ws.columns = [
      { header:'Empleado',      key:'nombre',     width:25 },
      { header:'Tipo',          key:'tipo',        width:18 },
      { header:'Desde',         key:'inicio',      width:14 },
      { header:'Hasta',         key:'fin',         width:14 },
      { header:'Días hábiles',  key:'dias',        width:13 },
      { header:'Estado',        key:'estado',      width:14 },
      { header:'Justificación', key:'just',        width:18 },
      { header:'Cubierto por',  key:'cubierto',    width:22 },
      { header:'Reincidencia',  key:'reincid',     width:14 },
      { header:'Registrado por',key:'reg',         width:22 },
    ]
    ws.getRow(1).eachCell(cell => {
      cell.fill = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL } }
      cell.font = { bold:true, color:{ argb:'FFFFFFFF' }, size:9 }
      cell.alignment = { horizontal:'center', vertical:'middle' }
    })
    ws.getRow(1).height = 20

    let sql = `SELECT a.*, p.nombre AS personal_nombre, cb.nombre AS cubierto_nombre,
               u.nombre AS registrado_nombre
               FROM ausentismo a
               JOIN personal p ON p.id=a.personal_id
               LEFT JOIN personal cb ON cb.id=a.cubierto_por
               JOIN usuarios u ON u.id=a.registrado_por WHERE 1=1`
    const params = []
    if (personal_id) { sql += ' AND a.personal_id=?'; params.push(personal_id) }
    if (tipo)        { sql += ' AND a.tipo=?'; params.push(tipo) }
    if (estado)      { sql += ' AND a.estado=?'; params.push(estado) }
    if (justificacion) { sql += ' AND a.justificacion=?'; params.push(justificacion) }
    if (desde)       { sql += ' AND a.fecha_inicio>=?'; params.push(desde) }
    if (hasta)       { sql += ' AND a.fecha_fin<=?'; params.push(hasta) }
    sql += ' ORDER BY a.fecha_inicio DESC'
    const [rows] = await db.query(sql, params)

    rows.forEach((r, i) => {
      const row = ws.addRow({
        nombre:   r.personal_nombre,
        tipo:     r.tipo.replace(/_/g,' '),
        inicio:   r.fecha_inicio ? new Date(r.fecha_inicio).toLocaleDateString('es-HN') : '—',
        fin:      r.fecha_fin    ? new Date(r.fecha_fin).toLocaleDateString('es-HN')    : '—',
        dias:     r.dias_habiles,
        estado:   r.estado,
        just:     r.justificacion,
        cubierto: r.cubierto_nombre || '—',
        reincid:  r.reincidencia ? 'Sí' : 'No',
        reg:      r.registrado_nombre,
      })
      const bg = i % 2 === 0 ? 'FFF1F5F9' : 'FFFFFFFF'
      row.eachCell(cell => {
        cell.fill = { type:'pattern', pattern:'solid', fgColor:{ argb: bg } }
        cell.font = { size:9 }
        cell.alignment = { vertical:'middle' }
      })
      row.height = 16
    })

    const fecha = hoyLocal()
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="ausentismo_${fecha}.xlsx"`)
    require('../services/reportLayout').excelPrint(ws,{headerRow:1}); await wb.xlsx.write(res)
    res.end()
  } catch(e) {
    console.error('ERROR reporteAusentismoExcel:', e.message)
    res.status(500).json({ error: e.message })
  }
}
