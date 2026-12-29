import {areasAsignadas,calcularAsignacion,cuenta,sumar,porcentaje,estado as estadoCumplimiento,etiquetas,formatoPct,preferirChequeo} from '../lib/cumplimientoCore.mjs'
import ModuleReportButton from '../components/ModuleReportButton'
import { AlertTriangle as HslAlertTriangle, MapPin as HslMapPin, FileText as HslFileText, Sun as HslSun, Sunset as HslSunset, MoonStar as HslMoonStar, Clock as HslClock } from 'lucide-react'
import { ClipboardCheck as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import EvidenciaArea from '../components/EvidenciaArea'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { CheckCircle2, Circle, XCircle, ChevronRight, ClipboardList, RotateCcw } from 'lucide-react'
import { hoyLocal, fechaSQL } from '../lib/fecha'
import useLiveRefresh from '../lib/useLiveRefresh'

const TURNO_COLOR = {
  'Mañana': 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  'Tarde':  'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  'Noche':  'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
}
const TURNO_ICON = { 'Mañana':HslSun,'Tarde':HslSunset,'Noche':HslMoonStar }
  const renderTurnoIcon = (Icon=HslClock) => <Icon className="hsl-inline-icon" aria-hidden="true" focusable="false"/>

export default function Checklist() {
  const { user } = useAuth()
  const today = hoyLocal()
  const [areas, setAreas]           = useState([])
  const [chequeos, setChequeos]     = useState({})
  const [obs, setObs]               = useState({})
  const [selected, setSelected]     = useState(null)   // turno_diario completo
  const [asignSel, setAsignSel]     = useState(null)   // asignacion_diaria
  const [search, setSearch]         = useState('')
  const [obsTxt, setObsTxt]         = useState('')
  const [saving, setSaving]         = useState(false)
  const [flash, setFlash]           = useState(false)
  const [sedeId, setSedeId]         = useState('')
  const [sedes, setSedes]           = useState([])
  const [confirmNoReal, setConfirmNoReal] = useState(null)
  const [motivoNoReal, setMotivoNoReal] = useState('')
  const [confirmCorreccion,setConfirmCorreccion] = useState(null)
  const [motivoCorreccion,setMotivoCorreccion] = useState('')
  const [turnos, setTurnos]         = useState([])
  const [filtroTurno, setFiltroTurno] = useState('')
  const [loading, setLoading]       = useState(true)
  const [error, setError]           = useState('')
  const [guardandoTarea, setGuardandoTarea] = useState(null)

  useEffect(() => {
    if (user?.rol === 'admin') api.get('/sedes').then(r => setSedes(r.data)).catch(e => setError(e.response?.data?.error || 'No fue posible consultar las sedes.'))
    api.get('/areas').then(r => setAreas(r.data)).catch(e => setError(e.response?.data?.error || 'No fue posible consultar las áreas del checklist.'))
  }, [])

  useEffect(() => { cargarTurnos() }, [sedeId])
  useEffect(() => { if (turnos.length) cargarChequeos() }, [turnos])

  const cargarTurnos = async (silencioso = false) => {
    if (!silencioso) setLoading(true)
    const p = new URLSearchParams({ fecha: today })
    if (sedeId) p.append('sede_id', sedeId)
    try {
      const r = await api.get(`/turnos-diarios?${p}`)
      setTurnos(r.data)
      setSelected(prev=>prev?r.data.find(t=>t.id===prev.id)||null:null)
      if (!silencioso) setError('')
      if (!r.data.length) { setChequeos({}); setObs({}) }
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudieron cargar los turnos. Comprueba la API y los permisos.')
      if (!silencioso) setTurnos([])
    } finally {
      if (!silencioso) setLoading(false)
    }
  }

  const cargarChequeos = async () => {
    // Los turnos pueden venir de dos fechas distintas (turno Noche que sigue
    // activo desde ayer) — pedimos chequeos/observaciones de cada fecha real.
    const fechas = [...new Set(turnos.map(t => fechaSQL(t.fecha)))]
    const idx = {}
    const oidx = {}
    try {
    for (const f of fechas) {
      const p = new URLSearchParams({ fecha: f })
      if (sedeId) p.append('sede_id', sedeId)
      const [ch, ob] = await Promise.all([api.get(`/chequeos?${p}`), api.get(`/observaciones?${p}`)])
      ch.data.forEach(c => {
        const aid = c.asig_diaria_id || c.asignacion_id
        const key = `${c.personal_id}_${aid}`
        if (!idx[key]) idx[key] = {}
        idx[key][c.item_id] = preferirChequeo(idx[key][c.item_id],c)
      })
      ob.data.forEach(o => { oidx[`${o.personal_id}_${o.asignacion_id || ''}`] = o.texto })
    }
    setChequeos(idx)
    setObs(oidx)
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudieron cargar los registros del checklist.')
    }
  }

  useLiveRefresh(['limpieza','evidencias'], async () => {
    await cargarTurnos(true)
  })

  // El toggle usa asig_diaria_id si existe, sino asignacion_id
  const getAsigId = (asig) => asig.id  // asignacion_diaria id

  const toggle = async (pid, asig, iid, completado, motivo = '') => {
    if (guardandoTarea) return
    const previo=chequeos[`${pid}_${asig.id}`]?.[iid]
    const requiereMotivo=selected?.turno_cerrado || !!(previo?.completado || previo?.no_realizado)
    if (requiereMotivo && !motivo) {
      if (!['admin','jefe_hosteria'].includes(user?.rol)) {
        setError('Únicamente el Administrador General o el Jefe de Hostería puede corregir actividades registradas o turnos cerrados.')
        return
      }
      setMotivoCorreccion('')
      setConfirmCorreccion({pid,asig,iid,completado})
      return
    }
    setError('')
    setGuardandoTarea(`${asig.id}_${iid}`)
    try {
      const r = await api.post('/chequeos/toggle', {
        personal_id: pid,
        asignacion_id: asig.id,
        item_id: iid,
        fecha: fechaSQL(selected.fecha),
        completado,
        no_realizado: false,
        motivo
      })
      // Reflejar el cambio inmediatamente; luego sincronizar con MySQL.
      const key = `${pid}_${asig.id}`
      setChequeos(prev => ({
        ...prev,
        [key]: {
          ...(prev[key] || {}),
          [iid]: { ...(prev[key]?.[iid] || {}), ...r.data, item_id: iid, personal_id: pid, asig_diaria_id: asig.id }
        }
      }))
      await cargarChequeos()
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo guardar la tarea. Intenta nuevamente.')
    } finally {
      setGuardandoTarea(null)
    }
  }

  const marcarNoRealizadoArea = async (area) => {
    await api.post('/chequeos/no-realizado-area', {
      personal_id: selected.personal_id,
      area_id: area.id,
      asignacion_id: asignSel.id,
      fecha: fechaSQL(selected.fecha), motivo: motivoNoReal.trim()
    })
    setConfirmNoReal(null)
    setMotivoNoReal('')
    await cargarChequeos()
  }

  const marcarNoRealizadoItem = async (item) => {
    try {
      await api.post('/chequeos/no-realizado-item', {
        personal_id:selected.personal_id,asignacion_id:asignSel.id,item_id:item.id,
        fecha:fechaSQL(selected.fecha),motivo:motivoNoReal.trim()
      })
      setConfirmNoReal(null)
      setMotivoNoReal('')
      await cargarChequeos()
    } catch(e) { setError(e.response?.data?.error || 'No se pudo guardar la corrección.');setConfirmNoReal(null) }
  }

  const marcarNoRealizadoAsignacion = async () => {
    await api.post('/chequeos/no-realizado-asignacion', {
      personal_id: selected.personal_id,
      asignacion_id: asignSel.id,
      fecha: fechaSQL(selected.fecha), motivo: motivoNoReal.trim()
    })
    setConfirmNoReal(null)
    setMotivoNoReal('')
    await cargarChequeos()
  }

  const deshacerItem = async (pid, asig, iid) => toggle(pid,asig,iid,false)

  const abrirTurno = (t) => {
    setSelected(t); setAsignSel(null)
    if (t.asignaciones.length === 1) {
      setAsignSel(t.asignaciones[0])
      setObsTxt(obs[`${t.personal_id}_${t.asignaciones[0].id}`] || '')
    }
  }
  const abrirAsign   = (t, a) => { setAsignSel(a); setObsTxt(obs[`${t.personal_id}_${a.id}`] || '') }
  const cerrar       = ()      => { setSelected(null); setAsignSel(null); cargarChequeos() }
  const volverTurno  = ()      => setAsignSel(null)

  const guardarObs = async () => {
    if (!obsTxt.trim() || !asignSel) return
    setSaving(true)
    await api.post('/observaciones', {
      personal_id: selected.personal_id,
      asignacion_id: asignSel.id,
      texto: obsTxt, fecha: fechaSQL(selected.fecha)
    })
    setFlash(true); setTimeout(() => setFlash(false), 2000)
    setSaving(false); await cargarChequeos()
  }

  const areasParaAsign = asig => areasAsignadas(areas,asig)
  const datosAsign = (pid,asig) => calcularAsignacion(areas,asig,id=>chequeos[`${pid}_${asig.id}`]?.[id])
  const datosTurno = t => sumar(t.asignaciones.map(a=>datosAsign(t.personal_id,a)))
  const turnoFuturo = !!selected?.turno_no_iniciado && !datosTurno(selected).completados && !datosTurno(selected).no_realizados
  const getPctAsign = (pid,asig) => {const d=datosAsign(pid,asig);return estadoCumplimiento(d,turnoFuturo)==='sin_iniciar'?null:porcentaje(d.completados,d.total)}
  const estadoAsign = (pid,asig) => estadoCumplimiento(datosAsign(pid,asig),turnoFuturo)
  const getAreaEstado = (pid,asig,area) => {
    const d=cuenta(area.items,id=>chequeos[`${pid}_${asig.id}`]?.[id]),e=estadoCumplimiento(d,turnoFuturo)
    const p=porcentaje(d.completados,d.total)
    return {label:e==='en_proceso'?formatoPct(p):e==='completado'?'100%':etiquetas[e],color:e==='completado'?'text-emerald-600 dark:text-emerald-400':e==='en_proceso'?'text-amber-600 dark:text-amber-400':e==='no_realizado'?'text-red-500 dark:text-red-400':'text-slate-400'}
  }
  const getPctTurno = t => {const d=datosTurno(t);return estadoCumplimiento(d,t.turno_no_iniciado)==='sin_iniciar'?null:porcentaje(d.completados,d.total)}
  const estadoTurno = t => estadoCumplimiento(datosTurno(t),t.turno_no_iniciado)
  const badge = e => e==='completado'?'badge-green':e==='en_proceso'?'badge-amber':e==='pendiente'||e==='no_realizado'?'badge-red':'badge-blue'
  const lbl = e => etiquetas[e]

  const filtrados = turnos.filter(t =>
    (!filtroTurno || t.turno === filtroTurno) &&
    (t.personal_nombre.toLowerCase().includes(search.toLowerCase()) ||
     t.asignaciones.some(a => a.zona?.toLowerCase().includes(search.toLowerCase())))
  )

  if (confirmCorreccion) return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-sm p-6 shadow-2xl">
        <h3 className="font-bold text-slate-800 dark:text-white mb-2">Corregir checklist cerrado</h3>
        <p className="text-sm text-slate-600 dark:text-slate-300 mb-3">El turno terminó. Esta corrección quedará registrada en auditoría.</p>
        <label className="block text-sm font-medium mb-1 text-slate-700 dark:text-slate-200">Motivo obligatorio</label>
        <textarea className="input w-full mb-4" value={motivoCorreccion} maxLength={500} rows={3} onChange={e=>setMotivoCorreccion(e.target.value)} placeholder="Explicá el motivo de la corrección"/>
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary btn-sm" onClick={()=>setConfirmCorreccion(null)}>Cancelar</button>
          <button type="button" className="btn-primary btn-sm" disabled={motivoCorreccion.trim().length<8} onClick={()=>{
            const c=confirmCorreccion
            setConfirmCorreccion(null)
            toggle(c.pid,c.asig,c.iid,c.completado,motivoCorreccion.trim())
          }}>Guardar corrección</button>
        </div>
      </div>
    </div>
  )

  // ── Modal confirmar no realizado ──
  if (confirmNoReal) return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-sm shadow-2xl">
        <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
        <h3 className="font-bold text-slate-800 dark:text-white mb-2">Marcar como "No realizado"</h3>
        <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
          {confirmNoReal.tipo === 'item'
            ? <><strong>{confirmNoReal.item.descripcion}</strong>: solo esta actividad cambiará de estado.</>
            : confirmNoReal.tipo === 'area'
              ? <><strong>{confirmNoReal.area.nombre}</strong>: todos los ítems quedarán como no realizados.</>
              : <><strong>{asignSel?.zona}</strong>: toda la asignación quedará como no realizada.</>}
        </p>
        <label className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1">Motivo obligatorio</label>
        <textarea rows={3} maxLength={500} value={motivoNoReal} onChange={e=>setMotivoNoReal(e.target.value)} className="input w-full mb-4" placeholder="Indicá el motivo de la corrección" />
        <div className="flex gap-2 justify-end">
          <button onClick={() => {setConfirmNoReal(null);setMotivoNoReal('')}} className="btn-secondary btn-sm">Cancelar</button>
          <button onClick={() => confirmNoReal.tipo === 'item' ? marcarNoRealizadoItem(confirmNoReal.item) : confirmNoReal.tipo === 'area' ? marcarNoRealizadoArea(confirmNoReal.area) : marcarNoRealizadoAsignacion()}
            disabled={motivoNoReal.trim().length < 8}
            className="btn-danger btn-sm">Confirmar</button>
        </div>
      </div>
    </div>
  )

  // ── Vista detalle asignación ──
  if (selected && asignSel) return (
    <div>
      <button onClick={volverTurno} className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-blue-600 mb-4 text-sm font-medium transition-colors">
        ← Volver a {selected.personal_nombre}
      </button>
      <div className="card p-5 mb-4">
        <div className="flex items-center gap-4 flex-wrap">
          <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-lg font-bold shadow shrink-0">
            {selected.personal_nombre.split(' ').map(p => p[0]).slice(0, 2).join('')}
          </div>
          <div className="flex-1 min-w-0">
            <div className="font-bold text-slate-800 dark:text-white">{selected.personal_nombre}</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TURNO_COLOR[selected.turno]}`}>{renderTurnoIcon(TURNO_ICON[selected.turno])} {selected.turno}</span>
              <span className="text-blue-600 dark:text-blue-400 font-semibold text-sm"><HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {asignSel.zona}</span>
            </div>
            <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-2 mt-2">
              <div className={`h-2 rounded-full transition-all ${getPctAsign(selected.personal_id, asignSel) === 100 ? 'bg-emerald-500' : getPctAsign(selected.personal_id, asignSel) > 0 ? 'bg-amber-400' : 'bg-slate-300'}`}
                style={{ width: `${getPctAsign(selected.personal_id, asignSel)??0}%` }} />
            </div>
            <div className="text-xs text-slate-400 mt-1">{formatoPct(getPctAsign(selected.personal_id, asignSel))} completado</div>
          </div>
          <div className="flex flex-col items-end gap-2">
            <span className={badge(estadoAsign(selected.personal_id, asignSel))}>{lbl(estadoAsign(selected.personal_id, asignSel))}</span>
            <button onClick={() => {setMotivoNoReal('');setConfirmNoReal({ tipo: 'asignacion' })}}
              className="text-xs text-red-500 border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-2.5 py-1 rounded-lg hover:bg-red-100 transition-colors">
              ✕ No realizó ninguna tarea
            </button>
          </div>
        </div>
      </div>

      {error && <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">{error}</div>}

      {areasParaAsign(asignSel).map(area => {
        const estado = getAreaEstado(selected.personal_id, asignSel, area)
        return (
          <div key={area.id} className="card mb-4 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-100 dark:border-slate-700">
              <h3 className="font-semibold text-slate-700 dark:text-slate-200 text-sm uppercase tracking-wide">{area.nombre}</h3>
              <div className="flex items-center gap-3">
                <span className={`text-xs font-bold ${estado.color}`}>{estado.label}</span>
                {['admin','jefe_hosteria'].includes(user?.rol) && <button onClick={() => {setMotivoNoReal('');setConfirmNoReal({ tipo: 'area', area })}}
                  className="text-xs text-red-400 hover:text-red-600 border border-red-200 dark:border-red-800/50 bg-red-50 dark:bg-red-900/20 px-2 py-0.5 rounded-lg transition-colors">
                  No realizado
                </button>}
              </div>
            </div>
            <div className="px-3 pt-3"><EvidenciaArea asignacionId={asignSel.id} areaId={area.id} soloLectura compacta /></div>
            <div className="p-3 space-y-2">
              {area.items.map(item => {
                const c      = chequeos[`${selected.personal_id}_${asignSel.id}`]?.[item.id]
                const done   = c?.completado || false
                const noReal = c?.no_realizado || false
                const hora   = done && c?.hora_completado
                  ? new Date(c.hora_completado).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' }) : ''

                if (noReal) return (
                  <div key={item.id} className="flex items-center gap-3 p-3.5 rounded-lg bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800/40">
                    <div className="w-5 h-5 rounded flex items-center justify-center shrink-0 bg-red-100 dark:bg-red-900/40 border border-red-300">
                      <svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-red-500"><line x1="2" y1="2" x2="10" y2="10"/><line x1="10" y1="2" x2="2" y2="10"/></svg>
                    </div>
                    <span className="flex-1 text-sm line-through text-red-400">{item.descripcion}</span>
                    <span className="text-xs text-red-400 font-medium bg-red-100 dark:bg-red-900/40 px-2 py-0.5 rounded-full">No realizado</span>
                    {['admin','jefe_hosteria'].includes(user?.rol) && <button onClick={() => deshacerItem(selected.personal_id, asignSel, item.id)} className="text-slate-400 hover:text-slate-600 transition-colors ml-1" title="Deshacer">↩</button>}
                  </div>
                )
                return (
                  <div key={item.id} className="flex gap-2 items-center">
                  <button
                    type="button"
                    onClick={() => toggle(selected.personal_id, asignSel, item.id, !done)}
                    disabled={!!guardandoTarea}
                    className={`flex-1 flex items-center gap-3 p-3.5 rounded-lg select-none transition-all text-left touch-manipulation ${
                      done ? 'bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50'
                           : 'bg-slate-50 dark:bg-slate-700/50 border border-slate-100 dark:border-slate-700 active:bg-slate-200 dark:active:bg-slate-600'
                    }`}>
                    <div className={`w-5 h-5 rounded flex items-center justify-center shrink-0 transition-all duration-300 ${done ? 'scale-110' : 'scale-100'}`}>
                      {done
                        ? <CheckCircle2 size={20} className="text-emerald-500" strokeWidth={2}/>
                        : <Circle size={20} className="text-slate-300 dark:text-slate-500" strokeWidth={2}/>
                      }
                    </div>
                    <span className={`flex-1 text-sm ${done ? 'line-through text-slate-400' : 'text-slate-700 dark:text-slate-200'}`}>{item.descripcion}</span>
                    {hora && <span className="text-xs text-slate-400 shrink-0">{hora}</span>}
                  </button>
                  {['admin','jefe_hosteria'].includes(user?.rol) && <button type="button" title="Marcar solo esta actividad como no realizada" aria-label={`No realizado: ${item.descripcion}`} onClick={()=>{setMotivoNoReal('');setConfirmNoReal({tipo:'item',item})}} className="shrink-0 rounded-lg border border-red-200 dark:border-red-700 px-2.5 py-2 text-xs text-red-600 dark:text-red-300"><XCircle size={17}/></button>}
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

      <div className="card p-5">
        <h3 className="font-semibold text-slate-700 dark:text-slate-200 text-sm mb-3"><HslFileText className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Observaciones — {asignSel.zona}</h3>
        <textarea className="input resize-none" rows={3} value={obsTxt} onChange={e => setObsTxt(e.target.value)} placeholder="Anotar problemas o incidencias..." />
        <div className="flex items-center gap-3 mt-3">
          <button onClick={guardarObs} disabled={saving} className="btn-secondary btn-sm">{saving ? 'Guardando...' : 'Guardar nota'}</button>
          {flash && <span className="text-emerald-600 dark:text-emerald-400 text-xs font-medium">✓ Guardado</span>}
        </div>
      </div>
    </div>
  )

  // ── Vista asignaciones del turno seleccionado ──
  if (selected) {
    return (
      <div>
        <button onClick={cerrar} className="flex items-center gap-2 text-slate-500 dark:text-slate-400 hover:text-blue-600 mb-5 text-sm font-medium transition-colors">
          ← Volver a la lista
        </button>
        <div className="card p-5 mb-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-xl font-bold shadow shrink-0">
              {selected.personal_nombre.split(' ').map(p => p[0]).slice(0, 2).join('')}
            </div>
            <div>
              <div className="text-xl font-bold text-slate-800 dark:text-white">{selected.personal_nombre}</div>
              <div className="flex items-center gap-2 mt-1">
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TURNO_COLOR[selected.turno]}`}>{renderTurnoIcon(TURNO_ICON[selected.turno])} Turno {selected.turno}</span>
                <span className="text-sm text-slate-500 dark:text-slate-400">{selected.asignaciones.length} área{selected.asignaciones.length !== 1 ? 's' : ''} hoy</span>
              </div>
              <div className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                Promedio: <span className={`font-bold ${getPctTurno(selected) === 100 ? 'text-emerald-600' : getPctTurno(selected) > 0 ? 'text-amber-600' : 'text-slate-400'}`}>
                  {formatoPct(getPctTurno(selected))}
                </span>
              </div>
            </div>
          </div>
        </div>

        {!selected.asignaciones.length && (
          <div className="card p-8 text-center text-slate-400 text-sm">
            Sin áreas asignadas para hoy. Ve a <strong>Turnos del día</strong> para asignarlas.
          </div>
        )}
        <div className="space-y-3">
          {selected.asignaciones.map(a => {
            const pct = getPctAsign(selected.personal_id, a), est=estadoAsign(selected.personal_id,a)
            return (
              <div key={a.id} onClick={() => abrirAsign(selected, a)}
                className="card p-4 flex items-center gap-4 cursor-pointer hover:shadow-md hover:border-blue-300 dark:hover:border-blue-700 transition-all group">
                <div className="w-10 h-10 rounded-lg bg-blue-50 dark:bg-blue-900/30 flex items-center justify-center text-xl shrink-0"><HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-slate-800 dark:text-white text-sm">{a.zona}</div>
                  <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-2">
                    <div className={`h-1.5 rounded-full transition-all ${pct === 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-400' : 'bg-slate-200 dark:bg-slate-600'}`} style={{ width: `${pct??0}%` }} />
                  </div>
                  <div className="text-xs text-slate-400 mt-1">{formatoPct(pct)} completado</div>
                </div>
                <span className={badge(est)}>{lbl(est)}</span>
                <ChevronRight size={16} className="text-slate-300 group-hover:text-blue-500 shrink-0 transition-colors" strokeWidth={2}/>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  // ── Lista principal de turnos del día ──
  return (
    <div>
      <PageHeader icon={HeaderIcon} title="Checklists" eyebrow="Control de limpieza" className="mb-6"><div className="flex gap-2 flex-wrap"><ModuleReportButton type="limpieza" initial={{fecha:today,sedeId}}/>
          {user?.rol === 'admin' && sedes.length > 0 && (
            <select className="input max-w-xs" value={sedeId} onChange={e => setSedeId(e.target.value)}>
              <option value="">Todas las sedes</option>
              {sedes.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          )}
        </div></PageHeader>

      <div className="flex gap-3 mb-5 flex-wrap">
        <input className="input flex-1 min-w-48" placeholder="Buscar trabajador o área..." value={search} onChange={e => setSearch(e.target.value)} />
        <div className="flex gap-1">
          {['', 'Mañana', 'Tarde', 'Noche'].map(t => (
            <button key={t} onClick={() => setFiltroTurno(t)}
              className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all ${filtroTurno === t ? 'bg-blue-600 text-white border-blue-600' : 'btn-secondary'}`}>
              {t ? <>{renderTurnoIcon(TURNO_ICON[t])} {t}</> : 'Todos'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-16"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" /></div>
      ) : !filtrados.length ? (
        <div className="card p-12 text-center text-slate-400 text-sm">
          No hay turnos asignados para hoy.<br/>
          <span className="text-xs mt-1 block">Ve a <strong className="text-slate-600 dark:text-slate-300">Turnos del día</strong> para asignar el personal.</span>
        </div>
      ) : (
        <div className="space-y-3">
          {filtrados.map(t => {
            const pct = getPctTurno(t), est=estadoTurno(t)
            return (
              <div key={t.id} onClick={() => abrirTurno(t)}
                className="card p-4 flex items-center gap-4 cursor-pointer hover:shadow-md hover:border-blue-300 dark:hover:border-blue-700 transition-all group">
                <div className="w-11 h-11 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0 shadow-sm">
                  {t.personal_nombre.split(' ').map(x => x[0]).slice(0, 2).join('')}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-slate-800 dark:text-white">{t.personal_nombre}</span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TURNO_COLOR[t.turno]}`}>{renderTurnoIcon(TURNO_ICON[t.turno])} {t.turno}</span>
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1.5">
                    {t.asignaciones.map((a, i) => (
                      <span key={i} className="text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 px-2 py-0.5 rounded-full"><HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {a.zona}</span>
                    ))}
                    {!t.asignaciones.length && <span className="text-xs text-slate-400 italic">Sin áreas asignadas</span>}
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-2">
                    <div className={`h-1.5 rounded-full ${pct === 100 ? 'bg-emerald-500' : pct > 0 ? 'bg-amber-400' : 'bg-slate-200 dark:bg-slate-600'}`} style={{ width: `${pct??0}%` }} />
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className={badge(est)}>{lbl(est)}</span>
                  <div className="text-xs text-slate-400 mt-1">{formatoPct(pct)}</div>
                </div>
                <ChevronRight size={16} className="text-slate-300 group-hover:text-blue-500 shrink-0 transition-colors" strokeWidth={2}/>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
