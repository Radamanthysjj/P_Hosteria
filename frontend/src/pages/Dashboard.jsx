import {formatoPct,etiquetas} from '../lib/cumplimientoCore.mjs'
import useStableQuery from '../lib/useStableQuery'
import {StableResults,ResultsPlaceholder} from '../components/StableResults'
import { CalendarDays as HslCalendarDays, ClipboardList as HslClipboardList, Clock as HslClock, TrendingUp as HslTrendingUp, TrendingDown as HslTrendingDown, MapPin as HslMapPin, BarChart3 as HslBarChart3, Sun as HslSun, Sunset as HslSunset, MoonStar as HslMoonStar, CheckCircle as HslCheckCircle, AlertTriangle as HslAlertTriangle, XCircle as HslXCircle } from 'lucide-react'
import HistoricoResumen from '../components/HistoricoResumen'
import {Link} from 'react-router-dom'
import { LayoutDashboard as HeaderIcon } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import { useState, useEffect, useRef } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { CheckCircle2, Clock, AlertTriangle, Users, TrendingUp, TrendingDown, Calendar, BarChart3 } from 'lucide-react'
import { hoyLocal, mesLocal } from '../lib/fecha'
import MiniCalendar from '../components/MiniCalendar'
import useLiveRefresh from '../lib/useLiveRefresh'
import { Radio } from 'lucide-react'

// ── Gráfica de dona ───────────────────────────────────────────
function DonaChart({reporte}) {
  const total=reporte.total_personal
  const data=[
    {label:'Completado',value:reporte.completados,color:'#10b981'},
    {label:'En proceso',value:reporte.en_proceso,color:'#f59e0b'},
    {label:'Pendiente',value:reporte.pendientes,color:'#ef4444'},
    {label:'No realizado',value:reporte.no_realizados,color:'#94a3b8'},
    {label:'No iniciado',value:reporte.sin_iniciar,color:'#3b82f6'},
    {label:'Sin actividades',value:reporte.sin_asignaciones,color:'#64748b'},
  ].filter(d=>d.value>0)
  if(!total)return <div className="flex items-center justify-center h-40 text-slate-400 text-sm">Sin programación</div>
  let inicio=0
  const slices=data.map(d=>{const length=d.value/total*100,offset=-inicio;inicio+=length;return {...d,length,offset}})
  return <div className="flex flex-col items-center gap-4">
    <svg width="160" height="160" viewBox="0 0 160 160" role="img" aria-label={data.map(d=>d.label+': '+d.value).join(', ')}>
      <circle cx="80" cy="80" r="49" stroke="currentColor" strokeOpacity=".12" strokeWidth="22" fill="none"/>
      {slices.map(s=><circle key={s.label} cx="80" cy="80" r="49" pathLength="100" fill="none" stroke={s.color} strokeWidth="22" strokeDasharray={`${s.length} ${100-s.length}`} strokeDashoffset={s.offset} transform="rotate(-90 80 80)"/>)}
      <text x="80" y="76" textAnchor="middle" fontSize="20" fontWeight="bold" fill="currentColor">{total}</text>
      <text x="80" y="94" textAnchor="middle" fontSize="9" fill="currentColor">turnos de personal</text>
    </svg>
    <div className="flex flex-wrap justify-center gap-3">{slices.map(s=><div key={s.label} className="flex items-center gap-1.5"><div className="w-3 h-3 rounded-full shrink-0" style={{background:s.color}}/><span className="text-xs text-slate-600 dark:text-slate-300">{s.label} ({s.value})</span></div>)}</div>
  </div>
}

