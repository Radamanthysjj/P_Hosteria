const db = require('../config/db')
const { fechaHoraLocalSQL } = require('../utils/fecha')

async function registrarAuditoria({ usuario_id, usuario_nombre, accion, modulo, detalle, ip }) {
  try {
    await db.query(
      'INSERT INTO auditoria (usuario_id, usuario_nombre, accion, modulo, detalle, ip, fecha) VALUES (?,?,?,?,?,?,?)',
      [usuario_id || null, usuario_nombre || 'Sistema', accion, modulo, detalle || null, ip || null, fechaHoraLocalSQL()]
    )
  } catch (e) {
    console.error('Error al registrar auditoría:', e.message)
  }
}

module.exports = { registrarAuditoria }
