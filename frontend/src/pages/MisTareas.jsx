import {areasAsignadas,calcularAsignacion,cuenta,sumar,porcentaje,preferirChequeo,formatoPct,estado as estadoCumplimiento} from '../lib/cumplimientoCore.mjs'
import { ClipboardList as HslClipboardList, FileText as HslFileText, AlertTriangle as HslAlertTriangle, MapPin as HslMapPin, Sun as HslSun, Sunset as HslSunset, MoonStar as HslMoonStar, Clock as HslClock, CheckCircle as HslCheckCircle, XCircle as HslXCircle, SprayCan as HslSprayCan, Trash2 as HslTrash2, Building2 as HslBuilding2 } from 'lucide-react'
import useLiveRefresh from '../lib/useLiveRefresh'
import EvidenciaArea from '../components/EvidenciaArea'
import { useState, useEffect, useRef } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { Link } from 'react-router-dom'
import AvatarPerfil from '../components/AvatarPerfil'
import { hoyLocal, fechaSQL } from '../lib/fecha'
import { seleccionarTurnoActual } from '../lib/tareasActuales.mjs'

const TURNO_ICON = { 'Mañana':HslSun,'Tarde':HslSunset,'Noche':HslMoonStar,'Manana':HslSun }
  const renderTurnoIcon = (Icon=HslClock) => <Icon className="hsl-inline-icon" aria-hidden="true" focusable="false"/>
const TURNO_COLOR = {
  'Mañana':'bg-amber-100 text-amber-700','Manana':'bg-amber-100 text-amber-700',
  'Tarde':'bg-blue-100 text-blue-700','Noche':'bg-indigo-100 text-indigo-700'
}

