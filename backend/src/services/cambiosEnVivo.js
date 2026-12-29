// Eventos no confidenciales. Sin carga de datos; consultas posteriores aplican
// la autorización existente. En despliegues con múltiples instancias se necesitaría
// Pub/Sub compartido (p. ej. Redis), porque esta lista es local al proceso.
const clientes = new Set()
const MAX_CLIENTES = 250
const canales = [
  [/^\/(?:chequeos|observaciones|turnos-diarios|areas|items-checklist)(?:\/|$)/, 'limpieza'],
  [/^\/limpieza\/evidencias(?:\/|$)/, 'evidencias'],
  [/^\/(?:inventario|cocina\/productos|hosteria\/operaciones)(?:\/|$)/, 'inventario'],
  [/^\/cocina\/solicitudes(?:\/|$)/, 'solicitudes'],
  [/^\/(?:asistencia|roles-excel)(?:\/|$)/, 'asistencia'],
  [/^\/(?:ausentismo|cambios-turno|saldo-vacaciones|feriados|programacion-laboral)(?:\/|$)/, 'ausentismo'],
  [/^\/archivos(?:\/|$)/, 'archivos'],
]
function clasificarCambio(path) {
  for (const [patron, canal] of canales) if (patron.test(path)) return canal
  return null
}
function emitirCambios(canal) {
  // Solo nombres de canal; NO se difunden IDs, nombres, fotografías o fechas.
  const mensaje = `event: cambio\ndata: ${JSON.stringify({ canal })}\n\n`
  for (const cliente of clientes) {
    try { cliente.write(mensaje) } catch { clientes.delete(cliente) }
  }
}
function registrarCliente(req, res) {
  if (clientes.size >= MAX_CLIENTES) return res.status(503).json({ error: 'Demasiadas conexiones simultáneas.' })
  res.status(200)
  res.set({
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no',
  })
  res.flushHeaders()
  res.write(': conectado\nretry: 5000\n\n')
  clientes.add(res)
  const ping = setInterval(() => {
    try { res.write(': activo\n\n') } catch { clearInterval(ping); clientes.delete(res) }
  }, 25000)
  // Reabrir periódicamente fuerza a revalidar autenticación/caducidad.
  const renovacion = setTimeout(() => { try { res.end() } catch {} }, 5 * 60 * 1000)
  const limpiar = () => { clearInterval(ping); clearTimeout(renovacion); clientes.delete(res) }
  req.on('close', limpiar)
  res.on('close', limpiar)
}
module.exports = { clasificarCambio, emitirCambios, registrarCliente }