// ── Gráfica de barras ─────────────────────────────────────────
function BarChart({ data }) {
  if (!data.length) return <div className="flex items-center justify-center h-40 text-slate-400 text-sm">Sin datos</div>
  const barColor = pct => pct === 100 ? '#10b981' : pct > 0 ? '#f59e0b' : '#ef4444'
  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-max">
        {data.map((d, i) => (
          <div key={i} className="flex items-center gap-3 mb-2">
            <div className="text-xs text-slate-600 dark:text-slate-300 w-28 truncate text-right shrink-0" title={d.nombre}>
              {d.nombre.split(' ').slice(0,2).join(' ')}
            </div>
            <div className="flex-1 bg-slate-100 dark:bg-slate-700 rounded-full h-5 min-w-32 relative overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500"
                style={{ width: `${d.pct}%`, background: barColor(d.pct) }}/>
              <span className="absolute inset-0 flex items-center justify-center text-xs font-bold text-white mix-blend-overlay">
                {d.pct}%
              </span>
            </div>
            <span className="text-xs font-bold w-10 shrink-0" style={{color: barColor(d.pct)}}>{d.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Histórico mensual ─────────────────────────────────────────
function ModalDetalleFecha({ fecha, sedeId, onClose }) {
  const [reporte, setReporte] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const cargar = async () => {
      setLoading(true)
      try {
        const p = new URLSearchParams({ fecha, exacta:1 })
        if (sedeId) p.append('sede_id', sedeId)
        const r = await api.get(`/dashboard/resumen?${p}`)
        setReporte(r.data)
      } finally { setLoading(false) }
    }
    cargar()
  }, [fecha,sedeId])

  const fmtFecha = (iso) => {
    const d = new Date(iso + 'T12:00:00')
    const dias = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
    return `${dias[d.getDay()]} ${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/${d.getFullYear()}`
  }

  const TURNO_ICON = { 'Mañana':HslSun,'Tarde':HslSunset,'Noche':HslMoonStar,'Manana':HslSun }
  const renderTurnoIcon = (Icon=HslClock) => <Icon className="hsl-inline-icon" aria-hidden="true" focusable="false"/>
  const TURNO_COLOR = {
    'Mañana':'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    'Manana':'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',
    'Tarde':'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400',
    'Noche':'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400',
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-2xl shadow-2xl max-h-[90vh] flex flex-col">
        {/* Header modal */}
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 shrink-0">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white text-lg capitalize">{fmtFecha(fecha)}</h3>
            <p className="text-xs text-slate-400 mt-0.5">Detalle de actividad del día</p>
          </div>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-600 transition-colors text-lg">✕</button>
        </div>

        <div className="overflow-y-auto flex-1 p-5">
          {loading ? (
            <div className="flex justify-center py-12">
              <div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
            </div>
          ) : !reporte || !reporte.total_personal ? (
            <div className="text-center py-12 text-slate-400 text-sm">Sin datos para este día</div>
          ) : (
            <>
              {/* Stats del día */}
              <div className="grid grid-cols-4 gap-3 mb-5">
                {[
                  { label:'Personal', value: reporte.total_personal, color:'text-slate-800 dark:text-white' },
                  { label:'Cumplimiento', value:formatoPct(reporte.promedio_porcentaje), color: reporte.promedio_porcentaje>=80?'text-emerald-600 dark:text-emerald-400':reporte.promedio_porcentaje>=40?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400' },
                  { label:'Completados', value: reporte.completados, color:'text-emerald-600 dark:text-emerald-400' },
                  { label:'Pendientes', value: reporte.pendientes, color:'text-red-600 dark:text-red-400' },
                ].map(s => (
                  <div key={s.label} className="card p-3 text-center">
                    <div className={`text-xl font-bold ${s.color}`}>{s.value}</div>
                    <div className="text-xs text-slate-400 mt-0.5">{s.label}</div>
                  </div>
                ))}
              </div>

              {/* Lista de personal */}
              <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-3">Detalle por trabajador</h4>
              <div className="space-y-3">
                {reporte.personal.map(r => (
                  <div key={r.turno_id} className="card p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                        {r.personal.nombre.split(' ').map(p=>p[0]).slice(0,2).join('')}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-white text-sm">{r.personal.nombre}</div>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${TURNO_COLOR[r.personal.turno]||'bg-slate-100 text-slate-500'}`}>
                          {renderTurnoIcon(TURNO_ICON[r.personal.turno])} {r.personal.turno}
                        </span>
                      </div>
                      <div className="text-right shrink-0">
                        <div className={`text-lg font-bold ${r.porcentaje_general===100?'text-emerald-600 dark:text-emerald-400':r.porcentaje_general>0?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400'}`}>
                          {formatoPct(r.porcentaje_general)}
                        </div>
                      </div>
                    </div>
                    <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mb-2">
                      <div className={`h-1.5 rounded-full transition-all ${r.porcentaje_general===100?'bg-emerald-500':r.porcentaje_general>0?'bg-amber-400':'bg-red-300'}`}
                        style={{width:`${r.porcentaje_general??0}%`}}/>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {r.asignaciones.map(a => (
                        <span key={a.asignacion_id} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          a.porcentaje===100 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                          : a.es_pendiente   ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
                          : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
                        }`}>
                          {a.porcentaje===100?<HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:a.es_pendiente?<HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:<HslClock className="hsl-inline-icon" aria-hidden="true" focusable="false"/>} {a.zona} — {a.porcentaje==null?etiquetas[a.estado]:formatoPct(a.porcentaje)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function HistoricoMensual({ sedeId }) {
  const hoy = new Date()
  const mesActual = mesLocal(hoy)
  const [mes, setMes]           = useState(mesActual)
  const [fechaModal, setFechaModal] = useState(null),[revision,setRevision]=useState(0)
  useLiveRefresh(['limpieza'],()=>setRevision(n=>n+1))
  const result=useStableQuery({key:JSON.stringify([mes,sedeId]),revision,load:signal=>api.get('/dashboard/historico',{params:{mes,...(sedeId?{sede_id:sedeId}:{})},signal}).then(r=>r.data),errorText:()=> 'No se pudo cargar el historial. Intenta de nuevo.'});const datos=result.data||[],loading=result.loading,error=result.error;
  useEffect(()=>{setFechaModal(null)},[mes,sedeId]);

  const fmtFecha = (iso) => {
    const d = new Date(iso + 'T12:00:00')
    const diasSemana = ['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado']
    const dia = diasSemana[d.getDay()]
    const dd  = String(d.getDate()).padStart(2, '0')
    const mm  = String(d.getMonth() + 1).padStart(2, '0')
    const yyyy = d.getFullYear()
    return `${dia} ${dd}/${mm}/${yyyy}`
  }
  const barColor = p => p >= 80 ? 'bg-emerald-500' : p >= 40 ? 'bg-amber-400' : 'bg-red-400'
  const txtColor = p => p >= 80 ? 'text-emerald-600 dark:text-emerald-400' : p >= 40 ? 'text-amber-600 dark:text-amber-400' : 'text-red-500 dark:text-red-400'



  return (
    <div>
      {fechaModal && (
        <ModalDetalleFecha
          fecha={fechaModal}
          sedeId={sedeId}
          onClose={() => setFechaModal(null)}
        />
      )}

      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-semibold text-slate-700 dark:text-slate-200"><HslCalendarDays className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Historial mensual</h2>
        <MiniCalendar mode="month" value={mes} onSelect={setMes}/>
      </div>

      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl mb-4">
          {error}
        </div>
      )}

      <StableResults pending={loading} hasData={result.data!==null}><div role="status" className="hsl-query-status">{loading?'Actualizando…':error?'Sin actualizar':''}</div>{!result.data ? (
        <ResultsPlaceholder label={error?'Consulta no disponible':'Consultando historial…'} />
      ) : !datos.length ? (
        <div className="card p-8 text-center text-slate-400 text-sm">Sin datos registrados para este mes</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Fecha</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide hidden sm:table-cell">Personal activo</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">Cumplimiento</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide hidden md:table-cell">Actividades realizadas</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide hidden md:table-cell">No realizados</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {datos.map(d => (
                  <tr key={d.fecha}
                    onClick={() => setFechaModal(d.fecha)}
                    className="hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors cursor-pointer group">
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-700 dark:text-slate-200 capitalize text-sm group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                        {fmtFecha(d.fecha)}
                      </span>
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell">
                      <span className="text-slate-500 dark:text-slate-400 text-sm">{d.total_personal}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2 min-w-32">
                        <div className="flex-1 bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                          <div className={`h-2 rounded-full transition-all ${barColor(d.porcentaje ?? 0)}`}
                            style={{ width: `${d.porcentaje??0}%` }}/>
                        </div>
                        <span className={`text-xs font-bold w-10 text-right ${txtColor(d.porcentaje ?? 0)}`}>{formatoPct(d.porcentaje)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className="text-emerald-600 dark:text-emerald-400 text-sm font-medium">{d.completados}</span>
                      <span className="text-slate-400 text-xs"> / {d.total_items}</span>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell">
                      <span className={`text-sm font-medium ${d.no_realizados > 0 ? 'text-red-500 dark:text-red-400' : 'text-slate-400'}`}>{d.no_realizados || 0}</span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-blue-400 group-hover:text-blue-600 dark:group-hover:text-blue-300 transition-colors text-xs font-medium">Ver →</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-3 bg-slate-50 dark:bg-slate-700/30 border-t border-slate-100 dark:border-slate-700">
            <p className="text-xs text-slate-400">{datos.length} día{datos.length !== 1 ? 's' : ''} con actividad — <span className="text-blue-500">Click en una fecha para ver el detalle</span></p>
          </div>
        </div>
      )}</StableResults>
    </div>
  )
}

export default function Dashboard() {
  const { user } = useAuth()
  const [rep, setRep]           = useState(null)
  const [sedes, setSedes]       = useState([])
  const [sedeId, setSedeId]     = useState('')
  const [loading, setLoading]   = useState(true)
  const [errorRequest, setErrorRequest] = useState(null)
  const [vistaHistorico, setVistaHistorico] = useState(false)
  const [fechaVista, setFechaVista] = useState(hoyLocal())

  useEffect(() => { if (user?.rol==='admin') api.get('/sedes').then(r=>setSedes(r.data)).catch(()=>{}) }, [user])
  const requestRef=useRef(null)
  const [loadedKey,setLoadedKey]=useState('')
  const scope=fechaVista+'|'+sedeId
  const errorCarga=errorRequest?.scope===scope?errorRequest.message:''
  useEffect(()=>{if(!vistaHistorico)cargar();return()=>{requestRef.current?.abort();requestRef.current=null}},[scope,vistaHistorico])
  const cargar=async (silencioso=false)=>{
    if(silencioso&&requestRef.current)return;
    requestRef.current?.abort();const c=new AbortController();requestRef.current=c;
    if(!silencioso)setLoading(true);setErrorRequest(null);
    try{const p=new URLSearchParams({fecha:fechaVista});if(sedeId)p.append('sede_id',sedeId);
      const r=await api.get(`/dashboard/resumen?${p}`,{signal:c.signal});
      if(requestRef.current===c){setRep(r.data);setLoadedKey(scope)}
    }catch(e){if(requestRef.current===c&&!c.signal.aborted)setErrorRequest({scope,message:'No se pudo cargar el resumen. Intenta de nuevo.'})}
    finally{if(requestRef.current===c){requestRef.current=null;setLoading(false)}}
  }

  const live = useLiveRefresh(['limpieza','evidencias','asistencia','ausentismo'], () => cargar(true), { habilitado: !vistaHistorico })

  const statClr = p => p==null?'text-slate-500 dark:text-slate-400':p>=80?'text-emerald-600 dark:text-emerald-400':p>=40?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400'
  const fecha = new Date(fechaVista+'T12:00:00').toLocaleDateString('es-HN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})

  const calcAsignaciones = () => {
    if (!rep?.personal) return { limpias:[], sucias:[], enProceso:[], noRealizadas:[] }
    const limpias=[], sucias=[], enProceso=[], noRealizadas=[]
    rep.personal.forEach(r => {
      r.asignaciones.forEach(a => {
        const item = { nombre: r.personal.nombre, zona: a.zona, pct: a.porcentaje }
        if(a.estado==='completado')limpias.push(item)
        else if(a.estado==='pendiente')sucias.push(item)
        else if(a.estado==='no_realizado')noRealizadas.push(item)
        else if(a.estado==='en_proceso')enProceso.push(item)
      })
    })
    return { limpias, sucias, enProceso, noRealizadas }
  }

  const barData = rep?.personal?.filter(r=>r.evaluado).map(r => ({ nombre: r.personal.nombre, pct: r.porcentaje_general })) || []
  const { limpias, sucias, enProceso, noRealizadas } = calcAsignaciones()
  const badgeR = r => r.estado==='completado'?'badge-green':r.estado==='en_proceso'?'badge-amber':['pendiente','no_realizado'].includes(r.estado)?'badge-red':'badge-blue'
  const lblR = r => etiquetas[r.estado]||'Sin datos'

  return (
    <div>
      {/* Header */}
      <PageHeader icon={HeaderIcon} title={vistaHistorico ? 'Historial mensual' : 'Resumen del día'} eyebrow="Resumen" className="mb-6" meta={<> <p className="text-slate-500 dark:text-slate-400 text-sm capitalize mt-0.5">{fecha}</p> {!vistaHistorico && <p className="flex items-center gap-1.5 text-xs mt-1 text-slate-500 dark:text-slate-400" role="status"><Radio size={13} className={live.estado==='en_vivo'?'text-emerald-500':'text-amber-500'}/>{live.estado==='en_vivo'?'Actualización en vivo':'Sincronización automática de respaldo'}</p>} </>}><div className="flex items-center gap-2 flex-wrap">
          {user?.rol==='admin' && sedes.length>0 && (
            <select className="input max-w-xs" value={sedeId} onChange={e=>setSedeId(e.target.value)}>
              <option value="">Todas las sedes</option>
              {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          )}
          {!vistaHistorico && (
            <MiniCalendar mode="day" value={fechaVista} onSelect={setFechaVista}/>
          )}
          {/* Toggle hoy / historial */}
          <div className="flex rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <button
              onClick={() => { setVistaHistorico(false); setFechaVista(hoyLocal()) }}
              className={`px-4 py-2 text-sm font-medium transition-all ${!vistaHistorico ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <HslClipboardList className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Hoy
            </button>
            <button
              onClick={() => setVistaHistorico(true)}
              className={`px-4 py-2 text-sm font-medium transition-all ${vistaHistorico ? 'bg-blue-600 text-white' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'}`}>
              <HslCalendarDays className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Historial
            </button>
          </div>
        { ['admin','jefe_hosteria'].includes(user?.rol) && <Link className="btn-secondary" to="/historico"><BarChart3 size={17}/> Comparar años</Link>}
        </div></PageHeader>
      <HistoricoResumen servicio="Limpieza" indicador="limpieza_cumplimiento"/>
      {errorCarga && !loading && !vistaHistorico && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl mb-4">
          {errorCarga}
        </div>
      )}

      {!vistaHistorico&&<div role="status" className="min-h-6 text-xs text-slate-600 dark:text-slate-300">{loading?'Actualizando…':errorCarga?'Sin actualizar':loadedKey!==scope?'Datos anteriores':'Datos actualizados'}{rep&&loadedKey!==scope?' · '+loadedKey.split('|')[0]+(loadedKey.split('|')[1]?' · sede '+loadedKey.split('|')[1]:' · todas las sedes'):''}</div>}
      {/* Vista histórico */}
      {vistaHistorico && <HistoricoMensual sedeId={sedeId} />}

      {/* Vista hoy */}
      {!vistaHistorico && (
        loading && !rep
          ? <ResultsPlaceholder cards={['Cumplimiento general','Completados','En proceso','Pendientes']} label="Consultando resumen…"/>
          : rep && <>
            {/* Stats principales */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label:'Cumplimiento general', value:formatoPct(rep.promedio_porcentaje), Icon: TrendingUp,    iconCls:'text-blue-500',    bg:'bg-blue-50 dark:bg-blue-900/20',    border:'border-blue-100 dark:border-blue-800/40', color:statClr(rep.promedio_porcentaje) },
                { label:'Completados',          value:rep.completados,              Icon: CheckCircle2,  iconCls:'text-emerald-500', bg:'bg-emerald-50 dark:bg-emerald-900/20',border:'border-emerald-100 dark:border-emerald-800/40', color:'text-emerald-600 dark:text-emerald-400' },
                { label:'En proceso',           value:rep.en_proceso,               Icon: Clock,         iconCls:'text-amber-500',   bg:'bg-amber-50 dark:bg-amber-900/20',  border:'border-amber-100 dark:border-amber-800/40', color:'text-amber-600 dark:text-amber-400' },
                { label:'Pendientes',           value:rep.pendientes,               Icon: AlertTriangle, iconCls:'text-red-500',     bg:'bg-red-50 dark:bg-red-900/20',      border:'border-red-100 dark:border-red-800/40', color:'text-red-600 dark:text-red-400' },
              ].map(s => (
                <StatCard key={s.label} label={s.label} value={s.value} icon={s.Icon} tone={s.color} className={s.border}/>
              ))}
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300 mb-4">{rep.actividades_completadas} de {rep.total_actividades} actividades evaluables realizadas · {rep.no_realizados} trabajadores no realizados · {rep.sin_iniciar} no iniciados · {rep.sin_asignaciones} sin actividades asignadas.</p>
            {/* Turnos */}
            {rep.turnos?.length > 0 && (
              <div className="mb-6">
                <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm mb-3"><HslClock className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Desempeño por turno</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                  {rep.turnos.map(t => {
                    const esMejor = rep.mejor_turno?.turno === t.turno && rep.turnos.filter(x => x.total > 0).length > 1
                    const esPeor  = rep.peor_turno?.turno === t.turno && rep.turnos.filter(x => x.total > 0).length > 1 && rep.mejor_turno?.turno !== t.turno
                    const bg = esMejor ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-300 dark:border-emerald-700'
                             : esPeor  ? 'bg-red-50 dark:bg-red-900/20 border-red-300 dark:border-red-700'
                             : t.estado === 'regular' ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50'
                             : 'bg-slate-50 dark:bg-slate-700/30 border-slate-200 dark:border-slate-600'
                    const pctClr = t.promedio===null?'text-slate-500 dark:text-slate-400':t.promedio >= 80 ? 'text-emerald-600 dark:text-emerald-400' : t.promedio >= 50 ? 'text-amber-600 dark:text-amber-400' : 'text-red-600 dark:text-red-400'
                    return (
                      <div key={t.turno} className={`card border p-4 ${bg}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-slate-800 dark:text-white">{t.turno}</span>
                          {esMejor && <span className="text-xs bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 rounded-full font-bold">✓ Mejor turno</span>}
                          {esPeor  && <span className="text-xs bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-400 px-2 py-0.5 rounded-full font-bold">⚠ Turno en riesgo</span>}
                        </div>
                        <div className={`text-3xl font-bold ${pctClr}`}>{formatoPct(t.promedio)}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.total===0?'Sin programación':t.sin_iniciar===t.total?'Turno no iniciado':t.sin_asignaciones===t.total?'Sin actividades asignadas':t.total+' persona'+(t.total===1?'':'s')}</div>
                        <div className="flex gap-3 mt-3 text-xs">
                          <span className="text-emerald-600 dark:text-emerald-400">✓ {t.completados}</span>
                          <span className="text-amber-600 dark:text-amber-400"><HslClock className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {t.en_proceso}</span>
                          <span className="text-red-600 dark:text-red-400">⚠ {t.pendientes}</span>
                        </div>
                        {(t.sin_iniciar>0||t.sin_asignaciones>0||t.no_realizados>0)&&<div className="text-xs text-slate-500 dark:text-slate-400 mt-2">{t.no_realizados} no realizados · {t.sin_iniciar} no iniciados · {t.sin_asignaciones} sin actividades</div>}
                        <div className="w-full bg-slate-200 dark:bg-slate-600 rounded-full h-2 mt-3">
                          <div className={`h-2 rounded-full transition-all ${t.promedio >= 80 ? 'bg-emerald-500' : t.promedio >= 50 ? 'bg-amber-400' : 'bg-red-400'}`}
                            style={{ width: `${t.promedio??0}%` }}/>
                        </div>
                      </div>
                    )
                  })}
                </div>
                {rep.mejor_turno && rep.peor_turno && rep.mejor_turno.turno !== rep.peor_turno.turno && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl p-4 flex items-start gap-3">
                      <span className="text-xl"><HslTrendingUp className="hsl-inline-icon" aria-hidden="true" focusable="false"/></span>
                      <div>
                        <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">Turno {rep.mejor_turno.turno} va bien</div>
                        <div className="text-xs text-emerald-600 dark:text-emerald-500 mt-0.5">
                          Cumplimiento del {rep.mejor_turno.promedio}% — {rep.mejor_turno.completados} de {rep.mejor_turno.total} completaron al 100%
                        </div>
                      </div>
                    </div>
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-4 flex items-start gap-3">
                      <span className="text-xl"><HslTrendingDown className="hsl-inline-icon" aria-hidden="true" focusable="false"/></span>
                      <div>
                        <div className="text-sm font-bold text-red-700 dark:text-red-400">Turno {rep.peor_turno.turno} necesita atención</div>
                        <div className="text-xs text-red-600 dark:text-red-500 mt-0.5">
                          Cumplimiento del {rep.peor_turno.promedio}% — {rep.peor_turno.pendientes} pendiente{rep.peor_turno.pendientes !== 1 ? 's' : ''}, {rep.peor_turno.en_proceso} en proceso
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Indicadores asignaciones */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              {[
                { label:'Asignaciones limpias',     count: limpias.length,      bg:'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50', txt:'text-emerald-700 dark:text-emerald-400', icon:<HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>, items: limpias },
                { label:'En proceso',               count: enProceso.length,    bg:'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/50',       txt:'text-amber-700 dark:text-amber-400',   icon:<HslClock className="hsl-inline-icon" aria-hidden="true" focusable="false"/>, items: enProceso },
                { label:'Pendientes', count: sucias.length,       bg:'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50',               txt:'text-red-700 dark:text-red-400',       icon:<HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>, items: sucias },
                { label:'No realizadas',            count: noRealizadas.length, bg:'bg-slate-50 dark:bg-slate-700/50 border-slate-200 dark:border-slate-600',          txt:'text-slate-600 dark:text-slate-300',   icon:<HslXCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>,  items: noRealizadas },
              ].map(s => (
                <div key={s.label} className={`card border p-4 ${s.bg}`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg">{s.icon}</span>
                    <span className={`text-2xl font-bold ${s.txt}`}>{s.count}</span>
                  </div>
                  <div className={`text-xs font-semibold ${s.txt} mb-2`}>{s.label}</div>
                  {s.items.length > 0 && (
                    <div className="space-y-1 max-h-24 overflow-y-auto">
                      {s.items.map((it,i) => (
                        <div key={i} className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          <HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {it.zona} <span className="text-slate-400">({it.nombre.split(' ')[0]})</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Gráficas */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              <div className="card p-5">
                <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm mb-4"><HslBarChart3 className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Cumplimiento por trabajador</h2>
                <BarChart data={barData}/>
              </div>
              <div className="card p-5">
                <h2 className="font-semibold text-slate-700 dark:text-slate-200 text-sm mb-4"><HslBarChart3 className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Distribución general</h2>
                <DonaChart reporte={rep}/>
              </div>
            </div>

            {/* Lista personal */}
            <div className="card overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex justify-between items-center">
                <h2 className="font-semibold text-slate-700 dark:text-slate-200">Estado del personal</h2>
                <span className="text-xs text-slate-400">{rep.total_personal} personas</span>
              </div>
              <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {rep.personal.map(r => (
                  <div key={r.turno_id} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                    <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                      {r.personal.nombre.split(' ').map(p=>p[0]).slice(0,2).join('')}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-medium text-sm text-slate-800 dark:text-white">{r.personal.nombre}</span>
                        <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-400 px-2 py-0.5 rounded-full">{r.personal.turno}</span>
                      </div>
                      <div className="flex flex-wrap gap-1 mt-1">
                        {r.asignaciones.map(a => (
                          <span key={a.asignacion_id} className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                            a.porcentaje===100 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400'
                            : a.es_pendiente   ? 'bg-red-100 text-red-600 dark:bg-red-900/40 dark:text-red-400'
                            : a.estado==='no_realizado' ? 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400'
                                               : 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400'
                          }`}>
                            {a.porcentaje===100?<HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:a.es_pendiente?<HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:a.estado==='no_realizado'?<HslXCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:<HslClock className="hsl-inline-icon" aria-hidden="true" focusable="false"/>} {a.zona} — {a.porcentaje==null?etiquetas[a.estado]:formatoPct(a.porcentaje)}
                          </span>
                        ))}
                      </div>
                      <div className="w-full bg-slate-100 dark:bg-slate-700 rounded-full h-1.5 mt-2">
                        <div className={`h-1.5 rounded-full transition-all ${r.porcentaje_general===100?'bg-emerald-500':r.porcentaje_general>0?'bg-amber-400':'bg-red-300'}`}
                          style={{width:`${r.porcentaje_general??0}%`}}/>
                      </div>
                    </div>
                    <span className={badgeR(r)}>{lblR(r)}</span>
                  </div>
                ))}
                {!rep.personal.length && <div className="py-12 text-center text-slate-400 text-sm">No hay personal registrado</div>}
              </div>
            </div>
          </>
      )}
    </div>
  )
}