export default function MisTareas() {
  const { user, logout } = useAuth()
  const [fechaConsulta,setFechaConsulta] = useState(() => hoyLocal())
  // El empleado siempre consulta el día actual del hospital, incluso tras medianoche.
  useEffect(() => {
    const id = setInterval(() => {
      const actual = hoyLocal()
      setFechaConsulta(anterior => anterior === actual ? anterior : actual)
    }, 60000)
    return () => clearInterval(id)
  }, [])
  const [turno, setTurno]     = useState(null)
  const [areas, setAreas]     = useState([])
  const [chequeos, setChequeos] = useState({})
  const [obs, setObs]         = useState('')
  const [obsGuardada, setObsGuardada] = useState('')
  const [areaActiva, setAreaActiva] = useState(null)
  const [fotoItemId,setFotoItemId] = useState(null)
  const [requisitosFotos,setRequisitosFotos] = useState({})
  const [saving, setSaving]   = useState(false)
  const [flash, setFlash]     = useState(false)
  const [loading, setLoading] = useState(true)
  const [confirmNoReal, setConfirmNoReal] = useState(null)
  const [error, setError]       = useState('')
  const [guardandoTarea, setGuardandoTarea] = useState(null)
  // Una referencia síncrona evita que un aviso SSE refresque mientras se guarda un checklist.
  // El estado React puede ir un render por detrás de la notificación del backend.
  const operacionPendiente = useRef(false)
  const recargaPendiente = useRef(false)

  useEffect(() => { cargar({ inicial: true }) }, [fechaConsulta])
  // Actualiza periódicamente el estado del turno; el servidor es quien
  // impone la hora de cierre, incluso si la tablet tiene el reloj alterado.
  useEffect(() => {
    const t=setInterval(()=>{if(!operacionPendiente.current) cargar({inicial:false})},30000)
    return ()=>clearInterval(t)
  },[fechaConsulta,areaActiva])
  useLiveRefresh(['limpieza','evidencias'], () => {
    if (operacionPendiente.current || saving || fotoItemId) return
    return cargar({ inicial: false })
  })
  useEffect(()=>{api.get('/limpieza/evidencias/reglas').then(r=>setRequisitosFotos(Object.fromEntries(r.data.flatMap(a=>(a.items||[]).map(i=>[i.id,i.obligatoria]))))).catch(()=>{})},[])

  const cargar = async ({ inicial = false } = {}) => {
    // En las actualizaciones en vivo no desmontar la vista de la tarea ni reiniciar el scroll.
    if (inicial) setLoading(true)
    if (recargaPendiente.current) return
    recargaPendiente.current = true
    try {
      const [td, ar] = await Promise.all([
        api.get(`/turnos-diarios?fecha=${fechaConsulta}`),
        api.get('/areas')
      ])
      const miTurno = seleccionarTurnoActual(td.data, user.personal_id, fechaConsulta)
      setError('')
      setTurno(miTurno)
      setAreas(ar.data)
      if (miTurno) await cargarChequeos(miTurno)
      else { setChequeos({}); setAreaActiva(null) }
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudieron cargar tus tareas. Intenta nuevamente.')
      setTurno(null)
    } finally {
      recargaPendiente.current = false
      if (inicial) setLoading(false)
    }
  }

  const cargarChequeos = async (miTurno) => {
    const t = miTurno || turno
    const r = await api.get(`/chequeos?fecha=${fechaSQL(t.fecha)}`)
    const idx = {}
    r.data.filter(c => Number(c.personal_id) === Number(user.personal_id)).forEach(c => {
      const aid = c.asig_diaria_id || c.asignacion_id
      const key = `${aid}_${c.item_id}`
      idx[key] = preferirChequeo(idx[key],c)
    })
    setChequeos(idx)
  }

  const toggle = async (asignId, itemId, completado) => {
    if (operacionPendiente.current || !turno?.puede_editar) return
    operacionPendiente.current = true
    setError('')
    setGuardandoTarea(`${asignId}_${itemId}`)
    try {
      const r = await api.post('/chequeos/toggle', {
        personal_id: user.personal_id,
        asignacion_id: asignId,
        item_id: itemId,
        fecha: fechaSQL(turno.fecha),
        completado,
        no_realizado: false
      })
      const key = `${asignId}_${itemId}`
      setChequeos(prev => ({
        ...prev,
        [key]: { ...(prev[key] || {}), ...r.data, item_id: itemId, personal_id: user.personal_id, asig_diaria_id: asignId }
      }))
      await cargarChequeos()
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo guardar la tarea. Intenta nuevamente.')
    } finally {
      operacionPendiente.current = false
      setGuardandoTarea(null)
    }
  }

  const marcarNoRealizadoArea = async (area, asignId) => {
    if (operacionPendiente.current) return
    operacionPendiente.current = true
    setError('')
    try {
      await api.post('/chequeos/no-realizado-area', {
        personal_id: user.personal_id,
        area_id: area.id,
        asignacion_id: asignId,
        fecha: fechaSQL(turno.fecha)
      })
      setConfirmNoReal(null)
      await cargarChequeos()
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo marcar el área como no realizada.')
      setConfirmNoReal(null)
    } finally {
      operacionPendiente.current = false
    }
  }

  const guardarObs = async (asignId) => {
    if (!obs.trim() || !turno?.puede_editar) return
    setSaving(true)
    setError('')
    try {
      await api.post('/observaciones', {
        personal_id: user.personal_id,
        asignacion_id: asignId,
        texto: obs, fecha: fechaSQL(turno.fecha)
      })
      setObsGuardada(obs)
      setFlash(true)
      setTimeout(() => setFlash(false), 2500)
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo guardar la observación.')
    } finally {
      setSaving(false)
    }
  }

  const areasParaAsign = asign=>areasAsignadas(areas,asign)
  const datosAsign = asign=>calcularAsignacion(areas,asign,id=>chequeos[`${asign.id}_${id}`])
  const datosTurno = sumar((turno?.asignaciones||[]).map(datosAsign))
  const turnoFuturo=!!turno?.turno_no_iniciado&&!datosTurno.completados&&!datosTurno.no_realizados
  const progreso = estadoCumplimiento(datosTurno,turnoFuturo)==='sin_iniciar'?null:porcentaje(datosTurno.completados,datosTurno.total)
  const getAreaPct = (asignId,area) => {const d=cuenta(area.items,id=>chequeos[`${asignId}_${id}`]);return estadoCumplimiento(d,turnoFuturo)==='sin_iniciar'?null:porcentaje(d.completados,d.total)}

  const fecha = new Date(`${fechaConsulta}T12:00:00Z`).toLocaleDateString('es-HN', { timeZone:'UTC', weekday:'long', day:'numeric', month:'long' })

  if (loading) return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex items-center justify-center">
      <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
    </div>
  )

  // Un fallo de red no debe confundirse con un día sin asignaciones.
  if (error && !turno) return (
    <div role="alert" className="min-h-[70dvh] flex flex-col items-center justify-center p-5 text-center bg-slate-50 dark:bg-slate-900">
      <h2 className="font-bold text-lg text-red-700 dark:text-red-300">No se pudieron consultar las asignaciones</h2>
      <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 max-w-sm">{error}</p>
      <button className="btn-primary mt-4" onClick={() => cargar({ inicial: true })}>Reintentar</button>
      <button className="text-sm text-slate-500 mt-4" onClick={logout}>Cerrar sesión</button>
    </div>
  )

  // Sin asignaciones activas del día no aparece ningún checklist.
  if (!turno) return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col items-center justify-center p-6 text-center">
      <div className="text-6xl mb-4"><HslClipboardList className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
      <h2 className="text-xl font-bold text-slate-700 dark:text-slate-200 mb-2">Sin checklist asignado para hoy</h2>
      <p className="text-slate-500 dark:text-slate-400 text-sm mb-6 max-w-xs">
        No tienes actividades de limpieza asignadas para hoy. Consulta con tu supervisor si esperabas alguna.
      </p>

      <Link to="/mi-perfil-empleado" className="btn-secondary btn-sm mb-3">Mi perfil y fotografía</Link>
      <button onClick={logout} className="text-sm text-slate-400 hover:text-red-500 transition-colors">Cerrar sesión</button>
    </div>
  )

  // Vista área activa
  if (areaActiva) {
    const asign = turno.asignaciones[0] // usamos la primera asignación del turno
    const asignSel = turno.asignaciones.find(a => a.id === areaActiva.asignId) || turno.asignaciones[0]
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
        {/* Header */}
        <div className="bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
          <button onClick={() => setAreaActiva(null)} className="text-blue-600 dark:text-blue-400 font-medium text-sm">← Volver</button>
          <div className="flex-1 text-center">
            <div className="font-semibold text-slate-700 dark:text-slate-200 text-sm">{areaActiva.area.nombre}</div>
            <div className="text-xs text-slate-400">{areaActiva.zona}</div>
          </div>
          <div className="text-sm font-bold text-blue-600">{formatoPct(getAreaPct(areaActiva.asignId, areaActiva.area))}</div>
        </div>

        <div className="p-4 space-y-3 max-w-lg mx-auto">
          {!turno.puede_editar && <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm">Turno cerrado. Podés consultar el checklist y sus evidencias, pero no modificar registros.</div>}
          {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
          {areaActiva.area.items.map(item => {
            const c      = chequeos[`${areaActiva.asignId}_${item.id}`]
            const done   = c?.completado || false
            const noReal = c?.no_realizado || false

            if (noReal) return (
              <div key={item.id} className="flex items-center gap-3 p-4 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/40">
                <div className="w-6 h-6 rounded-full bg-red-200 dark:bg-red-900/60 flex items-center justify-center shrink-0">
                  <span className="text-red-500 text-xs font-bold">✕</span>
                </div>
                <span className="flex-1 text-sm line-through text-red-400">{item.descripcion}</span>
              </div>
            )

            return (
              <button key={item.id}
                onClick={() => toggle(areaActiva.asignId, item.id, !done)}
                disabled={!!guardandoTarea || !turno.puede_editar}
                type="button"
                className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 transition-all active:scale-98 text-left ${
                  done
                    ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-400 dark:border-emerald-600'
                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-blue-300'
                }`}>
                <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-all ${
                  done ? 'bg-emerald-500' : 'bg-slate-100 dark:bg-slate-700 border-2 border-slate-300 dark:border-slate-500'
                }`}>
                  {done && <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="white" strokeWidth="2.5"><polyline points="2 7 5.5 10.5 12 3.5"/></svg>}
                </div>
                <span className={`flex-1 text-sm font-medium ${done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>
                  {item.descripcion}
                </span>
                {done && <span className="text-emerald-500 text-lg">✓</span>}
              </button>
            )
          })}

          <div className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 space-y-2">
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">Evidencias por actividad</h3>
            {areaActiva.area.items.map(item=><div key={item.id}>
              <button type="button" className="w-full flex justify-between gap-2 items-center text-left rounded-lg border border-slate-200 dark:border-slate-600 p-2 text-xs text-slate-700 dark:text-slate-200" onClick={()=>setFotoItemId(v=>v===item.id?null:item.id)}>
                <span>{item.descripcion}</span><span className={requisitosFotos[item.id]?'text-amber-600 dark:text-amber-300 font-bold':'text-blue-600 dark:text-blue-300'}>{requisitosFotos[item.id]?'Fotos requeridas':'Fotos opcionales'}</span>
              </button>
              {fotoItemId===item.id&&<div className="pt-2"><EvidenciaArea asignacionId={areaActiva.asignId} areaId={areaActiva.area.id} itemId={item.id} soloLectura={!turno.puede_editar}/></div>}
            </div>)}
          </div>
          <EvidenciaArea asignacionId={areaActiva.asignId} areaId={areaActiva.area.id} soloLectura={!turno.puede_editar} />

          {/* Observación */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 mt-4">
            <label className="text-sm font-semibold text-slate-700 dark:text-slate-200 block mb-2"><HslFileText className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Observación</label>
            <textarea
              className="input resize-none text-sm"
              rows={3}
              value={obs}
              onChange={e => setObs(e.target.value)}
              placeholder="¿Encontraste algún problema en esta área?"
            />
            <div className="flex items-center gap-3 mt-2">
              <button onClick={() => guardarObs(areaActiva.asignId)} disabled={saving || !obs.trim() || !turno.puede_editar} className="btn-primary btn-sm">
                {saving ? 'Guardando...' : 'Guardar nota'}
              </button>
              {flash && <span className="text-emerald-600 text-xs font-medium">✓ Guardado</span>}
            </div>
          </div>
        </div>

        {/* Modal confirmar no realizado */}
        {confirmNoReal && (
          <div className="fixed inset-0 bg-black/50 z-50 flex items-end justify-center p-4">
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 w-full max-w-sm shadow-2xl">
              <div className="text-3xl mb-3 text-center"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
              <h3 className="font-bold text-slate-800 dark:text-white text-center mb-2">¿No realizaste estas tareas?</h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 text-center mb-5">
                Se marcará <strong>{confirmNoReal.area.nombre}</strong> como no realizada.
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirmNoReal(null)} className="flex-1 btn-secondary py-3">Cancelar</button>
                <button onClick={() => marcarNoRealizadoArea(confirmNoReal.area, confirmNoReal.asignId)} className="flex-1 btn-danger py-3">Confirmar</button>
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // Vista principal — lista de áreas
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white px-4 pt-8 pb-6">
        <div className="max-w-lg mx-auto">
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-blue-200 text-xs uppercase tracking-wide">Bienvenido</p>
              <div className="flex items-center gap-3 mt-1"><Link to="/mi-perfil-empleado" aria-label="Mi perfil"><AvatarPerfil user={user} size={38}/></Link><h1 className="text-xl font-bold">{user.nombre}</h1></div>
            </div>
            <button onClick={logout} className="text-blue-200 hover:text-white text-xs border border-blue-400/50 px-3 py-1.5 rounded-xl transition-colors">
              Salir
            </button>
          </div>
          <div className="flex items-center gap-3">
            <span className={`text-sm px-3 py-1 rounded-full font-medium bg-white/20`}>
              {renderTurnoIcon(TURNO_ICON[turno.turno])} Turno {turno.turno}
            </span>
            <span className="text-blue-200 text-sm capitalize">{fecha}</span>
          </div>
          {turno.continua_del_dia_anterior && (
            <div className="mt-3 text-xs bg-white/15 border border-white/20 rounded-xl px-3 py-2">
              Turno iniciado el {fechaSQL(turno.fecha)} · puedes completar el checklist hasta las <strong>6:15 a. m.</strong>
            </div>
          )}
        </div>
      </div>

      {/* Progreso general */}
      <div className="max-w-lg mx-auto px-4 -mt-3">
        <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-md p-4 border border-slate-100 dark:border-slate-700">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">Progreso del turno</span>
            <span className={`text-lg font-bold ${
              progreso === 100
                ? 'text-emerald-600' : 'text-blue-600'
            }`}>
              {formatoPct(progreso)}
            </span>
          </div>
          <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-3">
            <div
              className={`h-3 rounded-full transition-all duration-500 ${
                progreso === 100
                  ? 'bg-emerald-500' : 'bg-blue-500'
              }`}
              style={{ width: `${progreso??0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Áreas asignadas */}
      <div className="max-w-lg mx-auto px-4 py-5 space-y-3">
        {error && <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>}
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-slate-400 uppercase tracking-wider px-1">Tus áreas asignadas</h2>

        </div>
        {!turno.puede_editar && <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm">Turno cerrado · Solo consulta. Los cambios posteriores requieren autorización administrativa.</div>}

        {!turno.asignaciones.length && (
          <div className="text-center py-8 text-slate-400 text-sm">
            Sin áreas asignadas para hoy.<br/>Consulta con tu supervisor.
          </div>
        )}

        {turno.asignaciones.map(asign => (
          <div key={asign.id}>
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider px-1 mb-2">
              <HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {asign.zona}
            </h3>
            {areasParaAsign(asign).map(area => {
              const pct = getAreaPct(asign.id, area)
              const allDone = pct === 100
              const allNoReal = area.items.length > 0 && area.items.every(i => chequeos[`${asign.id}_${i.id}`]?.no_realizado)
              return (
                <button
                  key={area.id}
                  onClick={() => {setFotoItemId(null);setAreaActiva({ area, asignId: asign.id, zona: asign.zona })}}
                  className={`w-full flex items-center gap-4 p-4 rounded-2xl border-2 mb-2 transition-all active:scale-95 text-left ${
                    allDone
                      ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-300 dark:border-emerald-700'
                      : allNoReal
                      ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50'
                      : pct > 0
                      ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}>
                  <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-xl shrink-0 ${
                    allDone ? 'bg-emerald-100 dark:bg-emerald-900/40'
                    : allNoReal ? 'bg-red-100 dark:bg-red-900/40'
                    : 'bg-slate-100 dark:bg-slate-700'
                  }`}>
                    {allDone ? <HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> : allNoReal ? <HslXCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> : area.nombre === 'Pasillos' ? <HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> : area.nombre === 'Baños' ? <HslSprayCan className="hsl-inline-icon" aria-hidden="true" focusable="false"/> : area.nombre === 'Basureros' ? <HslTrash2 className="hsl-inline-icon" aria-hidden="true" focusable="false"/> : <HslBuilding2 className="hsl-inline-icon" aria-hidden="true" focusable="false"/>}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-700 dark:text-slate-200 text-sm">{area.nombre}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{area.items.length} tareas</div>
                    <div className="w-full bg-slate-200 dark:bg-slate-600 rounded-full h-1.5 mt-2">
                      <div className={`h-1.5 rounded-full transition-all ${allDone?'bg-emerald-500':pct>0?'bg-amber-400':'bg-slate-300'}`}
                        style={{width:`${pct??0}%`}}/>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className={`text-sm font-bold ${allDone?'text-emerald-600':pct>0?'text-amber-600':'text-slate-400'}`}>{formatoPct(pct)}</span>
                    <svg className="ml-auto mt-1 text-slate-300" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="9 18 15 12 9 6"/></svg>
                  </div>
                </button>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
