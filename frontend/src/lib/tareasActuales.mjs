// Selección compartida y testeable sin React ni acceso a MySQL.
// Las tareas de la noche anterior se muestran solo si siguen activas hoy.
export function seleccionarTurnoActual(turnos, personalId, hoy) {
  if (!Array.isArray(turnos)) return null
  const candidatos = turnos.filter(t =>
    Number(t.personal_id) === Number(personalId) &&
    Array.isArray(t.asignaciones) && t.asignaciones.length > 0 &&
    (String(t.fecha).slice(0, 10) === hoy || (t.continua_del_dia_anterior === true && t.puede_editar === true))
  )
  return candidatos.find(t => t.continua_del_dia_anterior && t.puede_editar) ||
    candidatos.find(t => String(t.fecha).slice(0, 10) === hoy) || null
}
