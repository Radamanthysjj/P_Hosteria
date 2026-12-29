import { useState, useEffect } from 'react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { useNavigate, Link } from 'react-router-dom'
import { Eye, EyeOff, LockKeyhole, ShieldCheck, UserRound, LogIn, ChefHat, SprayCan, WashingMachine, Scissors, Search, ArrowLeft, Sun, Moon, ArrowRight, BadgeCheck, Users } from 'lucide-react'
import logoHospital from '../assets/logo-hospital.png'

const iniciales = nombre => String(nombre || '').trim().split(/\s+/).filter(Boolean).slice(0,2).map(x=>x.charAt(0).toLocaleUpperCase('es')).join('') || '?'

const servicios = [
  { nombre: 'Cocina', icon: ChefHat, texto: 'Alimentos y dietas' },
  { nombre: 'Limpieza', icon: SprayCan, texto: 'Higiene y control' },
  { nombre: 'Lavandería', icon: WashingMachine, texto: 'Ropa hospitalaria' },
  { nombre: 'Sastrería', icon: Scissors, texto: 'Confección y reparaciones' }
]

export default function Login() {
  const { login } = useAuth()
  const { dark, toggle } = useTheme()
  const navigate = useNavigate()
  const [modo, setModo] = useState('supervisor')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mostrarPass, setMostrarPass] = useState(false)
  const [personal, setPersonal] = useState([])
  const [seleccionado, setSeleccionado] = useState(null)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [busqueda, setBusqueda] = useState('')

  useEffect(() => {
    if (modo !== 'empleado') return
    let active = true
    api.get('/auth/personal-login').then(r => { if (active) setPersonal(Array.isArray(r.data) ? r.data : []) }).catch(() => { if (active) setPersonal([]) })
    return () => { active = false }
  }, [modo])

  const cambiarModo = nuevo => {
    setModo(nuevo); setError(''); setPin(''); setSeleccionado(null); setMostrarPass(false)
  }
  const loginSupervisor = async e => {
    e?.preventDefault()
    if (loading) return
    if (!email.trim() || !password) return setError('Ingrese su usuario y contraseña.')
    setLoading(true); setError('')
    try {
      const r = await api.post('/auth/login', { email: email.trim(), password })
      login(r.data.user)
      navigate('/', { replace: true })
    } catch (e) { setError(e.response?.data?.error || 'No se pudo iniciar sesión. Revisá tus credenciales.') }
    finally { setLoading(false) }
  }
  const loginEmpleado = async e => {
    e?.preventDefault()
    if (loading) return
    if (!seleccionado) return setError('Seleccioná tu nombre.')
    if (!/^\d{4,}$/.test(pin)) return setError('Ingresá un PIN numérico de al menos 4 dígitos.')
    setLoading(true); setError('')
    try {
      const r = await api.post('/auth/login/empleado', { personal_id: seleccionado.id, pin })
      login(r.data.user)
      navigate('/mis-tareas', { replace: true })
    } catch (e) { setError(e.response?.data?.error || 'No se pudo validar el PIN.') }
    finally { setLoading(false) }
  }
  const personalFiltrado = personal.filter(p => p.nombre?.toLocaleLowerCase('es').includes(busqueda.toLocaleLowerCase('es')))

  return (
    <main className="login-shell min-h-screen flex items-center justify-center p-3 sm:p-5 lg:p-8">
      <div className="login-panel relative w-full max-w-[1240px] grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(420px,0.95fr)] rounded-[28px] lg:rounded-[34px] overflow-hidden shadow-2xl">
        <section className="login-brand relative p-6 sm:p-9 lg:p-12 flex flex-col justify-between min-h-[240px] lg:min-h-[675px]" aria-label="Servicios de Hostería">
          <div className="login-glow login-glow-1" aria-hidden="true"/><div className="login-glow login-glow-2" aria-hidden="true"/>
          <div className="relative z-10 flex items-center gap-3 text-white/90">
            <ShieldCheck size={23} aria-hidden="true"/>
            <span className="text-sm tracking-wide font-semibold">Plataforma institucional</span>
          </div>
          <div className="relative z-10 mt-6 lg:mt-0">
            <p className="uppercase tracking-[.18em] text-cyan-200 text-xs font-bold mb-3">Hospital San Lorenzo</p>
            <h1 className="text-3xl sm:text-4xl xl:text-5xl leading-[1.12] font-bold text-white max-w-md">Gestión integral de Hostería</h1>
            <p className="mt-4 text-blue-100 max-w-md text-sm sm:text-base leading-relaxed">Operación organizada de los cuatro servicios, en una sola plataforma.</p>
            <div className="grid grid-cols-2 gap-3 mt-6 lg:mt-9" aria-label="Módulos del sistema">
              {servicios.map(({ nombre, icon: Icon, texto }) => (
                <div key={nombre} className="login-service flex items-center gap-3 p-3.5 sm:p-4 rounded-2xl">
                  <span className="shrink-0 p-2 rounded-xl bg-cyan-300/15 text-cyan-100"><Icon size={22} strokeWidth={1.8} aria-hidden="true"/></span>
                  <span className="min-w-0"><span className="block text-white text-sm font-semibold">{nombre}</span><span className="hidden sm:block text-[11px] text-blue-100/80 mt-0.5">{texto}</span></span>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden lg:flex relative z-10 items-center gap-2 text-sm text-blue-100/80"><BadgeCheck size={17} aria-hidden="true"/> Acceso autorizado y controlado por roles</div>
        </section>

        <section className="login-form relative p-5 sm:p-9 lg:p-12 xl:p-14 flex flex-col justify-center">
          <div className="absolute right-5 top-5 sm:right-8 sm:top-8">
            <button type="button" onClick={toggle} aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'}
              className="login-theme-btn flex items-center gap-2 px-3 py-2 rounded-full text-xs font-semibold transition-colors">
              {dark ? <Sun size={16} aria-hidden="true"/> : <Moon size={16} aria-hidden="true"/>}
              {dark ? 'Claro' : 'Oscuro'}
            </button>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 mb-8 mt-7 lg:mt-0">
            <span className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-2xl border border-slate-200 p-2 shadow-sm flex items-center justify-center shrink-0">
              <img src={logoHospital} alt="Logotipo original del Hospital San Lorenzo" className="w-full h-full object-contain"/>
            </span>
            <div className="min-w-0"><p className="text-slate-500 dark:text-slate-400 text-xs font-semibold tracking-wide uppercase">Hospital San Lorenzo</p><h2 className="text-2xl sm:text-[28px] font-bold text-slate-900 dark:text-white leading-tight">Sistema de Hostería</h2><p className="text-sm text-slate-500 dark:text-slate-400 mt-1">Bienvenido. Iniciá sesión para continuar.</p></div>
          </div>

          <div className="grid grid-cols-2 gap-2 p-1.5 bg-slate-100 dark:bg-slate-800 rounded-2xl mb-6" role="group" aria-label="Tipo de acceso">
            <button type="button" aria-pressed={modo === 'supervisor'} onClick={() => cambiarModo('supervisor')}
              className={`login-role flex items-center justify-center gap-2 px-2 py-3 rounded-xl text-xs sm:text-sm font-semibold ${modo === 'supervisor' ? 'login-role-active' : 'text-slate-600 dark:text-slate-300'}`}><ShieldCheck size={18} aria-hidden="true"/> <span>Supervisor / Admin</span></button>
            <button type="button" aria-pressed={modo === 'empleado'} onClick={() => cambiarModo('empleado')}
              className={`login-role flex items-center justify-center gap-2 px-2 py-3 rounded-xl text-xs sm:text-sm font-semibold ${modo === 'empleado' ? 'login-role-active' : 'text-slate-600 dark:text-slate-300'}`}><Users size={18} aria-hidden="true"/> Empleado</button>
          </div>

          {modo === 'supervisor' ? (
            <form onSubmit={loginSupervisor} method="post" className="space-y-5" autoComplete="off" aria-label="Inicio de sesión institucional">
              <div><label htmlFor="login-user" className="login-label">Usuario</label><div className="relative"><UserRound size={19} aria-hidden="true" className="login-input-icon"/><input id="login-user" name="usuario" enterKeyHint="next" maxLength={150} className="login-input" type="text" value={email} onChange={e=>setEmail(e.target.value)} placeholder="Ingrese su usuario" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} required/></div></div>
              <div><div className="flex justify-between items-center gap-3 mb-2"><label htmlFor="login-pass" className="login-label !mb-0">Contraseña</label><Link to="/recuperar" className="text-xs font-semibold text-blue-700 dark:text-cyan-300 hover:underline">¿Olvidaste tu contraseña?</Link></div><div className="relative"><LockKeyhole size={19} aria-hidden="true" className="login-input-icon"/><input id="login-pass" name="password" enterKeyHint="done" className="login-input pr-12" type={mostrarPass ? 'text' : 'password'} value={password} onChange={e=>setPassword(e.target.value)} placeholder="Ingresá tu contraseña" autoComplete="off" required/><button type="button" onClick={()=>setMostrarPass(v=>!v)} className="login-eye" aria-label={mostrarPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}>{mostrarPass ? <EyeOff size={19}/> : <Eye size={19}/>}</button></div></div>
              {error && <p role="alert" className="login-error">{error}{error.toLowerCase().includes('bloqueada') && <Link to="/recuperar" className="block underline mt-1">Recuperar acceso</Link>}</p>}
              <button type="submit" disabled={loading} className="login-submit"><LogIn size={21} aria-hidden="true"/>{loading ? 'Verificando...' : 'Iniciar sesión'}<ArrowRight size={18} aria-hidden="true"/></button>
            </form>
          ) : (
            <form onSubmit={loginEmpleado} className="space-y-4">
              {!seleccionado ? <><label htmlFor="login-buscar" className="login-label">Seleccioná tu nombre</label><div className="relative"><Search size={18} className="login-input-icon" aria-hidden="true"/><input id="login-buscar" className="login-input" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Buscar empleado..." autoComplete="off" autoFocus/></div><div className="max-h-56 overflow-y-auto space-y-2 pr-1" role="list">{personalFiltrado.length ? personalFiltrado.map(p=><button key={p.id} type="button" onClick={()=>{setSeleccionado(p);setPin('');setError('')}} className="login-person flex items-center gap-3 w-full px-3 py-3 rounded-xl text-left"><span aria-hidden="true" className="shrink-0 w-10 h-10 rounded-full bg-blue-700 dark:bg-blue-600 text-white grid place-items-center font-bold text-sm shadow-inner">{iniciales(p.nombre)}</span><span className="flex-1 min-w-0 font-medium truncate">{p.nombre}</span><ArrowRight size={16} className="ml-auto" aria-hidden="true"/></button>) : <p className="text-sm text-slate-500 dark:text-slate-300 p-3">{personal.length ? 'No se encontraron coincidencias.' : 'No hay empleados con PIN disponibles.'}</p>}</div></> : <><div className="flex items-center justify-between gap-3 rounded-xl bg-blue-50 dark:bg-slate-800 px-4 py-3"><span className="flex items-center gap-2 min-w-0"><span aria-hidden="true" className="w-10 h-10 shrink-0 rounded-full bg-blue-700 dark:bg-blue-600 text-white grid place-items-center font-bold text-sm">{iniciales(seleccionado.nombre)}</span><span className="text-sm font-semibold text-blue-900 dark:text-cyan-100 truncate">{seleccionado.nombre}</span></span><button type="button" className="text-xs text-blue-700 dark:text-cyan-300 font-semibold flex items-center gap-1" onClick={()=>{setSeleccionado(null);setPin('');setError('')}}><ArrowLeft size={15}/> Cambiar</button></div><label htmlFor="login-pin" className="login-label">PIN de acceso</label><div className="relative"><LockKeyhole size={19} className="login-input-icon" aria-hidden="true"/><input id="login-pin" className="login-input tracking-[.2em]" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={e=>{if(/^\d{0,12}$/.test(e.target.value)) setPin(e.target.value)}} placeholder="Mínimo 4 dígitos" autoFocus required minLength={4}/></div></>}
              {error && <p role="alert" className="login-error">{error}</p>}
              {seleccionado && <button type="submit" disabled={loading || pin.length<4} className="login-submit"><LogIn size={20}/>{loading ? 'Verificando...' : 'Ingresar como empleado'}<ArrowRight size={18}/></button>}
            </form>
          )}
          <div className="flex items-center gap-2 mt-7 pt-5 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400"><ShieldCheck size={16} aria-hidden="true"/> Acceso institucional protegido</div>
          <p className="mt-4 text-center text-xs leading-relaxed text-slate-500 dark:text-slate-400">Sistema elaborado por el Mtr. Jony Alexander Andino Pineda</p>
        </section>
      </div>
    </main>
  )
}
