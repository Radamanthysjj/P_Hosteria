import { CheckCircle as HslCheckCircle, EyeOff as HslEyeOff, Eye as HslEye } from 'lucide-react'
import { KeyRound as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import AvatarPerfil from '../components/AvatarPerfil'
import { Camera } from 'lucide-react'
import { ShieldAlert, Unlock, RefreshCw, ShieldCheck, Eye, Pencil } from 'lucide-react'

const SOLO_LETRAS = /^[\p{L}]+(?: [\p{L}]+)*$/u

const ROL_LABEL = {
  admin: 'Administrador general', jefe_hosteria: 'Jefe de Hostería',
  responsable_modulo: 'Responsable de módulo', supervisor: 'Supervisor',
  digitador: 'Digitador', auditoria: 'Consulta / Auditoría'
}

function CuentasBloqueadas() {
  const [bloqueadas, setBloqueadas] = useState([])
  const [loading, setLoading]       = useState(true)

  const cargar = async () => {
    setLoading(true)
    try {
      const r = await api.get('/auth/cuentas-bloqueadas')
      setBloqueadas(r.data)
    } catch(e) { console.error(e) }
    finally { setLoading(false) }
  }

  useEffect(() => { cargar() }, [])

  const desbloquear = async (email) => {
    await api.delete(`/auth/desbloquear-manual/${encodeURIComponent(email)}`)
    cargar()
  }

  const fmt = iso => new Date(iso).toLocaleTimeString('es-HN', { hour:'2-digit', minute:'2-digit' })

  if (loading && !bloqueadas.length) return <div className="card p-4 mb-5 min-h-14 text-sm text-slate-600 dark:text-slate-300" role="status">Consultando cuentas bloqueadas…</div>
  if (!bloqueadas.length) return (
    <div className="bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/50 rounded-xl p-4 mb-5 flex items-center gap-3">
      <ShieldAlert size={18} className="text-emerald-600 dark:text-emerald-400 shrink-0"/>
      <span className="text-emerald-700 dark:text-emerald-400 text-sm font-medium">No hay cuentas bloqueadas en este momento</span>
      <button onClick={cargar} disabled={loading} aria-label="Actualizar cuentas bloqueadas" className="ml-auto text-emerald-600 hover:text-emerald-800 transition-colors">
        <RefreshCw size={15}/>
      </button>
    </div>
  )

  return (
    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 rounded-xl p-4 mb-5">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <ShieldAlert size={18} className="text-red-500 icon-pulse shrink-0"/>
          <span className="text-red-700 dark:text-red-400 font-semibold text-sm">
            {bloqueadas.length} cuenta{bloqueadas.length!==1?'s':''} bloqueada{bloqueadas.length!==1?'s':''}
          </span>
        </div>
        <button onClick={cargar} disabled={loading} aria-label="Actualizar cuentas bloqueadas" className="text-red-400 hover:text-red-600 transition-colors">
          <RefreshCw size={15}/>
        </button>
      </div>
      <div className="space-y-2">
        {bloqueadas.map(b => (
          <div key={b.email} className="flex items-center gap-3 bg-white dark:bg-slate-800 rounded-xl p-3 border border-red-100 dark:border-red-900/40">
            <div className="w-8 h-8 rounded-full bg-red-100 dark:bg-red-900/40 flex items-center justify-center shrink-0">
              <ShieldAlert size={14} className="text-red-500"/>
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-slate-700 dark:text-slate-200 text-sm truncate">{b.nombre || b.email}</div>
              <div className="text-xs text-slate-400 truncate">{b.email} · {b.intentos} intentos · último a las {fmt(b.ultimo_intento)} · IP: {b.ultima_ip}</div>
            </div>
            <button onClick={() => desbloquear(b.email)}
              className="flex items-center gap-1.5 btn-secondary btn-sm text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 shrink-0">
              <Unlock size={13} strokeWidth={2}/> Desbloquear
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}

function PasswordIndicator({ password }) {
  if (!password) return null
  const checks = [
    { ok: password.length >= 8 && password.length <= 20, label: '8-20 caracteres' },
    { ok: /[A-Z]/.test(password), label: 'Mayúscula' },
    { ok: /[a-z]/.test(password), label: 'Minúscula' },
    { ok: /[0-9]/.test(password), label: 'Número' },
    { ok: /[^A-Za-z0-9]/.test(password), label: 'Símbolo' },
  ]
  const score = checks.filter(c=>c.ok).length
  const color = score<=2?'bg-red-500':score<=3?'bg-amber-500':score===4?'bg-blue-500':'bg-emerald-500'
  const label = score<=2?'Débil':score<=3?'Regular':score===4?'Buena':'Fuerte'
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center gap-2">
        <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-600 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${color}`} style={{width:`${score*20}%`}}/>
        </div>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {checks.map(c=>(
          <span key={c.label} className={`text-xs px-2 py-0.5 rounded-full ${c.ok?'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400':'bg-slate-100 text-slate-400 dark:bg-slate-700 dark:text-slate-500'}`}>
            {c.ok?'✓':'○'} {c.label}
          </span>
        ))}
      </div>
    </div>
  )
}

export default function Usuarios() {
  const [usuarios, setUsuarios] = useState([])
  const [catalogoRoles,setCatalogoRoles]=useState([])
  const [fotoVersion,setFotoVersion]=useState(0)
  const [sedes, setSedes]       = useState([])
  const [modal, setModal]       = useState(false)
  const [form, setForm]         = useState({})
  const [error, setError]       = useState('')
  const [showPass, setShowPass] = useState(false)
  const [modalPermisos, setModalPermisos] = useState(null)

  useEffect(() => { cargar(); api.get('/sedes').then(r=>setSedes(r.data)); api.get('/roles-permisos').then(r=>setCatalogoRoles([{id:'admin',nombre:'Administrador general',activo:true},...r.data.roles])).catch(()=>{}) }, [])
  const cargar = () => api.get('/usuarios').then(r=>setUsuarios(r.data))

  const abrirNuevo  = () => { setForm({ rol:'supervisor' }); setError(''); setShowPass(false); setModal(true) }
  const abrirEditar = u => { setForm({...u, password:''}); setError(''); setShowPass(false); setModal(true) }

  const guardar = async () => {
    if (!SOLO_LETRAS.test(String(form.nombre||'').trim())) return setError('El nombre solo puede contener letras y espacios.')
    if (!form.email) return setError('El correo electrónico es obligatorio')
    if (!form.id&&!form.password)  return setError('La contraseña es obligatoria')
    try {
      if (form.id) await api.put(`/usuarios/${form.id}`, form)
      else await api.post('/usuarios', form)
      setModal(false); cargar()
    } catch(e) { setError(e.response?.data?.error||'Error al guardar') }
  }

  const cambiarFoto=async(u,file)=>{if(!file)return;try{const fd=new FormData();fd.append('foto',file);fd.append('destino_tipo','usuario');fd.append('destino_id',String(u.id));await api.post('/perfil/foto',fd);setFotoVersion(Date.now());setError('')}catch(e){setError(e.response?.data?.error||'No se pudo actualizar la fotografía.')}}

  const toggleActivo = async u => { await api.put(`/usuarios/${u.id}`, {...u, activo:!u.activo}); cargar() }

  return (
    <div>
      {modal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto">
            <h3 className="font-bold text-slate-800 dark:text-white mb-5">{form.id?'Editar usuario':'Crear usuario'}</h3>
            <div className="space-y-4">
              <div><label className="label">Nombre completo *</label>
                <input className="input" value={form.nombre||''} onChange={e=>{if(!/^[\p{L} ]*$/u.test(e.target.value)){setError('Solo se permiten letras y espacios en el nombre.');return}setError('');setForm({...form,nombre:e.target.value})}}/></div>
              <div><label className="label">Correo electrónico *</label>
                <input className="input" type="email" value={form.email||''} onChange={e=>setForm({...form,email:e.target.value})}/></div>
              <div>
                <label className="label">{form.id?'Nueva contraseña (vacío = no cambiar)':'Contraseña *'}</label>
                <div className="relative">
                  <input className="input pr-10" type={showPass?'text':'password'} value={form.password||''}
                    onChange={e=>setForm({...form,password:e.target.value})} maxLength={20}
                    placeholder="Mín. 8 · Máx. 20 · Mayús. · Núm. · Símbolo"/>
                  <button type="button" onClick={()=>setShowPass(s=>!s)} aria-label={showPass?"Ocultar contraseña":"Mostrar contraseña"} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 text-lg">
                    {showPass?<HslEyeOff className="hsl-inline-icon" aria-hidden="true" focusable="false"/>:<HslEye className="hsl-inline-icon" aria-hidden="true" focusable="false"/>}
                  </button>
                </div>
                <PasswordIndicator password={form.password}/>
              </div>
              <div><label className="label">Rol *</label>
                <select className="input" value={form.rol||'supervisor'} onChange={e=>setForm({...form,rol:e.target.value})}>
                  {catalogoRoles.filter(r=>r.activo||r.id===form.rol).map(r=><option key={r.id} value={r.id}>{r.nombre}{!r.activo?' (inactivo)':''}</option>)}
                </select></div>
              <div><label className="label">Sede asignada</label>
                <select className="input" value={form.sede_id||''} onChange={e=>setForm({...form,sede_id:e.target.value?parseInt(e.target.value):null})}>
                  <option value="">Sin sede (acceso global)</option>
                  {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
                </select></div>
              {error && <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-sm p-3 rounded-lg border border-red-200 dark:border-red-800">{error}</div>}
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={()=>setModal(false)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={guardar} className="btn-primary btn-sm">Guardar</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Usuarios del sistema" eyebrow="Administración" className="mb-6"><button onClick={abrirNuevo} className="btn-primary btn-sm">+ Crear usuario</button></PageHeader>

      {/* Cuentas bloqueadas */}
      <CuentasBloqueadas/>

      <div className="card overflow-hidden">
        <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
          {usuarios.map(u=>(
            <div key={u.id} className="flex items-center gap-4 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
              <AvatarPerfil key={`${u.id}-${fotoVersion}`} user={u} version={fotoVersion} size={42} estado={u.activo?'activo':'desconectado'}/>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-sm text-slate-800 dark:text-white">{u.nombre}</span>
                  {!u.activo&&<span className="text-xs text-red-400 bg-red-50 dark:bg-red-900/30 px-2 py-0.5 rounded-full">Inactivo</span>}
                </div>
                <div className="text-xs text-slate-400 mt-0.5">{u.email} · {u.sede_nombre||'Todas las sedes'}</div>
              </div>
              <span className={u.rol==='admin'||u.rol==='jefe_hosteria'?'badge-blue':'badge-green'}>{ROL_LABEL[u.rol] || u.rol}</span>
              <div className="flex gap-2 shrink-0 flex-wrap">
                <label title="Cambiar fotografía" className="btn-secondary btn-sm flex items-center gap-1 cursor-pointer"><Camera size={14}/> Foto<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={e=>{cambiarFoto(u,e.target.files?.[0]);e.target.value=''}}/></label>
                <button onClick={()=>abrirEditar(u)} className="btn-secondary btn-sm">Editar</button>
                {!['admin','jefe_hosteria'].includes(u.rol) && (
                  <button onClick={()=>setModalPermisos(u)} className="btn-secondary btn-sm flex items-center gap-1.5">
                    <ShieldCheck size={13}/> Permisos
                  </button>
                )}
                <button onClick={()=>toggleActivo(u)} className={`btn-sm ${u.activo?'btn-danger':'btn-secondary'}`}>
                  {u.activo?'Desactivar':'Activar'}
                </button>
              </div>
            </div>
          ))}
          {!usuarios.length&&<div className="py-12 text-center text-slate-400 text-sm">No hay usuarios</div>}
        </div>
      </div>
      {modalPermisos && <ModalPermisos usuario={modalPermisos} onClose={()=>setModalPermisos(null)}/>}
    </div>
  )
}

function ModalPermisos({ usuario, onClose }) {
  const [modulos, setModulos] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving]   = useState(false)
  const [guardado, setGuardado] = useState(false)

  useEffect(() => {
    api.get(`/usuarios/${usuario.id}/permisos`).then(r => setModulos(r.data)).finally(()=>setLoading(false))
  }, [usuario.id])

  const toggle = (modulo, campo) => {
    setModulos(ms => ms.map(m => {
      if (m.modulo !== modulo) return m
      const actualizado = { ...m, [campo]: !m[campo] }
      // Si se quita "ver", tampoco tiene sentido dejar "editar" prendido.
      if (campo === 'puede_ver' && !actualizado.puede_ver) actualizado.puede_editar = false
      return actualizado
    }))
    setGuardado(false)
  }

  const guardar = async () => {
    setSaving(true)
    try {
      await api.put(`/usuarios/${usuario.id}/permisos`, { permisos: modulos })
      setGuardado(true)
      setTimeout(()=>setGuardado(false), 3000)
    } finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card w-full max-w-lg shadow-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">Permisos por módulo</h3>
            <p className="text-sm text-slate-400 mt-0.5">{usuario.nombre}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>

        <div className="overflow-y-auto flex-1 p-5">
          <p className="text-xs text-slate-400 mb-4">
            Los permisos se aplican por módulo según el rol. Puedes personalizarlos aquí.
            Desmarca "Ver" para ocultar un módulo o "Editar" para dejarlo en modo consulta.
          </p>
          {loading && <p className="text-center text-slate-400 text-sm py-6">Cargando...</p>}
          <div className="space-y-1">
            {modulos.map(m => (
              <div key={m.modulo} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-700/30">
                <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{m.label}</span>
                <label className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 cursor-pointer">
                  <input type="checkbox" checked={m.puede_ver} onChange={()=>toggle(m.modulo,'puede_ver')}/>
                  <Eye size={13}/> Ver
                </label>
                <label className={`flex items-center gap-1.5 text-xs cursor-pointer ${m.puede_ver ? 'text-slate-500 dark:text-slate-400' : 'text-slate-300 dark:text-slate-600'}`}>
                  <input type="checkbox" checked={m.puede_editar} disabled={!m.puede_ver} onChange={()=>toggle(m.modulo,'puede_editar')}/>
                  <Pencil size={13}/> Editar
                </label>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 p-5 border-t border-slate-100 dark:border-slate-700">
          {guardado && <span className="text-xs text-emerald-600 dark:text-emerald-400"><HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Guardado</span>}
          <div className="flex gap-2 ml-auto">
            <button onClick={onClose} className="btn-secondary btn-sm">Cerrar</button>
            <button onClick={guardar} disabled={saving} className="btn-primary btn-sm">{saving?'Guardando...':'Guardar permisos'}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
