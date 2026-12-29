import { useEffect, useRef, useState } from 'react'

/** Avisos sin datos de usuario. Reconsultar siempre API autorizada.
 *  Si el canal SSE falla, mantiene respaldo periódico y refresco al volver a la pestaña.
 *  Nunca reconstruye formularios o cambia filtros activos.
 */
export default function useLiveRefresh(canales, actualizar, { intervalo = 45000, habilitado = true } = {}) {
  const ultimo = useRef(actualizar)
  ultimo.current = actualizar
  const [estado, setEstado] = useState('conectando')
  const [ultimoCambio, setUltimoCambio] = useState(null)
  const nombres = Array.isArray(canales) ? canales.join('|') : String(canales)
  useEffect(() => {
    if (!habilitado) { setEstado('pausado'); return }
    let cerrado = false
    let pendiente = null
    let enCurso = false
    let rependiente = false
    const activar = () => {
      if (cerrado || document.hidden) return
      clearTimeout(pendiente)
      pendiente = setTimeout(async () => {
        if (enCurso) { rependiente = true; return }
        enCurso = true
        try { await ultimo.current?.(); if (!cerrado) setUltimoCambio(new Date()) }
        catch { /* el módulo muestra su propio error de carga */ }
        finally { enCurso = false; if (rependiente && !cerrado) { rependiente = false; activar() } }
      }, 350)
    }
    let evento = null
    if (typeof EventSource !== 'undefined') {
      evento = new EventSource('/api/eventos', { withCredentials: true })
      evento.onopen = () => { if (!cerrado) setEstado('en_vivo') }
      evento.onerror = () => { if (!cerrado) setEstado('reconectando') }
      evento.addEventListener('cambio', ev => {
        try { if (nombres.split('|').includes(JSON.parse(ev.data)?.canal)) activar() } catch { /* evento inválido */ }
      })
    } else setEstado('respaldo')
    const timer = setInterval(activar, Math.max(intervalo, 15000))
    const volver = () => { if (!document.hidden) activar() }
    document.addEventListener('visibilitychange', volver)
    return () => { cerrado = true; clearInterval(timer); clearTimeout(pendiente); document.removeEventListener('visibilitychange', volver); evento?.close() }
  }, [nombres, intervalo, habilitado])
  return { estado, ultimoCambio }
}
