import { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react'
import api from '../lib/api'

const AuthCtx = createContext(null)

const INACTIVIDAD_MIN = 30  // minutos antes de cerrar sesión

export function AuthProvider({ children }) {
  const [user, setUser]           = useState(null)
  // Versión compartida de fotos: actualiza a la vez el encabezado, menú y perfil.
  const [fotoVersiones, setFotoVersiones] = useState({})
  const notificarFoto = useCallback((tipo, id) => {
    const key = `${tipo}:${id}`
    setFotoVersiones(prev => ({ ...prev, [key]: Date.now() + Math.random() }))
  }, [])
  const [permisos, setPermisos]   = useState(null) // null = aún no cargados; [] tras cargar
  const [loading, setLoading]     = useState(true)
  const [avisoExpira, setAvisoExpira] = useState(false) // aviso 2 min antes
  const timerInactividad = useRef(null)
  const timerAviso       = useRef(null)
  const ultimaActividad = useRef(Date.now())
  const ultimoPulso = useRef(0)
  const pulsoPendiente = useRef(null)
  const claveActividad = user ? `hsl-actividad:${user.rol==='empleado'?'empleado':'usuario'}:${user.id}` : null

  const cargarPermisos = () => {
    api.get('/auth/mis-permisos').then(r => setPermisos(r.data)).catch(() => setPermisos([]))
  }

  // La cookie HttpOnly sobrevive a F5; el servidor decide si sigue vigente.
  useEffect(() => {
    localStorage.removeItem('token')
    sessionStorage.removeItem('token')
    let active = true
    api.get('/auth/me').then(r => {
      if (active) { setUser(r.data.user); cargarPermisos() }
    }).catch(() => {}).finally(() => { if(active) setLoading(false) })
    return () => { active = false }
  }, [])

  // ── Reiniciar timer de inactividad ────────────────────────────
  const resetTimer = useCallback((remoto = false) => {
    if (!user) return
    clearTimeout(timerInactividad.current)
    clearTimeout(timerAviso.current)
    setAvisoExpira(false)
    ultimaActividad.current = Date.now()
    if (remoto !== true) {
      const send = () => {
        clearTimeout(pulsoPendiente.current)
        pulsoPendiente.current = null
        const now=Date.now()
        ultimoPulso.current=now
        try { localStorage.setItem(claveActividad, String(now)) } catch {}
        api.post('/perfil/actividad').catch(() => { ultimoPulso.current = 0 })
      }
      const restante=15000-(Date.now()-ultimoPulso.current)
      if(restante<=0)send()
      else if(!pulsoPendiente.current)pulsoPendiente.current=setTimeout(send,restante)
    }

    // Aviso 2 minutos antes de expirar
    timerAviso.current = setTimeout(() => {
      setAvisoExpira(true)
    }, (INACTIVIDAD_MIN - 2) * 60 * 1000)

    // Cerrar sesión al expirar
    timerInactividad.current = setTimeout(() => {
      logout()
    }, INACTIVIDAD_MIN * 60 * 1000)
  }, [user, claveActividad])

  // Detectar actividad del usuario
  useEffect(() => {
    if (!user) return
    const eventos = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart', 'touchmove', 'click']
    const handler = () => { if(document.visibilityState==='visible') resetTimer() }
    const sync = e => {if(e.key===claveActividad && e.newValue && Number(e.newValue)>ultimaActividad.current) resetTimer(true)}
    window.addEventListener('storage',sync)
    eventos.forEach(e => window.addEventListener(e, handler, { passive: true }))
    ultimoPulso.current=0
    resetTimer() // iniciar timer al cargar
    return () => {
      clearTimeout(pulsoPendiente.current);pulsoPendiente.current=null
      window.removeEventListener('storage',sync)
      eventos.forEach(e => window.removeEventListener(e, handler))
      clearTimeout(timerInactividad.current)
      clearTimeout(timerAviso.current)
    }
  }, [user, resetTimer, claveActividad])

  const login = (userData) => {
    setUser(userData)
    cargarPermisos()
  }

  const logout = async () => {
    clearTimeout(pulsoPendiente.current);pulsoPendiente.current=null
    try { await api.post('/auth/logout') } catch { /* vencida o revocada */ }
    clearTimeout(timerInactividad.current)
    clearTimeout(timerAviso.current)
    setUser(null)
    setFotoVersiones({})
    setPermisos(null)
    setAvisoExpira(false)
    window.location.href = '/login'
  }

  // true si no hay restricción explícita para ese módulo (comportamiento
  // por defecto) o si el módulo está explícitamente permitido.
  const puedeVer = modulo => {
    if (!permisos) return !user?.rol?.startsWith('rol_') // roles personalizados: negar hasta cargar
    const p = permisos.find(x => x.modulo === modulo)
    return p ? p.puede_ver : !user?.rol?.startsWith('rol_')
  }
  const puedeEditar = modulo => {
    if (!permisos) return !user?.rol?.startsWith('rol_')
    const p = permisos.find(x => x.modulo === modulo)
    return p ? p.puede_editar : !user?.rol?.startsWith('rol_')
  }

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout, fotoVersiones, notificarFoto, avisoExpira, resetTimer, INACTIVIDAD_MIN, permisos, puedeVer, puedeEditar }}>
      {children}
      {user&&avisoExpira&&<div role="status" className="fixed bottom-4 right-4 left-4 sm:left-auto z-[120] card p-4 shadow-xl max-w-md"><p className="font-semibold">Sesión próxima a finalizar</p><p className="text-sm mt-1">Continúa trabajando para mantener tu sesión.</p><button type="button" className="btn-primary btn-sm mt-3" onClick={()=>resetTimer()}>Continuar sesión</button></div>}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => useContext(AuthCtx)
