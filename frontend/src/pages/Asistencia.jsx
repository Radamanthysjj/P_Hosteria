import ModuleReportButton from '../components/ModuleReportButton'
import { CalendarDays as HslCalendarDays, Sun as HslSun, Sunset as HslSunset, MoonStar as HslMoonStar, Clock as HslClock } from 'lucide-react'
import { UserCheck as HeaderIcon } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import useLiveRefresh from '../lib/useLiveRefresh'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { CheckCircle2, Clock, XCircle, ClipboardList, BarChart3, RefreshCw, ChevronDown, ChevronUp } from 'lucide-react'
import { hoyLocal, mesLocal } from '../lib/fecha'
import MiniCalendar from '../components/MiniCalendar'

const TURNOS   = ['Mañana', 'Tarde', 'Noche']
const TURNO_ICON  = { 'Mañana':HslSun, 'Tarde':HslSunset, 'Noche':HslMoonStar, 'Manana':HslSun }
  const renderTurnoIcon = (Icon=HslClock) => <Icon className="hsl-inline-icon" aria-hidden="true" focusable="false"/>
const TURNO_COLOR = {
  'Mañana':'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  'Manana':'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
  'Tarde' :'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
  'Noche' :'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
}

const ESTADOS = {
  presente: { label:'Presente',  cls:'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400', Icon: CheckCircle2, iconCls:'text-emerald-500' },
  tardanza: { label:'Tardanza',  cls:'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',         Icon: Clock,        iconCls:'text-amber-500'   },
  ausente:  { label:'Ausente',   cls:'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',                 Icon: XCircle,      iconCls:'text-red-500'     },
}

