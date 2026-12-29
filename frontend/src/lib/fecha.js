// Utilidades de fecha en la zona horaria del hospital (America/Tegucigalpa).
//
// No usar `fecha.toISOString()` para "hoy" o "el mes actual": toISOString()
// SIEMPRE devuelve la fecha en UTC. Honduras está en UTC-6, así que la fecha
// en UTC avanza al día siguiente a las 6:00 PM hora local — seis horas antes
// de la medianoche real. Eso hace que, después de esa hora, el sistema busque
// datos del "día siguiente" (turno Noche) mientras localmente sigue siendo hoy.

const TZ = 'America/Tegucigalpa'

export function hoyLocal(fecha = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(fecha)
}

export function mesLocal(fecha = new Date()) {
  return hoyLocal(fecha).slice(0, 7)
}

export function fechaSQL(valor) {
  if (!valor) return hoyLocal()
  if (valor instanceof Date) return valor.toISOString().slice(0, 10)
  const texto = String(valor)
  const m = texto.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : texto.slice(0, 10)
}



// Formatea un DATETIME del hospital sin reinterpretarlo en UTC. El backend de
// auditoría envía YYYY-MM-DD HH:mm:ss como hora de Honduras.
export function fechaHoraHospital(valor) {
  if (!valor) return '—'
  const m = String(valor).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/)
  if (m) return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`
  const d = new Date(valor)
  if (Number.isNaN(d.getTime())) return String(valor)
  return d.toLocaleString('es-HN', {
    timeZone: TZ, day:'2-digit', month:'2-digit', year:'numeric',
    hour:'2-digit', minute:'2-digit', hour12:false
  })
}
