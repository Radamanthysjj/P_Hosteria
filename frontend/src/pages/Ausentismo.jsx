import ModuleReportButton from '../components/ModuleReportButton'
import { Wallet as HslWallet, Paperclip as HslPaperclip, Calendar as HslCalendar, CalendarOff as HslCalendarOff, Info as HslInfo, CalendarDays as HslCalendarDays, AlertTriangle as HslAlertTriangle } from 'lucide-react'
import { UserX as HeaderIcon } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import useLiveRefresh from '../lib/useLiveRefresh'
import { notify, askConfirm, askText } from '../components/Feedback'
import { useState, useEffect, useRef } from 'react'
import api from '../lib/api'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { hoyLocal, mesLocal } from '../lib/fecha'
import MiniCalendar from '../components/MiniCalendar'
import {
  AlertTriangle, CheckCircle2, XCircle, Clock, CalendarDays,
  FileText, Upload, Trash2, Plus, RefreshCw, ChevronDown, ChevronUp,
  BarChart3, CalendarCheck, ArrowLeftRight, Wallet, Settings,
  Eye, Download, Image as ImageIcon, Pencil
} from 'lucide-react'

const TIPOS = {
  incapacidad:    { label:'Incapacidad',       color:'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  inasistencia:   { label:'Inasistencia',      color:'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
  abandono:       { label:'Abandono de turno', color:'bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-400' },
  vacaciones:     { label:'Vacaciones',        color:'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  permiso_horas:  { label:'Permiso por horas', color:'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' },
  permiso_dia:    { label:'Permiso por día',   color:'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
}
const ESTADOS = {
  pendiente:  { label:'Pendiente',  color:'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400',   Icon: Clock },
  aprobado:   { label:'Aprobado',   color:'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400', Icon: CheckCircle2 },
  rechazado:  { label:'Rechazado',  color:'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400',           Icon: XCircle },
  anulado:    { label:'Anulado',    color:'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',       Icon: XCircle },
}
const JUST = {
  justificada:  { label:'Justificada',            color:'text-emerald-600 dark:text-emerald-400' },
  injustificada:{ label:'Injustificada',           color:'text-red-600 dark:text-red-400' },
  pendiente:    { label:'Pendiente justificación', color:'text-amber-600 dark:text-amber-400' },
}

// ── Modal crear/editar ausentismo ────────────────────────────────
function ModalCrear({ personal, registro, onClose, onDone }) {
  const editando = !!registro
  const [form, setForm] = useState(editando ? {
    personal_id: registro.personal_id, tipo: registro.tipo,
    fecha_inicio: String(registro.fecha_inicio).slice(0,10),
    fecha_fin: String(registro.fecha_fin).slice(0,10),
    hora_inicio: registro.hora_inicio || '', hora_fin: registro.hora_fin || '',
    motivo: registro.motivo || '', justificacion: registro.justificacion || 'pendiente',
    cubierto_por: registro.cubierto_por || '', impacto: registro.impacto || ''
  } : {
    personal_id:'', tipo:'incapacidad', fecha_inicio:'', fecha_fin:'',
    hora_inicio:'', hora_fin:'', motivo:'', justificacion:'pendiente',
    cubierto_por:'', impacto:''
  })
  const [archivos, setArchivos] = useState([])
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState('')
  const [saldo, setSaldo]       = useState(null)
  const fileRef = useRef()

  useEffect(() => {
    if (form.personal_id && form.tipo === 'vacaciones' && form.fecha_inicio) {
      const anio = form.fecha_inicio.split('-')[0]
      api.get(`/saldo-vacaciones?anio=${anio}`).then(r => {
        const s = r.data.find(x => x.personal_id === parseInt(form.personal_id))
        setSaldo(s || null)
      })
    } else setSaldo(null)
  }, [form.personal_id, form.tipo, form.fecha_inicio])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const guardar = async () => {
    if (!form.personal_id || !form.tipo || !form.fecha_inicio || !form.fecha_fin)
      return setError('Empleado, tipo y fechas son obligatorios')
    setSaving(true); setError('')
    try {
      if (editando) {
        await api.put(`/ausentismo/${registro.id}`, form)
      } else {
        const fd = new FormData()
        Object.entries(form).forEach(([k, v]) => { if (v) fd.append(k, v) })
        archivos.forEach(f => fd.append('evidencias', f))
        await api.post('/ausentismo', fd, { headers: { 'Content-Type': 'multipart/form-data' } })
      }
      onDone()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  const esPermHoras = form.tipo === 'permiso_horas'

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-2xl shadow-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700 shrink-0">
          <h3 className="font-bold text-slate-800 dark:text-white">{editando ? 'Corregir registro' : 'Registrar ausencia / permiso'}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>
        <div className="overflow-y-auto flex-1 p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Empleado *</label>
              <select className="input" value={form.personal_id} onChange={e => set('personal_id', e.target.value)}>
                <option value="">Seleccionar...</option>
                {personal.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Tipo *</label>
              <select className="input" value={form.tipo} onChange={e => set('tipo', e.target.value)}>
                {Object.entries(TIPOS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">{esPermHoras ? 'Fecha *' : 'Fecha inicio *'}</label>
              <input className="input" type="date" value={form.fecha_inicio} onChange={e => set('fecha_inicio', e.target.value)}/>
            </div>
            <div>
              <label className="label">{esPermHoras ? 'Fecha fin' : 'Fecha fin *'}</label>
              <input className="input" type="date" value={form.fecha_fin || form.fecha_inicio}
                onChange={e => set('fecha_fin', e.target.value)}/>
            </div>
          </div>

          {esPermHoras && (
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Hora inicio</label>
                <input className="input" type="time" value={form.hora_inicio} onChange={e => set('hora_inicio', e.target.value)}/></div>
              <div><label className="label">Hora fin</label>
                <input className="input" type="time" value={form.hora_fin} onChange={e => set('hora_fin', e.target.value)}/></div>
            </div>
          )}

          {/* Saldo vacaciones */}
          {form.tipo === 'vacaciones' && saldo && (
            <div className={`p-3 rounded-xl border text-sm ${saldo.dias_disponibles > 0 ? 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/50' : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50'}`}>
              <p className={`font-semibold ${saldo.dias_disponibles > 0 ? 'text-blue-700 dark:text-blue-400' : 'text-red-700 dark:text-red-400'}`}>
                <HslWallet className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Saldo de vacaciones {form.fecha_inicio?.split('-')[0]}:
              </p>
              <div className="flex gap-4 mt-1 text-xs">
                <span className="text-slate-600 dark:text-slate-300">Asignados: <strong>{saldo.dias_asignados}</strong></span>
                <span className="text-slate-600 dark:text-slate-300">Usados: <strong>{saldo.dias_usados}</strong></span>
                <span className={`font-bold ${saldo.dias_disponibles > 0 ? 'text-emerald-600' : 'text-red-600'}`}>Disponibles: {saldo.dias_disponibles}</span>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Justificación</label>
              <select className="input" value={form.justificacion} onChange={e => set('justificacion', e.target.value)}>
                <option value="pendiente">Pendiente</option>
                <option value="justificada">Justificada</option>
                <option value="injustificada">Injustificada</option>
              </select>
            </div>
            <div>
              <label className="label">Cubierto por <span className="text-slate-400 font-normal">(opcional)</span></label>
              <select className="input" value={form.cubierto_por} onChange={e => set('cubierto_por', e.target.value)}>
                <option value="">Nadie / Sin cobertura</option>
                {personal.filter(p => p.id !== parseInt(form.personal_id)).map(p =>
                  <option key={p.id} value={p.id}>{p.nombre}</option>
                )}
              </select>
            </div>
          </div>

          <div>
            <label className="label">Motivo / Descripción</label>
            <textarea className="input resize-none" rows={2} value={form.motivo} onChange={e => set('motivo', e.target.value)} placeholder="Describe el motivo de la ausencia..."/>
          </div>

          <div>
            <label className="label">Impacto operativo <span className="text-slate-400 font-normal">(opcional)</span></label>
            <textarea className="input resize-none" rows={2} value={form.impacto} onChange={e => set('impacto', e.target.value)} placeholder="¿Cómo afecta esta ausencia a las operaciones del día?"/>
          </div>

          {!editando && (
          <div>
            <label className="label">Evidencias <span className="text-slate-400 font-normal">(PDF, JPG, PNG — máx. 10MB c/u)</span></label>
            <div className="border-2 border-dashed border-slate-200 dark:border-slate-700 rounded-xl p-4 text-center cursor-pointer hover:border-blue-400 transition-colors"
              onClick={() => fileRef.current?.click()}>
              <Upload size={20} className="mx-auto text-slate-400 mb-2"/>
              <p className="text-sm text-slate-400">Click para seleccionar archivos</p>
              <input ref={fileRef} type="file" multiple accept=".pdf,.jpg,.jpeg,.png" className="hidden"
                onChange={e => setArchivos(Array.from(e.target.files))}/>
            </div>
            {archivos.length > 0 && (
              <div className="mt-2 space-y-1">
                {archivos.map((f, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 dark:bg-slate-700/50 rounded-lg px-3 py-2 dark:text-slate-300">
                    <FileText size={13}/> {f.name}
                    <button onClick={() => setArchivos(a => a.filter((_,j) => j !== i))} className="ml-auto text-red-400 hover:text-red-600">✕</button>
                  </div>
                ))}
              </div>
            )}
          </div>
          )}
          {editando && registro.num_evidencias > 0 && (
            <p className="text-xs text-slate-400"><HslPaperclip className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Este registro ya tiene {registro.num_evidencias} documento(s) adjunto(s) — se administran desde "Documentos adjuntos" en la tabla.</p>
          )}

          {error && <div className="bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl border border-red-200 dark:border-red-800">{error}</div>}
        </div>
        <div className="flex gap-2 p-5 border-t border-slate-100 dark:border-slate-700 shrink-0">
          <button onClick={onClose} className="btn-secondary btn-sm flex-1">Cancelar</button>
          <button onClick={guardar} disabled={saving} className="btn-primary btn-sm flex-1">{saving ? 'Guardando...' : (editando ? 'Guardar corrección' : 'Registrar')}</button>
        </div>
      </div>
    </div>
  )
}

// ── Modal aprobar/rechazar ─────────────────────────────────────
function ModalEvidencias({ registro, onClose }) {
  const [evidencias, setEvidencias] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [abriendo, setAbriendo] = useState(null) // id del archivo que se está abriendo/descargando

  useEffect(() => {
    api.get(`/ausentismo/${registro.id}/evidencias`)
      .then(r => setEvidencias(r.data))
      .catch(e => setError(e.response?.data?.error || 'No se pudieron cargar las evidencias'))
      .finally(() => setLoading(false))
  }, [registro.id])

  const abrirBlob = async (ev, modo) => {
    setAbriendo(ev.id + modo)
    try {
      const r = await api.get(`/ausentismo/evidencias/${ev.id}/${modo}`, { responseType: 'blob' })
      const url = URL.createObjectURL(r.data)
      if (modo === 'ver') {
        window.open(url, '_blank')
      } else {
        const a = document.createElement('a')
        a.href = url
        a.download = ev.nombre_orig
        a.click()
      }
      setTimeout(() => URL.revokeObjectURL(url), 30000)
    } catch(e) {
      notify('No se pudo abrir el archivo: ' + (e.response?.data?.error || e.message))
    } finally {
      setAbriendo(null)
    }
  }

  const esImagen = mimetype => mimetype?.startsWith('image/')

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-lg shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">Documentos adjuntos</h3>
            <p className="text-sm text-slate-400 mt-0.5">{registro.personal_nombre}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl">✕</button>
        </div>

        {loading && <p className="text-center text-slate-400 text-sm py-6">Cargando...</p>}
        {error && <p className="text-center text-red-500 text-sm py-6">{error}</p>}

        {!loading && !error && (
          <div className="space-y-2">
            {evidencias.map(ev => (
              <div key={ev.id} className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-700/30 rounded-xl">
                <div className="w-9 h-9 rounded-lg bg-white dark:bg-slate-700 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-600">
                  {esImagen(ev.mimetype) ? <ImageIcon size={16} className="text-slate-400"/> : <FileText size={16} className="text-slate-400"/>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{ev.nombre_orig}</p>
                  <p className="text-xs text-slate-400">{(ev.tamano/1024).toFixed(0)} KB</p>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button onClick={() => abrirBlob(ev, 'ver')} disabled={abriendo === ev.id+'ver'}
                    className="btn-secondary btn-sm flex items-center gap-1.5">
                    <Eye size={13}/> Ver
                  </button>
                  <button onClick={() => abrirBlob(ev, 'descargar')} disabled={abriendo === ev.id+'descargar'}
                    className="btn-secondary btn-sm flex items-center gap-1.5">
                    <Download size={13}/>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function ModalEstado({ registro, onClose, onDone }) {
  const [estado, setEstado]         = useState('')
  const [justificacion, setJust]    = useState(registro.justificacion || 'pendiente')
  const [nota, setNota]             = useState('')
  const [saving, setSaving]         = useState(false)

  const guardar = async () => {
    if (!estado) return
    setSaving(true)
    try {
      await api.put(`/ausentismo/${registro.id}/estado`, { estado, justificacion, nota_admin: nota })
      onDone()
    } catch(e) { notify(e.response?.data?.error || 'Error') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-sm shadow-2xl">
        <h3 className="font-bold text-slate-800 dark:text-white mb-1">Actualizar estado</h3>
        <p className="text-xs text-slate-400 mb-5">{registro.personal_nombre} — {TIPOS[registro.tipo]?.label}</p>
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2">
            {['aprobado','rechazado','anulado'].map(e => {
              const st = ESTADOS[e]
              return (
                <button key={e} onClick={() => setEstado(e)}
                  className={`py-2.5 rounded-xl text-xs font-bold border-2 transition-all flex flex-col items-center gap-1 ${estado === e ? e === 'aprobado' ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : e === 'rechazado' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-400 bg-slate-100 text-slate-600' : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:border-slate-300'}`}>
                  <st.Icon size={16} strokeWidth={2}/>{st.label}
                </button>
              )
            })}
          </div>
          <div>
            <label className="label">Justificación</label>
            <select className="input" value={justificacion} onChange={e => setJust(e.target.value)}>
              <option value="pendiente">Pendiente</option>
              <option value="justificada">Justificada</option>
              <option value="injustificada">Injustificada</option>
            </select>
          </div>
          <div>
            <label className="label">Nota <span className="text-slate-400 font-normal">(opcional)</span></label>
            <input className="input" value={nota} onChange={e => setNota(e.target.value)} placeholder="Motivo de la decisión..."/>
          </div>
        </div>
        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="btn-secondary btn-sm flex-1">Cancelar</button>
          <button onClick={guardar} disabled={saving || !estado} className="btn-primary btn-sm flex-1 disabled:opacity-50">{saving ? 'Guardando...' : 'Confirmar'}</button>
        </div>
      </div>
    </div>
  )
}

// ── Dashboard de ausentismo ───────────────────────────────────
function DashboardAusentismo() {
  const [data, setData] = useState(null)
  useEffect(() => { api.get('/ausentismo/dashboard').then(r => setData(r.data)) }, [])
  useLiveRefresh(['ausentismo','asistencia'], async () => { const r = await api.get('/ausentismo/dashboard'); setData(r.data) })
  if (!data) return <div className="flex justify-center py-8"><div className="w-6 h-6 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/></div>

  const TIPO_LABELS = { incapacidad:'Incapacidad', inasistencia:'Inasistencia', abandono:'Abandono',
    vacaciones:'Vacaciones', permiso_horas:'Perm. horas', permiso_dia:'Perm. día' }

  return (
    <div className="space-y-6">
      {/* Hoy */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label:'Ausentes hoy',      value:data.hoy.ausentes,      cls:'text-red-600 dark:text-red-400',    bg:'bg-red-50 dark:bg-red-900/20',      border:'border-red-200 dark:border-red-800/50' },
          { label:'Incapacitados',     value:data.hoy.incapacitados, cls:'text-orange-600 dark:text-orange-400', bg:'bg-orange-50 dark:bg-orange-900/20', border:'border-orange-200 dark:border-orange-800/50' },
          { label:'Vacaciones',        value:data.hoy.vacaciones,    cls:'text-blue-600 dark:text-blue-400',  bg:'bg-blue-50 dark:bg-blue-900/20',    border:'border-blue-200 dark:border-blue-800/50' },
          { label:'Permisos activos',  value:data.hoy.permisos,      cls:'text-purple-600 dark:text-purple-400', bg:'bg-purple-50 dark:bg-purple-900/20', border:'border-purple-200 dark:border-purple-800/50' },
        ].map(s => (
          <StatCard key={s.label} label={s.label} value={s.value} tone={s.cls} icon={s.label==='Ausentes hoy'?HeaderIcon:s.label==='Incapacitados'?AlertTriangle:s.label==='Vacaciones'?CalendarDays:Clock} className={s.border}/>
        ))}
      </div>

      {/* Pendientes */}
      {(data.pendientes > 0 || data.cambios_pendientes > 0) && (
        <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-xl p-4 flex items-center gap-3">
          <AlertTriangle size={18} className="text-amber-500 icon-pulse shrink-0"/>
          <div>
            {data.pendientes > 0 && <p className="text-amber-700 dark:text-amber-400 text-sm font-semibold">{data.pendientes} ausencia{data.pendientes!==1?'s':''} pendiente{data.pendientes!==1?'s':''} de aprobación</p>}
            {data.cambios_pendientes > 0 && <p className="text-amber-700 dark:text-amber-400 text-sm font-semibold">{data.cambios_pendientes} cambio{data.cambios_pendientes!==1?'s':''} de turno pendiente{data.cambios_pendientes!==1?'s':''}</p>}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Por tipo */}
        <div className="card p-5">
          <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Ausencias este mes por tipo</h3>
          {!data.porTipo.length ? <p className="text-sm text-slate-400">Sin registros</p> : (
            <div className="space-y-2">
              {data.porTipo.map(t => (
                <div key={t.tipo} className="flex items-center gap-3">
                  <span className={`text-xs px-2 py-0.5 rounded-full font-medium w-32 text-center ${TIPOS[t.tipo]?.color}`}>{TIPO_LABELS[t.tipo]||t.tipo}</span>
                  <div className="flex-1 bg-slate-100 dark:bg-slate-700 rounded-full h-2">
                    <div className="h-2 bg-blue-500 rounded-full" style={{width:`${Math.min(100, t.total*10)}%`}}/>
                  </div>
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-200 w-6 text-right">{t.total}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reincidencias */}
        <div className="card p-5">
          <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">⚠ Reincidencias este mes</h3>
          {!data.reincidencias.length ? <p className="text-sm text-slate-400">Sin reincidencias</p> : (
            <div className="space-y-2">
              {data.reincidencias.map((r, i) => (
                <div key={r.nombre} className="flex items-center gap-3">
                  <span className={`text-xs font-bold w-5 text-center ${i===0?'text-red-500':i===1?'text-orange-400':'text-slate-400'}`}>{i+1}</span>
                  <span className="flex-1 text-sm text-slate-700 dark:text-slate-300 truncate">{r.nombre}</span>
                  <span className="text-sm font-bold text-red-600 dark:text-red-400">{r.total}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Calendario mensual ─────────────────────────────────────────
function CalendarioMensual() {
  const hoy = new Date()
  const [mes, setMes] = useState(mesLocal(hoy))
  const [eventos, setEventos] = useState([])
  const [feriados, setFeriados] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    setError('')
    api.get(`/ausentismo/calendario?mes=${mes}`)
      .then(r => setEventos(r.data))
      .catch(e => { setError(e.response?.data?.error || 'No se pudo cargar el calendario.'); setEventos([]) })
    const anio = mes.split('-')[0]
    api.get(`/feriados?anio=${anio}`).then(r => setFeriados(r.data)).catch(()=>setFeriados([]))
  }, [mes])

  // Generar días del mes
  const [y, m] = mes.split('-').map(Number)
  const primerDia = new Date(y, m-1, 1).getDay()
  const diasMes   = new Date(y, m, 0).getDate()
  const dias = Array.from({length: diasMes}, (_, i) => i+1)

  const eventosDelDia = (dia) => {
    const fecha = `${mes}-${String(dia).padStart(2,'0')}`
    return eventos.filter(e => e.fecha_inicio <= fecha && e.fecha_fin >= fecha)
  }
  const feriadoDelDia = (dia) => {
    const fecha = `${mes}-${String(dia).padStart(2,'0')}`
    return feriados.find(f => String(f.fecha).slice(0,10) === fecha)
  }

  const colorTipo = { incapacidad:'bg-red-400', inasistencia:'bg-orange-400', abandono:'bg-pink-400',
    vacaciones:'bg-blue-400', permiso_horas:'bg-purple-400', permiso_dia:'bg-indigo-400' }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-slate-700 dark:text-slate-200">Calendario de ausentismo</h2>
        <MiniCalendar mode="month" value={mes} onSelect={setMes}/>
      </div>
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm p-3 rounded-xl mb-4">
          {error}
        </div>
      )}
      <div className="card overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-800 dark:bg-slate-900">
          {['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'].map(d => (
            <div key={d} className="text-center text-xs font-semibold text-slate-300 py-2">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-700/50">
          {Array(primerDia).fill(null).map((_, i) => <div key={`e${i}`} className="min-h-16 bg-slate-50 dark:bg-slate-800/30"/>)}
          {dias.map(dia => {
            const ev = eventosDelDia(dia)
            const feriado = feriadoDelDia(dia)
            const esHoy = dia === hoy.getDate() && mes === mesLocal(hoy)
            return (
              <div key={dia}
                title={feriado?.descripcion || ''}
                className={`min-h-16 p-1.5 ${feriado ? 'bg-amber-50 dark:bg-amber-900/20' : esHoy ? 'bg-blue-50 dark:bg-blue-900/20' : 'hover:bg-slate-50 dark:hover:bg-slate-700/20'}`}>
                <div className={`text-xs font-semibold mb-1 flex items-center gap-1 ${feriado ? 'text-amber-700 dark:text-amber-400' : esHoy ? 'text-blue-600 dark:text-blue-400' : 'text-slate-600 dark:text-slate-400'}`}>
                  {dia}{feriado && <span title={feriado.descripcion}><HslCalendar className="hsl-inline-icon" aria-hidden="true" focusable="false"/></span>}
                </div>
                {feriado && <div className="text-[10px] text-amber-600 dark:text-amber-400 truncate mb-0.5">{feriado.descripcion}</div>}
                <div className="space-y-0.5">
                  {ev.slice(0,3).map((e, i) => (
                    <div key={i} className={`text-white text-xs px-1 rounded truncate ${colorTipo[e.tipo]||'bg-slate-400'}`} title={e.personal_nombre}>
                      {e.personal_nombre.split(' ')[0]}
                    </div>
                  ))}
                  {ev.length > 3 && <div className="text-xs text-slate-400">+{ev.length-3} más</div>}
                </div>
              </div>
            )
          })}
        </div>
      </div>
      <div className="flex flex-wrap gap-2 mt-3">
        {Object.entries(TIPOS).map(([k, v]) => (
          <div key={k} className="flex items-center gap-1.5">
            <div className={`w-3 h-3 rounded ${colorTipo[k]}`}/>
            <span className="text-xs text-slate-500 dark:text-slate-400">{v.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-3 rounded bg-amber-100 dark:bg-amber-900/40 border border-amber-300 dark:border-amber-700"/>
          <span className="text-xs text-slate-500 dark:text-slate-400">Feriado</span>
        </div>
      </div>
    </div>
  )
}

function ModalHistorialAjustes({ saldo, onClose }) {
  const [historial, setHistorial] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get(`/saldo-vacaciones/${saldo.personal_id}/historial`)
      .then(r => setHistorial(r.data))
      .finally(() => setLoading(false))
  }, [saldo.personal_id])

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-lg shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">Historial de ajustes</h3>
            <p className="text-sm text-slate-400 mt-0.5">{saldo.personal_nombre}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl">✕</button>
        </div>

        {loading && <p className="text-center text-slate-400 text-sm py-6">Cargando...</p>}
        {!loading && !historial.length && <p className="text-center text-slate-400 text-sm py-6">Este empleado no tiene ajustes registrados.</p>}

        <div className="space-y-2">
          {historial.map(h => (
            <div key={h.id} className="p-3 bg-slate-50 dark:bg-slate-700/30 rounded-xl">
              <div className="flex items-center justify-between mb-1">
                <span className={`font-bold ${h.dias>0?'text-emerald-600':'text-red-500'}`}>{h.dias>0?'+':''}{h.dias} días</span>
                <span className="text-xs text-slate-400">{new Date(h.creado).toLocaleString('es-HN')}</span>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{h.nota}</p>
              <p className="text-xs text-slate-400 mt-1">Por {h.usuario_nombre || 'usuario eliminado'} · Año {h.anio}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

// ── Saldo de vacaciones ───────────────────────────────────────
function SaldoVacaciones({ personal }) {
  const anio = new Date().getFullYear()
  const [saldos, setSaldos]   = useState([])
  const [loading, setLoading] = useState(true)
  const [init, setInit]       = useState(false)
  const [modalAjuste, setModalAjuste] = useState(null) // { modo:'uno', s } | { modo:'masivo' }
  const [ajuste, setAjuste]   = useState('')
  const [notaAj, setNotaAj]   = useState('')
  const [errorAj, setErrorAj] = useState('')
  const [guardandoAj, setGuardandoAj] = useState(false)
  const [seleccionMasiva, setSeleccionMasiva] = useState([])
  const [modalHistorial, setModalHistorial] = useState(null) // saldo seleccionado

  const cargar = async () => {
    setLoading(true)
    try { const r = await api.get(`/saldo-vacaciones?anio=${anio}`); setSaldos(r.data) }
    finally { setLoading(false) }
  }
  useEffect(() => { cargar() }, [])

  const [mensajeInit, setMensajeInit] = useState('')
  const inicializar = async () => {
    setInit(true); setMensajeInit('')
    try {
      const r = await api.post('/saldo-vacaciones/inicializar', { anio })
      setMensajeInit(`✅ ${r.data.creados} creados, ${r.data.actualizados} recalculados`)
      setTimeout(() => setMensajeInit(''), 5000)
      cargar()
    } finally { setInit(false) }
  }

  const abrirAjusteUno = s => { setModalAjuste({ modo:'uno', s }); setAjuste(''); setNotaAj(''); setErrorAj('') }
  const abrirAjusteMasivo = () => { setModalAjuste({ modo:'masivo' }); setAjuste(''); setNotaAj(''); setErrorAj(''); setSeleccionMasiva([]) }

  const guardarAjuste = async () => {
    if (!ajuste) return setErrorAj('Indica cuántos días ajustar')
    if (!notaAj.trim()) return setErrorAj('El motivo del ajuste es obligatorio')
    setGuardandoAj(true); setErrorAj('')
    try {
      if (modalAjuste.modo === 'uno') {
        await api.post('/saldo-vacaciones/ajustar', { personal_id: modalAjuste.s.personal_id, anio, ajuste: parseFloat(ajuste), nota: notaAj.trim() })
      } else {
        if (!seleccionMasiva.length) return setErrorAj('Selecciona al menos un empleado')
        await api.post('/saldo-vacaciones/ajustar-masivo', { personal_ids: seleccionMasiva, anio, ajuste: parseFloat(ajuste), nota: notaAj.trim() })
      }
      setModalAjuste(null); setAjuste(''); setNotaAj('')
      cargar()
    } catch(e) { setErrorAj(e.response?.data?.error || 'No se pudo guardar el ajuste') }
    finally { setGuardandoAj(false) }
  }

  const toggleSeleccion = pid => setSeleccionMasiva(sel => sel.includes(pid) ? sel.filter(x=>x!==pid) : [...sel, pid])

  return (
    <div>
      {modalAjuste && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl max-h-[85vh] overflow-y-auto">
            <h3 className="font-bold text-slate-800 dark:text-white mb-1">
              {modalAjuste.modo === 'uno' ? 'Ajustar saldo' : 'Ajustar saldo a varios empleados'}
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              {modalAjuste.modo === 'uno' ? `${modalAjuste.s.personal_nombre} — ${anio}` : `${anio} — el mismo ajuste se aplica a todos los seleccionados`}
            </p>

            {modalAjuste.modo === 'masivo' && (
              <div className="mb-4">
                <label className="label">Empleados</label>
                <div className="border border-slate-200 dark:border-slate-700 rounded-xl max-h-40 overflow-y-auto divide-y divide-slate-50 dark:divide-slate-700/50">
                  {personal.map(p => (
                    <label key={p.id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <input type="checkbox" checked={seleccionMasiva.includes(p.id)} onChange={()=>toggleSeleccion(p.id)}/>
                      {p.nombre}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-slate-400 mt-1">{seleccionMasiva.length} seleccionado(s)</p>
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="label">Ajuste en días <span className="text-slate-400">(positivo suma, negativo resta)</span></label>
                <input className="input" type="number" step="0.5" value={ajuste} onChange={e => setAjuste(e.target.value)} placeholder="Ingresar ajuste"/>
              </div>
              <div>
                <label className="label">Motivo del ajuste <span className="text-red-500">*</span></label>
                <input className="input" value={notaAj} onChange={e => setNotaAj(e.target.value)} placeholder="Ingresar motivo del ajuste"/>
              </div>
              {errorAj && <p className="text-xs text-red-500">{errorAj}</p>}
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setModalAjuste(null)} className="btn-secondary btn-sm flex-1">Cancelar</button>
              <button onClick={guardarAjuste} disabled={guardandoAj} className="btn-primary btn-sm flex-1">{guardandoAj ? 'Guardando...' : 'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {modalHistorial && <ModalHistorialAjustes saldo={modalHistorial} onClose={() => setModalHistorial(null)}/>}

      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <h2 className="font-semibold text-slate-700 dark:text-slate-200">Saldo de vacaciones {anio}</h2>
        <div className="flex gap-2">
          <button onClick={cargar} className="btn-secondary btn-sm"><RefreshCw size={14}/></button>
          <button onClick={abrirAjusteMasivo} className="btn-secondary btn-sm">Ajuste masivo</button>
          <button onClick={inicializar} disabled={init} className="btn-primary btn-sm">
            {init ? 'Inicializando...' : '⚡ Inicializar saldos'}
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-400 mb-4">1 año=12 días · 2 años=15 días · 5+ años=30 días hábiles</p>
      {mensajeInit && <p className="text-xs text-emerald-600 dark:text-emerald-400 mb-4">{mensajeInit}</p>}

      {loading ? (
        <div className="flex justify-center py-8"><div className="w-6 h-6 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/></div>
      ) : !saldos.length ? (
        <div className="card p-8 text-center text-slate-400 text-sm">
          No hay saldos inicializados para {anio}.<br/>
          <button onClick={inicializar} className="text-blue-600 hover:underline mt-2 text-sm">Inicializar ahora</button>
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700/50">
                <tr>
                  {['Empleado','Antigüedad','Asignados','Ajuste','Usados','Disponibles',''].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wide dark:text-slate-300">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                {saldos.map(s => {
                  const ing  = new Date(s.fecha_ingreso)
                  const anios = Math.floor((new Date()-ing)/(1000*60*60*24*365.25))
                  const disp = parseFloat(s.dias_disponibles)
                  return (
                    <tr key={s.personal_id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30">
                      <td className="px-4 py-3 font-medium text-slate-800 dark:text-white">
                        {s.personal_nombre}
                        {s.en_curso && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-900/20 px-2 py-0.5 rounded-full">
                              <HslCalendarOff className="hsl-inline-icon" aria-hidden="true" focusable="false"/> En curso: día {s.en_curso.transcurridos} de {s.en_curso.total}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-500 text-xs dark:text-slate-300">{anios} año{anios!==1?'s':''}</td>
                      <td className="px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-200">{s.dias_asignados}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-semibold ${s.dias_ajuste>0?'text-emerald-600':s.dias_ajuste<0?'text-red-500':'text-slate-400'}`}>
                          {s.dias_ajuste>0?'+':''}{s.dias_ajuste}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-amber-600 dark:text-amber-400 font-semibold">{s.dias_usados}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold text-base ${disp>5?'text-emerald-600 dark:text-emerald-400':disp>0?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400'}`}>{disp}</span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex gap-1.5">
                          <button onClick={() => abrirAjusteUno(s)} className="btn-secondary btn-sm text-xs">Ajustar</button>
                          <button onClick={() => setModalHistorial(s)} className="btn-secondary btn-sm text-xs">Historial</button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Cambios de turno ──────────────────────────────────────────
function CambiosTurno({ personal }) {
  const [cambios, setCambios]   = useState([])
  const [departs, setDeparts]   = useState([])
  const [modalNuevo, setModalNuevo] = useState(false)
  const [form, setForm]         = useState({ empleado_a:'', empleado_b:'', fecha:'', motivo:'' })
  const [saving, setSaving]     = useState(false)
  const [error, setError]       = useState('')

  useEffect(() => {
    api.get('/cambios-turno').then(r => setCambios(r.data))
    api.get('/departamentos').then(r => setDeparts(r.data.filter(d => d.id !== 4)))
  }, [])

  const cargar = () => api.get('/cambios-turno').then(r => setCambios(r.data))

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))

  const guardar = async () => {
    if (!form.empleado_a || !form.empleado_b || !form.fecha || !form.motivo)
      return setError('Todos los campos son obligatorios')
    if (form.empleado_a === form.empleado_b) return setError('Deben ser empleados diferentes')
    setSaving(true); setError('')
    try {
      const fd = new FormData()
      Object.entries(form).forEach(([k,v]) => { if(v) fd.append(k,v) })
      await api.post('/cambios-turno', fd, { headers:{'Content-Type':'multipart/form-data'} })
      setModalNuevo(false); setForm({ empleado_a:'', empleado_b:'', fecha:'', motivo:'' }); cargar()
    } catch(e) { setError(e.response?.data?.error || 'Error') }
    finally { setSaving(false) }
  }

  const aprobar = async (id, estado) => {
    const nota = estado === 'rechazado' ? await askText('Motivo del rechazo (opcional):') : null
    await api.put(`/cambios-turno/${id}/estado`, { estado, nota_admin: nota })
    cargar()
  }

  const eliminar = async id => {
    if (!(await askConfirm('¿Eliminar esta solicitud de cambio de turno?'))) return
    try { await api.delete(`/cambios-turno/${id}`); cargar() }
    catch(e) { notify(e.response?.data?.error || 'No se pudo eliminar') }
  }

  return (
    <div>
      {modalNuevo && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">Solicitar cambio de turno</h3>
            <div className="space-y-3">
              <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-xl p-3 text-xs text-blue-700 dark:text-blue-400">
                <HslInfo className="hsl-inline-icon" aria-hidden="true" focusable="false"/> El departamento se detecta automáticamente. Ambos empleados deben pertenecer al mismo departamento.
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label">Empleado A *</label>
                  <select className="input" value={form.empleado_a} onChange={e => set('empleado_a', e.target.value)}>
                    <option value="">Seleccionar...</option>
                    {personal.map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </div>
                <div>
                  <label className="label">Empleado B *</label>
                  <select className="input" value={form.empleado_b} onChange={e => set('empleado_b', e.target.value)}>
                    <option value="">Seleccionar...</option>
                    {personal.filter(p => p.id !== parseInt(form.empleado_a)).map(p => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="label">Fecha del cambio *</label>
                <input className="input" type="date" value={form.fecha} onChange={e => set('fecha', e.target.value)}/>
              </div>
              <div>
                <label className="label">Motivo *</label>
                <textarea className="input resize-none" rows={2} value={form.motivo} onChange={e => set('motivo', e.target.value)} placeholder="Motivo del cambio de turno..."/>
              </div>
              {error && <div className="text-red-500 text-sm">{error}</div>}
            </div>
            <div className="flex gap-2 mt-4">
              <button onClick={() => setModalNuevo(false)} className="btn-secondary btn-sm flex-1">Cancelar</button>
              <button onClick={guardar} disabled={saving} className="btn-primary btn-sm flex-1">{saving?'Guardando...':'Solicitar'}</button>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center justify-between mb-4">
        <h2 className="font-semibold text-slate-700 dark:text-slate-200">Cambios de turno</h2>
        <button onClick={() => setModalNuevo(true)} className="btn-primary btn-sm flex items-center gap-2">
          <Plus size={14}/> Nuevo cambio
        </button>
      </div>

      {!cambios.length ? (
        <div className="card p-8 text-center text-slate-400 text-sm">No hay solicitudes de cambio de turno</div>
      ) : (
        <div className="card overflow-hidden">
          <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
            {cambios.map(ct => {
              const est = ESTADOS[ct.estado]
              return (
                <div key={ct.id} className="p-4 hover:bg-slate-50 dark:hover:bg-slate-700/30">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-semibold text-slate-800 dark:text-white text-sm">{ct.empleado_a_nombre}</span>
                        <ArrowLeftRight size={14} className="text-slate-400"/>
                        <span className="font-semibold text-slate-800 dark:text-white text-sm">{ct.empleado_b_nombre}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${est.color}`}>{est.label}</span>
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        <HslCalendarDays className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {new Date(ct.fecha+'T12:00:00').toLocaleDateString('es-HN')} · {ct.departamento_nombre}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        A: {ct.turno_a_original}→{ct.turno_a_efectivo} · B: {ct.turno_b_original}→{ct.turno_b_efectivo}
                      </div>
                      {ct.motivo && <div className="text-xs text-slate-400 italic mt-0.5">"{ct.motivo}"</div>}
                    </div>
                    {ct.estado === 'pendiente' && (
                      <div className="flex gap-2 shrink-0">
                        <button onClick={() => aprobar(ct.id,'aprobado')} className="btn-sm bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 text-xs">✓ Aprobar</button>
                        <button onClick={() => aprobar(ct.id,'rechazado')} className="btn-danger btn-sm text-xs">✕ Rechazar</button>
                        <button onClick={() => eliminar(ct.id)} className="btn-secondary btn-sm text-xs" title="Eliminar solicitud"><Trash2 size={13}/></button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}

// ── Componente principal ──────────────────────────────────────
export default function Ausentismo() {
  const { user } = useAuth()
  const [tab, setTab]         = useState('dashboard')
  const [registros, setRegistros] = useState([])
  const [personal, setPersonal]   = useState([])
  const [loading, setLoading]     = useState(true)
  const [modalCrear, setModalCrear] = useState(false)
  const [modalEstado, setModalEstado] = useState(null)
  const [modalEvidencias, setModalEvidencias] = useState(null)
  const [modalEditar, setModalEditar] = useState(null)
  const [confirmEliminar, setConfirmEliminar] = useState(null)
  const [eliminando, setEliminando] = useState(false)
  const [filtros, setFiltros]     = useState({ tipo:'', estado:'', desde:'', hasta:'' })
  const [expandido, setExpandido] = useState(null)

  useEffect(() => {
    api.get('/personal').then(r => setPersonal(r.data))
    if (tab === 'registros') cargar()
  }, [tab])

  const cargar = async (silencioso = false) => {
    if (!silencioso) setLoading(true)
    try {
      const p = new URLSearchParams()
      Object.entries(filtros).forEach(([k,v]) => { if(v) p.append(k,v) })
      const r = await api.get(`/ausentismo?${p}`)
      setRegistros(r.data)
    } finally { if (!silencioso) setLoading(false) }
  }

  useLiveRefresh(['ausentismo','asistencia'], () => {
    if (tab === 'registros' && !modalCrear && !modalEstado && !modalEvidencias && !modalEditar && !confirmEliminar) return cargar(true)
  })

  const exportarExcel = async () => {
    const p = new URLSearchParams()
    Object.entries(filtros).forEach(([k,v]) => { if(v) p.append(k,v) })
    const r = await api.get(`/ausentismo/reporte/excel?${p}`, { responseType:'blob' })
    const url = URL.createObjectURL(new Blob([r.data]))
    const a = document.createElement('a'); a.href=url
    a.download=`ausentismo_${hoyLocal()}.xlsx`
    a.click(); URL.revokeObjectURL(url)
  }

  const TABS = [
    { key:'dashboard', label:'Dashboard',   Icon: BarChart3 },
    { key:'registros', label:'Registros',   Icon: FileText },
    { key:'calendario',label:'Calendario',  Icon: CalendarDays },
    { key:'vacaciones',label:'Vacaciones',  Icon: Wallet },
    { key:'cambios',   label:'Cambios turno',Icon: ArrowLeftRight },
  ]

  return (
    <div>
      <PageHeader icon={HeaderIcon} title="Ausentismo" eyebrow="Gestión del personal" className="mb-6"><ModuleReportButton type="ausentismo"/>{tab === 'registros' && (
          <div className="flex gap-2">
            <button onClick={exportarExcel} className="btn-secondary btn-sm flex items-center gap-2"><FileText size={14}/> Excel</button>
            <button onClick={() => setModalCrear(true)} className="btn-primary btn-sm flex items-center gap-2"><Plus size={14}/> Registrar</button>
          </div>
        )}</PageHeader>

      <div className="mb-4 p-3 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/30 text-sm text-blue-900 dark:text-blue-200">
        Las vacaciones e incapacidades indicadas en Excel se comparan con este módulo; una diferencia exige revisión, sin cambios automáticos.
        <Link className="ml-2 font-semibold underline" to="/roles-turnos">Revisar roles mensuales</Link>
      </div>
      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl overflow-x-auto">
        {TABS.map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${tab===t.key?'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 shadow-sm':'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'}`}>
            <t.Icon size={14}/> {t.label}
          </button>
        ))}
      </div>

      {modalCrear && <ModalCrear personal={personal} onClose={() => setModalCrear(false)} onDone={() => { setModalCrear(false); if(tab==='registros') cargar() }}/>}
      {modalEstado && <ModalEstado registro={modalEstado} onClose={() => setModalEstado(null)} onDone={() => { setModalEstado(null); cargar() }}/>}
      {modalEvidencias && <ModalEvidencias registro={modalEvidencias} onClose={() => setModalEvidencias(null)}/>}
      {modalEditar && <ModalCrear personal={personal} registro={modalEditar} onClose={() => setModalEditar(null)} onDone={() => { setModalEditar(null); cargar() }}/>}
      {confirmEliminar && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar este registro?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              {confirmEliminar.estado === 'aprobado' && confirmEliminar.tipo === 'vacaciones'
                ? 'Los días se devolverán automáticamente al saldo de vacaciones del empleado. '
                : ''}
              Esta acción no se puede deshacer.
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmEliminar(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button
                disabled={eliminando}
                onClick={async () => {
                  setEliminando(true)
                  try { await api.delete(`/ausentismo/${confirmEliminar.id}`); setConfirmEliminar(null); cargar() }
                  catch(e) { notify(e.response?.data?.error || 'No se pudo eliminar'); }
                  finally { setEliminando(false) }
                }}
                className="btn-danger btn-sm">
                {eliminando ? 'Eliminando...' : 'Sí, eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {tab === 'dashboard'  && <DashboardAusentismo/>}
      {tab === 'calendario' && <CalendarioMensual/>}
      {tab === 'vacaciones' && <SaldoVacaciones personal={personal}/>}
      {tab === 'cambios'    && <CambiosTurno personal={personal}/>}

      {tab === 'registros' && (
        <>
          {/* Filtros */}
          <div className="card p-4 mb-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <select className="input text-sm" value={filtros.tipo} onChange={e => setFiltros(f=>({...f,tipo:e.target.value}))}>
                <option value="">Todos los tipos</option>
                {Object.entries(TIPOS).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <select className="input text-sm" value={filtros.estado} onChange={e => setFiltros(f=>({...f,estado:e.target.value}))}>
                <option value="">Todos los estados</option>
                {Object.entries(ESTADOS).map(([k,v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
              <input type="date" className="input text-sm" value={filtros.desde} onChange={e => setFiltros(f=>({...f,desde:e.target.value}))} placeholder="Desde"/>
              <input type="date" className="input text-sm" value={filtros.hasta} onChange={e => setFiltros(f=>({...f,hasta:e.target.value}))} placeholder="Hasta"/>
            </div>
            <div className="flex justify-end gap-2 mt-3">
              <button onClick={() => { setFiltros({tipo:'',estado:'',desde:'',hasta:''}); setTimeout(cargar,50) }} className="btn-secondary btn-sm">Limpiar</button>
              <button onClick={cargar} className="btn-primary btn-sm">Filtrar</button>
            </div>
          </div>

          {/* Tabla */}
          {loading ? (
            <div className="flex justify-center py-12"><div className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/></div>
          ) : !registros.length ? (
            <div className="card p-12 text-center text-slate-400 text-sm">No hay registros que coincidan</div>
          ) : (
            <div className="space-y-2">
              {registros.map(r => {
                const tipo = TIPOS[r.tipo]
                const est  = ESTADOS[r.estado]
                const just = JUST[r.justificacion]
                const abierto = expandido === r.id
                return (
                  <div key={r.id} className="card overflow-hidden">
                    <button onClick={() => setExpandido(abierto ? null : r.id)}
                      className="w-full flex items-center gap-4 p-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors text-left">
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                        {r.personal_nombre.split(' ').map(x=>x[0]).slice(0,2).join('')}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-slate-800 dark:text-white text-sm">{r.personal_nombre}</span>
                          {r.reincidencia && <span className="text-xs bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400 px-1.5 py-0.5 rounded font-bold">⚠ Reincidente x{r.num_reincidencia}</span>}
                        </div>
                        <div className="flex items-center gap-2 mt-1 flex-wrap">
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${tipo?.color}`}>{tipo?.label}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full font-medium flex items-center gap-1 ${est.color}`}><est.Icon size={10}/>{est.label}</span>
                          <span className={`text-xs font-medium ${just?.color}`}>{just?.label}</span>
                          <span className="text-xs text-slate-400">{new Date(r.fecha_inicio+'T12:00:00').toLocaleDateString('es-HN')} → {new Date(r.fecha_fin+'T12:00:00').toLocaleDateString('es-HN')}</span>
                          {r.dias_habiles > 0 && <span className="text-xs text-slate-400">{r.dias_habiles} días hábiles</span>}
                          {r.num_evidencias > 0 && (
                            <button
                              onClick={e => { e.stopPropagation(); setModalEvidencias(r) }}
                              className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1">
                              <HslPaperclip className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {r.num_evidencias} evidencia{r.num_evidencias!==1?'s':''}
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {r.estado === 'pendiente' && user?.rol === 'admin' && (
                          <button onClick={e => { e.stopPropagation(); setModalEstado(r) }} className="btn-primary btn-sm text-xs">Revisar</button>
                        )}
                        {user?.rol === 'admin' && (
                          <>
                            <button onClick={e => { e.stopPropagation(); setModalEditar(r) }} className="btn-secondary btn-sm flex items-center gap-1.5" title="Corregir">
                              <Pencil size={13}/>
                            </button>
                            <button onClick={e => { e.stopPropagation(); setConfirmEliminar(r) }} className="btn-danger btn-sm flex items-center gap-1.5" title="Eliminar">
                              <Trash2 size={13}/>
                            </button>
                          </>
                        )}
                        {abierto ? <ChevronUp size={16} className="text-slate-400"/> : <ChevronDown size={16} className="text-slate-400"/>}
                      </div>
                    </button>
                    {abierto && (
                      <div className="border-t border-slate-100 dark:border-slate-700 p-4 bg-slate-50/50 dark:bg-slate-800/30 space-y-2 text-sm">
                        {r.motivo    && <p className="text-slate-600 dark:text-slate-300"><strong>Motivo:</strong> {r.motivo}</p>}
                        {r.impacto   && <p className="text-slate-600 dark:text-slate-300"><strong>Impacto operativo:</strong> {r.impacto}</p>}
                        {r.cubierto_nombre && <p className="text-slate-600 dark:text-slate-300"><strong>Cubierto por:</strong> {r.cubierto_nombre}</p>}
                        {r.nota_admin && <p className="text-slate-600 dark:text-slate-300"><strong>Nota admin:</strong> {r.nota_admin}</p>}
                        <p className="text-xs text-slate-400">Registrado por: {r.registrado_nombre} · {new Date(r.creado).toLocaleString('es-HN')}</p>
                        {r.aprobado_nombre && <p className="text-xs text-slate-400">Aprobado por: {r.aprobado_nombre} · {new Date(r.fecha_aprobacion).toLocaleString('es-HN')}</p>}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}
    </div>
  )
}