// ── Modal para marcar asistencia ──────────────────────────────
function ModalAsistencia({ empleado, onClose, onDone }) {
  const [estado, setEstado] = useState(empleado.estado || 'presente')
  const [nota, setNota]     = useState(empleado.nota || '')
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  const guardar = async () => {
    setSaving(true); setError('')
    try {
      await api.post('/asistencia', {
        personal_id:  empleado.personal_id,
        turno_id:     empleado.turno_id,
        fecha:        empleado.fecha,
        turno:        empleado.turno,
        estado,
        nota: nota.trim() || null,
      })
      onDone()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-sm shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">Registrar asistencia</h3>
            <p className="text-xs text-slate-400 mt-0.5">{empleado.personal_nombre} · {renderTurnoIcon(TURNO_ICON[empleado.turno])} {empleado.turno}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>

        <div className="space-y-3 mb-5">
          {Object.entries(ESTADOS).map(([key, val]) => (
            <button key={key} onClick={() => setEstado(key)}
              className={`w-full flex items-center gap-3 p-3.5 rounded-xl border-2 transition-all ${
                estado === key
                  ? key === 'presente' ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/20'
                  : key === 'tardanza' ? 'border-amber-500 bg-amber-50 dark:bg-amber-900/20'
                  : 'border-red-500 bg-red-50 dark:bg-red-900/20'
                  : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
              }`}>
              <val.Icon size={20} className={estado === key ? val.iconCls : 'text-slate-300'} strokeWidth={2}/>
              <span className={`font-semibold text-sm ${estado === key ? '' : 'text-slate-500 dark:text-slate-400'}`}>{val.label}</span>
              {estado === key && <span className="ml-auto text-xs font-bold text-slate-400">✓</span>}
            </button>
          ))}
        </div>

        <div className="mb-5">
          <label className="label">Nota <span className="text-slate-400 font-normal">(opcional)</span></label>
          <input className="input" value={nota} onChange={e => setNota(e.target.value)}
            placeholder={estado === 'tardanza' ? 'Describir motivo de tardanza' : estado === 'ausente' ? 'Describir motivo de ausencia' : 'Observación adicional...'}/>
        </div>

        {error && <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl border border-red-200 dark:border-red-800 mb-4">{error}</div>}

        <div className="flex gap-2">
          <button onClick={onClose} className="btn-secondary btn-sm flex-1">Cancelar</button>
          <button onClick={guardar} disabled={saving} className="btn-primary btn-sm flex-1">
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Vista historial mensual ───────────────────────────────────
function HistorialMensual({ sedeId }) {
  const hoy = new Date()
  const [mes, setMes]       = useState(mesLocal(hoy))
  const [resumen, setResumen] = useState([])
  const [detalle, setDetalle] = useState([])
  const [expandido, setExpandido] = useState(null)
  const [loading, setLoading] = useState(true)



  useEffect(() => { cargar() }, [mes, sedeId])

  const cargar = async () => {
    setLoading(true)
    try {
      const p = new URLSearchParams({ mes })
      if (sedeId) p.append('sede_id', sedeId)
      const [r, d] = await Promise.all([
        api.get(`/asistencia/resumen-mensual?${p}`),
        api.get(`/asistencia/historial?${p}`)
      ])
      setResumen(r.data)
      setDetalle(d.data)
    } finally { setLoading(false) }
  }

  const getPct = (r) => r.total_registrados ? Math.round(r.presentes / r.total_registrados * 100) : 0
  const fmtFecha = (iso) => {
    const d = new Date(iso + 'T12:00:00')
    const dias = ['Dom','Lun','Mar','Mié','Jue','Vie','Sáb']
    return `${dias[d.getDay()]} ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}`
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-semibold text-slate-700 dark:text-slate-200"><HslCalendarDays className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Historial mensual</h2>
        <div className="flex gap-2">
          <MiniCalendar mode="month" value={mes} onSelect={setMes}/>
          <button onClick={cargar} className="btn-secondary btn-sm">
            <RefreshCw size={14}/>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex justify-center py-8"><div className="w-6 h-6 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/></div>
      ) : !resumen.length ? (
        <div className="card p-8 text-center text-slate-400 text-sm">Sin datos para este mes</div>
      ) : (
        <div className="space-y-3">
          {resumen.map(r => {
            const pct = getPct(r)
            const detallePersona = detalle.filter(d => d.personal_id === r.personal_id)
            const abierto = expandido === r.personal_id
            return (
              <div key={r.personal_id} className="card overflow-hidden">
                <button
                  onClick={() => setExpandido(abierto ? null : r.personal_id)}
                  className="w-full flex items-center gap-4 p-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors text-left">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                    {r.nombre.split(' ').map(x=>x[0]).slice(0,2).join('')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-white text-sm">{r.nombre}</div>
                    <div className="flex gap-3 mt-1">
                      <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">✓ {r.presentes} presentes</span>
                      <span className="text-xs text-amber-600 dark:text-amber-400 font-medium">⏱ {r.tardanzas} tardanzas</span>
                      <span className="text-xs text-red-600 dark:text-red-400 font-medium">✕ {r.ausentes} ausentes</span>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-2">
                      <div className={`h-1.5 rounded-full transition-all ${pct>=80?'bg-emerald-500':pct>=50?'bg-amber-400':'bg-red-400'}`}
                        style={{width:`${pct}%`}}/>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={`text-lg font-bold ${pct>=80?'text-emerald-600 dark:text-emerald-400':pct>=50?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400'}`}>{pct}%</div>
                    <div className="text-xs text-slate-400">{r.total_registrados}/{r.total_turnos} turnos</div>
                  </div>
                  {abierto ? <ChevronUp size={16} className="text-slate-400 shrink-0"/> : <ChevronDown size={16} className="text-slate-400 shrink-0"/>}
                </button>

                {abierto && (
                  <div className="border-t border-slate-100 dark:border-slate-700 px-4 py-3">
                    {!detallePersona.length ? (
                      <p className="text-xs text-slate-400 text-center py-2">Sin registros detallados</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detallePersona.map(d => {
                          const est = ESTADOS[d.estado]
                          return (
                            <div key={d.id} className="flex items-center gap-3 text-sm py-1">
                              <est.Icon size={14} className={est.iconCls} strokeWidth={2}/>
                              <span className="text-slate-500 dark:text-slate-400 text-xs w-24 shrink-0">{fmtFecha(d.fecha)}</span>
                              <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${est.cls}`}>{est.label}</span>
                              <span className="text-xs text-slate-400">{renderTurnoIcon(TURNO_ICON[d.turno])} {d.turno}</span>
                              {d.nota && <span className="text-xs text-slate-400 italic truncate">"{d.nota}"</span>}
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────
export default function Asistencia() {
  const { user } = useAuth()
  const today = hoyLocal()

  const [tab, setTab]         = useState('hoy')
  const [fecha, setFecha]     = useState(today)
  const [sedes, setSedes]     = useState([])
  const [sedeId, setSedeId]   = useState('')
  const [filtroTurno, setFiltroTurno] = useState('')
  const [empleados, setEmpleados] = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal]     = useState(null)

  useEffect(() => {
    if (user?.rol === 'admin') api.get('/sedes').then(r => setSedes(r.data))
  }, [])

  useEffect(() => { if (tab === 'hoy') cargar() }, [fecha, sedeId, filtroTurno, tab])

  const cargar = async (silencioso = false) => {
    if (!silencioso) setLoading(true)
    try {
      const p = new URLSearchParams({ fecha })
      if (sedeId)      p.append('sede_id', sedeId)
      if (filtroTurno) p.append('turno', filtroTurno)
      const r = await api.get(`/asistencia?${p}`)
      setEmpleados(r.data)
    } finally { if (!silencioso) setLoading(false) }
  }

  useLiveRefresh(['asistencia','limpieza','ausentismo'], () => { if (tab==='hoy' && !modal) return cargar(true) })

  // Estadísticas del día
  const stats = {
    total:    empleados.length,
    presente: empleados.filter(e => e.estado === 'presente').length,
    tardanza: empleados.filter(e => e.estado === 'tardanza').length,
    ausente:  empleados.filter(e => e.estado === 'ausente').length,
    sinMarcar: empleados.filter(e => !e.estado).length,
  }

  const fechaLabel = () => {
    const d = new Date(fecha + 'T12:00:00')
    const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
    return `${dias[d.getDay()]} ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`
  }

  return (
    <div>
      {modal && (
        <ModalAsistencia
          empleado={modal}
          onClose={() => setModal(null)}
          onDone={() => { setModal(null); cargar() }}
        />
      )}

      <div className="mb-4 p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-sm text-blue-900 dark:text-blue-200">
        Los roles de turnos importados sirven como planificación. Las asistencias no se marcan al importar.
        <Link className="ml-2 font-semibold underline" to="/roles-turnos">Consultar programación Excel</Link>
      </div>
      {/* Header */}
      <PageHeader icon={HeaderIcon} title="Asistencia" eyebrow="Gestión del personal" className="mb-6" meta={<> <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5 capitalize">{fechaLabel()}</p> </>}><div className="flex gap-2 flex-wrap"><ModuleReportButton type="asistencia" initial={{desde:fecha,hasta:fecha}}/>
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button onClick={() => setTab('hoy')}
              className={`px-4 py-2 text-sm font-medium flex items-center gap-2 transition-all ${tab==='hoy'?'bg-blue-600 text-white':'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <ClipboardList size={15}/> Registrar
            </button>
            <button onClick={() => setTab('historial')}
              className={`px-4 py-2 text-sm font-medium flex items-center gap-2 transition-all ${tab==='historial'?'bg-blue-600 text-white':'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <BarChart3 size={15}/> Historial
            </button>
          </div>
        </div></PageHeader>

      {tab === 'historial' && <HistorialMensual sedeId={sedeId}/>}

      {tab === 'hoy' && (
        <>
          {/* Filtros */}
          <div className="flex gap-3 mb-5 flex-wrap">
            <input type="date" className="input" value={fecha} onChange={e => setFecha(e.target.value)}/>
            <button onClick={() => setFecha(today)} className={`btn-secondary btn-sm ${fecha===today?'ring-2 ring-blue-500':''}`}>Hoy</button>
            <div className="flex gap-1">
              {['','Mañana','Tarde','Noche'].map(t => (
                <button key={t} onClick={() => setFiltroTurno(t)}
                  className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all ${filtroTurno===t?'bg-blue-600 text-white border-blue-600':'btn-secondary'}`}>
                  {t ? <>{renderTurnoIcon(TURNO_ICON[t])} {t}</> : 'Todos'}
                </button>
              ))}
            </div>
            {user?.rol === 'admin' && sedes.length > 0 && (
              <select className="input max-w-xs" value={sedeId} onChange={e => setSedeId(e.target.value)}>
                <option value="">Todas las sedes</option>
                {sedes.map(s => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </select>
            )}
          </div>

          {/* Cards resumen */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
            {[
              { label:'Sin marcar',  value: stats.sinMarcar,  bg:'bg-slate-50 dark:bg-slate-700/50',           border:'border-slate-200 dark:border-slate-600',          txt:'text-slate-700 dark:text-slate-200',            Icon: ClipboardList, iconCls:'text-slate-400' },
              { label:'Presentes',   value: stats.presente,   bg:'bg-emerald-50 dark:bg-emerald-900/20',        border:'border-emerald-200 dark:border-emerald-800/50',    txt:'text-emerald-700 dark:text-emerald-400',        Icon: CheckCircle2,  iconCls:'text-emerald-500' },
              { label:'Tardanzas',   value: stats.tardanza,   bg:'bg-amber-50 dark:bg-amber-900/20',            border:'border-amber-200 dark:border-amber-800/50',        txt:'text-amber-700 dark:text-amber-400',            Icon: Clock,         iconCls:'text-amber-500' },
              { label:'Ausentes',    value: stats.ausente,    bg:'bg-red-50 dark:bg-red-900/20',                border:'border-red-200 dark:border-red-800/50',            txt:'text-red-700 dark:text-red-400',                Icon: XCircle,       iconCls:'text-red-500' },
            ].map(s => (
              <StatCard key={s.label} label={s.label} value={s.value} icon={s.Icon} tone={s.txt} className={s.border}/>
            ))}
          </div>

          {/* Lista por turno */}
          {loading ? (
            <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/></div>
          ) : !empleados.length ? (
            <div className="card p-12 text-center text-slate-400 text-sm">
              No hay empleados con turno asignado para esta fecha.<br/>
              <span className="text-xs mt-1 block">Ve a <strong className="text-slate-600 dark:text-slate-300">Turnos del día</strong> para asignar turnos primero.</span>
            </div>
          ) : (
            TURNOS.map(turnoNombre => {
              const grupo = empleados.filter(e => e.turno === turnoNombre)
              if (!grupo.length) return null
              return (
                <div key={turnoNombre} className="mb-6">
                  <div className="flex items-center gap-2 mb-3">
                    <span className="text-lg">{renderTurnoIcon(TURNO_ICON[turnoNombre])}</span>
                    <h2 className="font-semibold text-slate-700 dark:text-slate-200">Turno {turnoNombre}</h2>
                    <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-400 px-2 py-0.5 rounded-full">
                      {grupo.length} persona{grupo.length!==1?'s':''}
                    </span>
                    {/* Progreso del turno */}
                    <span className="text-xs text-slate-400 ml-auto">
                      {grupo.filter(e=>e.estado).length}/{grupo.length} marcados
                    </span>
                  </div>
                  <div className="card overflow-hidden">
                    <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
                      {grupo.map(e => {
                        const est = e.estado ? ESTADOS[e.estado] : null
                        return (
                          <div key={e.personal_id}
                            className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                              {e.personal_nombre.split(' ').map(x=>x[0]).slice(0,2).join('')}
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="font-medium text-sm text-slate-800 dark:text-white">{e.personal_nombre}</div>
                              {e.nota && <div className="text-xs text-slate-400 italic mt-0.5">"{e.nota}"</div>}
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {est ? (
                                <span className={`text-xs px-2.5 py-1 rounded-full font-semibold flex items-center gap-1.5 ${est.cls}`}>
                                  <est.Icon size={12} strokeWidth={2}/> {est.label}
                                </span>
                              ) : (
                                <span className="text-xs px-2.5 py-1 rounded-full font-medium bg-slate-100 dark:bg-slate-700 text-slate-400">
                                  Sin marcar
                                </span>
                              )}
                              <button
                                onClick={() => setModal({ ...e, fecha })}
                                className="btn-secondary btn-sm hover:scale-105 transition-transform">
                                {est ? 'Editar' : 'Marcar'}
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </>
      )}
    </div>
  )
}
