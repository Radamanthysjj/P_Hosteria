// Utilidades de fecha en la zona horaria del hospital (America/Tegucigalpa).
//
// Regla crítica: nunca usar toISOString() para decidir qué día/hora es en el
// hospital. ISO trabaja en UTC y Honduras está en UTC-6 todo el año.

const TZ = process.env.APP_TZ || 'America/Tegucigalpa'

function partesLocal(fecha = new Date()) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(fecha)
  const out = {}
  for (const p of partes) if (p.type !== 'literal') out[p.type] = p.value
  return out
}

function hoyLocal(fecha = new Date()) {
  const p = partesLocal(fecha)
  return `${p.year}-${p.month}-${p.day}`
}

function horaLocal(fecha = new Date()) {
  return Number(partesLocal(fecha).hour)
}

function fechaHoraLocalSQL(fecha = new Date()) {
  const p = partesLocal(fecha)
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`
}

function mesActualLocal(fecha = new Date()) {
  return hoyLocal(fecha).slice(0, 7)
}

// Suma/resta días a una fecha YYYY-MM-DD sin depender de la zona horaria del
// contenedor. Usamos UTC al mediodía únicamente como aritmética de calendario.
function desplazarFechaSQL(valor, dias) {
  const f = fechaSQL(valor)
  const [y,m,d] = f.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m-1, d + Number(dias || 0), 12, 0, 0))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,'0')}-${String(dt.getUTCDate()).padStart(2,'0')}`
}

// Normaliza valores DATE provenientes de MySQL o del navegador a YYYY-MM-DD.
function fechaSQL(valor) {
  if (!valor) return hoyLocal()
  if (valor instanceof Date) {
    // Los DATE de mysql2 pueden materializarse como Date. Para DATE puro se
    // toma la porción de calendario que ya representa el valor SQL.
    return valor.toISOString().slice(0, 10)
  }
  const texto = String(valor)
  const m = texto.match(/^(\d{4}-\d{2}-\d{2})/)
  return m ? m[1] : texto.slice(0, 10)
}

function esTurnoNoche(turno) {
  const t = String(turno || '').trim().toLowerCase()
  return t === 'noche' || t === 'c' || t === 'turno c'
}

module.exports = {
  hoyLocal, mesActualLocal, fechaSQL, TZ,
  partesLocal, horaLocal, fechaHoraLocalSQL, desplazarFechaSQL, esTurnoNoche
}
