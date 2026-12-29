import { KeyRound as HslKeyRound, AlertTriangle as HslAlertTriangle, MapPin as HslMapPin } from 'lucide-react'
import { Users as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { notify } from '../components/Feedback'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { formatoIdentidad, soloDigitos } from '../lib/validacionCampos'
import { useAuth } from '../context/AuthContext'
import { UserPlus, Pencil, Trash2, KeyRound, MapPin, Plus, X, Search, Save, Mail, Smartphone, Building2, CalendarDays, ShieldCheck } from 'lucide-react'

const SOLO_LETRAS = /^[\p{L}]+(?: [\p{L}]+)*$/u
const SERVICIOS = [['limpieza','Limpieza'],['cocina','Cocina'],['lavanderia','Lavandería'],['sastreria','Sastrería']]

function ModalAsignaciones({ persona, onClose }) {
  const [asignaciones, setAsignaciones] = useState([])
  const [nueva, setNueva] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => { cargar() }, [])
  const cargar = () => api.get(`/personal/${persona.id}/asignaciones`).then(r=>setAsignaciones(r.data))

  const agregar = async () => {
    if (!nueva.trim()) return
    setLoading(true)
    await api.post(`/personal/${persona.id}/asignaciones`, { zona: nueva.trim() })
    setNueva(''); await cargar(); setLoading(false)
  }
  const eliminar = async id => { await api.delete(`/asignaciones/${id}`); cargar() }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-6 w-full max-w-md shadow-2xl">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">Asignaciones</h3>
            <p className="text-sm text-slate-400 mt-0.5">{persona.nombre}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl">✕</button>
        </div>
        <div className="space-y-2 mb-4 max-h-52 overflow-y-auto">
          {!asignaciones.length && <div className="text-center py-4 text-slate-400 text-sm bg-slate-50 dark:bg-slate-700/50 rounded-lg">Sin asignaciones. Agrega una abajo.</div>}
          {asignaciones.map(a => (
            <div key={a.id} className="flex items-center gap-3 px-3 py-2.5 bg-slate-50 dark:bg-slate-700/50 rounded-lg group">
              <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0"/>
              <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{a.zona}</span>
              <button onClick={()=>eliminar(a.id)} className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all">✕</button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input className="input flex-1" placeholder="Ingresar nombre de sede" value={nueva}
            onChange={e=>setNueva(e.target.value)} onKeyDown={e=>e.key==='Enter'&&agregar()}/>
          <button onClick={agregar} disabled={loading||!nueva.trim()} className="btn-primary btn-sm shrink-0">
            {loading?'...':'+ Agregar'}
          </button>
        </div>
        <div className="flex justify-end mt-5">
          <button onClick={onClose} className="btn-secondary btn-sm">Cerrar</button>
        </div>
      </div>
    </div>
  )
}

export default function Personal() {
  const { user } = useAuth()
  const [personal, setPersonal]     = useState([])
  const [sedes, setSedes]           = useState([])
  const [departs, setDeparts]       = useState([])
  const [asignMap, setAsignMap]     = useState({})
  const [modal, setModal]           = useState(false)
  const [modalAsign, setModalAsign] = useState(null)
  const [modalPin, setModalPin]     = useState(null)
  const [pinVal, setPinVal]         = useState('')
  const [pinError, setPinError]     = useState('')
  const [pinOk, setPinOk]           = useState(false)
  const [form, setForm]             = useState({})
  const [editId, setEditId]         = useState(null)
  const [search, setSearch]         = useState('')
  const [sedeId, setSedeId]         = useState('')
  const [confirmId, setConfirmId]   = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [errorForm, setErrorForm] = useState('')

  useEffect(() => {
    if (user?.rol==='admin') api.get('/sedes').then(r=>setSedes(r.data))
    api.get('/departamentos').then(r=>setDeparts(r.data))
  }, [])
  useEffect(() => { cargar() }, [sedeId])

  const cargar = async () => {
    const p = new URLSearchParams()
    if (sedeId) p.append('sede_id', sedeId)
    const r = await api.get(`/personal?${p}`)
    setPersonal(r.data)
    // Una sola consulta agrupada evita N solicitudes simultáneas en catálogos extensos.
    const a = await api.get(`/personal/asignaciones-resumen?${p}`)
    const map = {}
    for(const row of a.data){(map[row.personal_id] ||= []).push(row)}
    setAsignMap(map)
  }

  const abrirNuevo = () => { setErrorForm('');setForm({sede_id:user?.sede_id||'', departamento_id:'', fecha_ingreso:'', servicio:'limpieza',nombre:'',identidad:'',correo:'',celular:'',rtn:''});setEditId(null);setModal(true) }
  const abrirEditar = p => {setErrorForm('');setForm({nombre:p.nombre,sede_id:p.sede_id,departamento_id:p.departamento_id||'',fecha_ingreso:p.fecha_ingreso?String(p.fecha_ingreso).slice(0,10):'',servicio:p.servicio||'limpieza', identidad:p.identidad||'',correo:p.correo||'',celular:p.celular||'',rtn:p.rtn||''});setEditId(p.id);setModal(true)}

  const guardar = async () => {
    const error = !form.nombre?.trim() || !SOLO_LETRAS.test(form.nombre.trim()) ? 'Ingresá un nombre completo válido.'
      : !/^\d{13}$/.test(form.identidad||'') ? 'La identidad debe contener 13 dígitos (se muestra con guiones).'
      : form.correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.correo.trim()) ? 'Revisá el correo electrónico.'
      : form.celular && !/^\d{8}$/.test(form.celular) ? 'El celular debe contener 8 dígitos.'
      : form.rtn && !/^\d{14}$/.test(form.rtn) ? 'El RTN debe contener 14 dígitos.'
      : !form.servicio ? 'Seleccioná el servicio del trabajador.'
      : user?.rol==='admin' && !form.sede_id ? 'Seleccioná una sede.' : ''
    if(error){setErrorForm(error);return}
    setGuardando(true);setErrorForm('')
    try {
      const body={...form,nombre:form.nombre.trim(),correo:form.correo?.trim().toLowerCase()||null,
        departamento_id:form.departamento_id||null,sede_id:form.sede_id||user?.sede_id,
        fecha_ingreso:form.fecha_ingreso||null}
      if(editId)await api.put(`/personal/${editId}`,body)
      else await api.post('/personal',body)
      setModal(false)
      notify(editId?'Ficha del trabajador actualizada.':'Trabajador registrado correctamente.','success')
      await cargar()
    }catch(e){setErrorForm(e.response?.data?.error||'No se pudo guardar el trabajador. Revisá los datos e intentá nuevamente.')}
    finally{setGuardando(false)}
  }

  const eliminar = async id => { await api.delete(`/personal/${id}`); setConfirmId(null); cargar() }
  const turnoClr = t => t==='Mañana'?'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400':t==='Tarde'?'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400':'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400'
  const filtrados = personal.filter(p => p.nombre.toLowerCase().includes(search.toLowerCase()) || (asignMap[p.id]||[]).some(a=>a.zona.toLowerCase().includes(search.toLowerCase())))

  const guardarPin = async () => {
    if (!pinVal || !/^\d+$/.test(pinVal)) return setPinError('El PIN solo debe contener números')
    if (pinVal.length < 4) return setPinError('El PIN debe tener al menos 4 dígitos')
    try {
      await api.post(`/personal/${modalPin.id}/pin`, { pin: pinVal })
      setPinOk(true); setPinError('')
      await cargar()
      setTimeout(() => { setModalPin(null); setPinVal(''); setPinOk(false) }, 1200)
    } catch(e) { setPinError(e.response?.data?.error || 'Error al guardar PIN') }
  }

  const quitarPin = async () => {
    await api.delete(`/personal/${modalPin.id}/pin`)
    await cargar()
    setModalPin(null); setPinVal(''); setPinOk(false)
  }

  return (
    <div>
      {/* Modal PIN */}
      {modalPin && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-slate-800 dark:text-white"><HslKeyRound className="hsl-inline-icon" aria-hidden="true" focusable="false"/> PIN de acceso</h3>
              <button onClick={() => { setModalPin(null); setPinVal(''); setPinError(''); setPinOk(false) }} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
            </div>
            <div className="flex items-center gap-3 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-xl mb-5">
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                {modalPin.nombre.split(' ').map(x=>x[0]).slice(0,2).join('')}
              </div>
              <span className="font-medium text-slate-700 dark:text-slate-200">{modalPin.nombre}</span>
              {modalPin.pin_hash && <span className="ml-auto text-xs bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400 px-2 py-0.5 rounded-full font-medium">PIN activo</span>}
            </div>
            <div className="mb-4">
              <label className="label">PIN de 4 dígitos</label>
              <input
                className="input text-center text-2xl tracking-widest font-bold"
                type="password"
                inputMode="numeric"
                value={pinVal}
                onChange={e => { if (/^\d*$/.test(e.target.value)) { setPinVal(e.target.value); setPinError('') } }}
                placeholder="••••••"
                autoFocus
              />
              <p className="text-xs text-slate-400 text-center mt-1">Mínimo 4 dígitos numéricos, sin límite máximo</p>
              {pinError && <p className="text-xs text-red-500 mt-1">{pinError}</p>}
              {pinOk && <p className="text-xs text-emerald-600 mt-1">✓ PIN guardado correctamente</p>}
            </div>
            <div className="flex gap-2">
              {modalPin.pin_hash && (
                <button onClick={quitarPin} className="btn-danger btn-sm flex-1">Quitar PIN</button>
              )}
              <button onClick={guardarPin} disabled={pinVal.length < 4} className="btn-primary btn-sm flex-1 disabled:opacity-50">
                {modalPin.pin_hash ? 'Cambiar PIN' : 'Asignar PIN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-5">
          <div className="card w-full max-w-2xl shadow-2xl max-h-[92vh] flex flex-col overflow-hidden" role="dialog" aria-modal="true" aria-labelledby="ficha-personal-titulo">
            <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-3"><span className="p-2.5 rounded-xl bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300"><UserPlus size={22}/></span><div><h3 id="ficha-personal-titulo" className="font-bold text-lg text-slate-900 dark:text-slate-100">{editId?'Editar trabajador':'Agregar trabajador'}</h3><p className="text-xs text-slate-500 dark:text-slate-400">Ficha personal y adscripción laboral</p></div></div>
              <button type="button" onClick={()=>setModal(false)} aria-label="Cerrar" className="rounded-lg p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"><X size={19}/></button>
            </div>
            <form id="ficha-personal-form" onSubmit={e=>{e.preventDefault();guardar()}} className="overflow-y-auto flex-1 p-5 space-y-5">
              <section className="space-y-3"><h4 className="flex items-center gap-2 font-semibold text-sm text-slate-800 dark:text-slate-100"><UserPlus size={17} className="text-blue-500"/> Datos personales</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="sm:col-span-2 space-y-1 block"><span className="label">Nombre completo *</span><input className="input w-full" autoComplete="name" required value={form.nombre||''} onChange={e=>{const valor=e.target.value;if(!/^[\p{L} ]*$/u.test(valor)){setErrorForm('En los nombres solo se permiten letras y espacios.');return}setErrorForm('');setForm(v=>({...v,nombre:valor}))}} placeholder="Ingresar nombre completo, solo letras"/></label>
                  <label className="space-y-1 block"><span className="label">Número de identidad *</span><input className="input w-full" inputMode="numeric" autoComplete="off" maxLength={15} minLength={13} required value={formatoIdentidad(form.identidad)} onChange={e=>setForm(v=>({...v,identidad:soloDigitos(e.target.value,13)}))} placeholder="0000-0000-00000"/><span className="block text-xs text-slate-500 dark:text-slate-400">Único por trabajador</span></label>
                  <label className="space-y-1 block"><span className="label">RTN</span><input className="input w-full" inputMode="numeric" maxLength={14} value={form.rtn||''} onChange={e=>setForm(v=>({...v,rtn:e.target.value.replace(/\D/g,'').slice(0,14)}))} placeholder="14 dígitos (opcional)"/></label>
                  <label className="space-y-1 block"><span className="label flex items-center gap-1"><Mail size={14}/> Correo electrónico</span><input className="input w-full" type="email" autoComplete="email" maxLength={254} value={form.correo||''} onChange={e=>setForm(v=>({...v,correo:e.target.value}))} placeholder="Correo (opcional)"/></label>
                  <label className="space-y-1 block"><span className="label flex items-center gap-1"><Smartphone size={14}/> Celular</span><input className="input w-full" type="tel" inputMode="numeric" maxLength={8} value={form.celular||''} onChange={e=>setForm(v=>({...v,celular:e.target.value.replace(/\D/g,'').slice(0,8)}))} placeholder="8 dígitos (opcional)"/></label>
                </div>
              </section>
              <section className="space-y-3 border-t border-slate-200 dark:border-slate-700 pt-4"><h4 className="flex items-center gap-2 font-semibold text-sm text-slate-800 dark:text-slate-100"><Building2 size={17} className="text-blue-500"/> Datos laborales</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="space-y-1 block"><span className="label">Servicio *</span><select required className="input w-full" value={form.servicio||''} onChange={e=>setForm(v=>({...v,servicio:e.target.value}))}><option value="">Seleccionar servicio</option>{SERVICIOS.map(([key,nombre])=><option key={key} value={key}>{nombre}</option>)}</select></label>
                  <label className="space-y-1 block"><span className="label">Departamento</span><select className="input w-full" value={form.departamento_id||''} onChange={e=>setForm(v=>({...v,departamento_id:e.target.value||null}))}><option value="">Sin departamento asignado</option>{departs.map(d=><option key={d.id} value={d.id}>{d.nombre}</option>)}</select></label>
                  <label className="space-y-1 block"><span className="label flex items-center gap-1"><CalendarDays size={14}/> Fecha de ingreso</span><input className="input w-full" type="date" value={form.fecha_ingreso||''} onChange={e=>setForm(v=>({...v,fecha_ingreso:e.target.value}))}/><span className="block text-xs text-slate-500 dark:text-slate-400">Para el cálculo de antigüedad y vacaciones</span></label>
                  {user?.rol==='admin'&&<label className="space-y-1 block"><span className="label">Sede *</span><select required className="input w-full" value={form.sede_id||''} onChange={e=>setForm(v=>({...v,sede_id:e.target.value}))}><option value="">Seleccionar sede</option>{sedes.map(x=><option key={x.id} value={x.id}>{x.nombre}</option>)}</select></label>}
                </div>
              </section>
              {errorForm&&<div role="alert" className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-900/25 text-red-800 dark:text-red-200 p-3 text-sm">{errorForm}</div>}
            </form>
            <div className="flex justify-end gap-2 p-4 border-t border-slate-200 dark:border-slate-700"><button type="button" onClick={()=>setModal(false)} className="btn-secondary btn-sm flex items-center gap-2"><X size={15}/> Cancelar</button><button type="submit" form="ficha-personal-form" disabled={guardando} className="btn-primary btn-sm flex items-center gap-2"><Save size={15}/> {guardando?'Guardando...':'Guardar trabajador'}</button></div>
          </div>
        </div>
      )}

      {modalAsign && <ModalAsignaciones persona={modalAsign} onClose={()=>{ setModalAsign(null); cargar() }}/>}

      {confirmId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar trabajador?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">Se eliminarán también sus asignaciones y registros.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmId(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={()=>eliminar(confirmId)} className="btn-danger btn-sm">Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Personal" eyebrow="Gestión del personal" className="mb-6" meta={<> <p className="text-slate-500 dark:text-slate-400 text-sm mt-0.5">{personal.length} trabajadores registrados</p> </>}><button onClick={abrirNuevo} className="btn-primary btn-sm flex items-center gap-2 hover:scale-105 transition-transform">
          <UserPlus size={15} strokeWidth={2}/> Agregar trabajador
        </button></PageHeader>

      <div className="flex gap-3 mb-5 flex-wrap">
        <input className="input flex-1 min-w-48" placeholder="Buscar por nombre o asignación..." value={search} onChange={e=>setSearch(e.target.value)}/>
        {user?.rol==='admin' && sedes.length>0 && (
          <select className="input max-w-xs" value={sedeId} onChange={e=>setSedeId(e.target.value)}>
            <option value="">Todas las sedes</option>
            {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        )}
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
          {filtrados.map(p => {
            const asigns = asignMap[p.id] || []
            return (
              <div key={p.id} className="flex items-start gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0 mt-0.5">
                  {p.nombre.split(' ').map(x=>x[0]).slice(0,2).join('')}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-sm text-slate-800 dark:text-white">{p.nombre}</span>
                    <span className="text-xs bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded-full">
                      {SERVICIOS.find(s=>s[0]===p.servicio)?.[1]||'Sin servicio'} · {p.departamento_nombre || 'Sin departamento'}
                    </span>
                    {user?.rol==='admin' && <span className="text-xs text-slate-400">{p.sede_nombre}</span>}
                    {p.fecha_ingreso
                      ? <span className="text-xs text-slate-400">Ingreso: {new Date(p.fecha_ingreso+'T12:00:00').toLocaleDateString('es-HN')}</span>
                      : <span className="text-xs text-amber-600 dark:text-amber-400">⚠ Sin fecha de ingreso</span>}
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {asigns.map(a => (
                      <span key={a.id} className="inline-flex items-center gap-1 text-xs bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 px-2 py-0.5 rounded-full border border-blue-100 dark:border-blue-800/50">
                        <HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {a.zona}
                      </span>
                    ))}
                    {!asigns.length && <span className="text-xs text-slate-400 italic">Sin asignaciones</span>}
                    <button onClick={()=>setModalAsign(p)}
                      className="inline-flex items-center gap-1 text-xs bg-slate-100 dark:bg-slate-700 text-slate-500 dark:text-slate-400 hover:bg-blue-50 dark:hover:bg-blue-900/30 hover:text-blue-600 dark:hover:text-blue-400 px-2 py-0.5 rounded-full border border-slate-200 dark:border-slate-600 transition-colors">
                      + Asignación
                    </button>
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button onClick={()=>abrirEditar(p)} className="btn-secondary btn-sm flex items-center gap-1.5 hover:scale-105 transition-transform">
                    <Pencil size={13} strokeWidth={2}/> Editar
                  </button>
                  <button onClick={()=>setModalPin(p)}
                    className={`btn-sm flex items-center gap-1.5 hover:scale-105 transition-transform ${p.pin_hash ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100' : 'btn-secondary'}`}>
                    <KeyRound size={13} strokeWidth={2}/> PIN
                  </button>
                  <button onClick={()=>setConfirmId(p.id)} className="btn-danger btn-sm flex items-center gap-1.5 hover:scale-105 transition-transform">
                    <Trash2 size={13} strokeWidth={2}/>
                  </button>
                </div>
              </div>
            )
          })}
          {!filtrados.length && <div className="py-12 text-center text-slate-400 text-sm">No hay personal registrado</div>}
        </div>
      </div>
    </div>
  )
}
