import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, LockKeyhole, Mail, Moon, Send, ShieldCheck, Sun } from 'lucide-react'
import api from '../lib/api'
import { useTheme } from '../context/ThemeContext'
import logoHospital from '../assets/logo-hospital.png'

// La recuperación reutiliza los endpoints existentes; aquí solo cambia su presentación.
function RecoveryShell({ icon: Icon = LockKeyhole, title, description, children }) {
  const { dark, toggle } = useTheme()
  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-8 sm:py-12 bg-slate-100 dark:bg-slate-950">
      <section className="relative w-full max-w-[460px] overflow-hidden rounded-[26px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-[0_24px_75px_-34px_rgba(15,23,42,0.35)] dark:shadow-[0_24px_75px_-34px_rgba(0,0,0,0.75)]" aria-labelledby="recovery-title">
        <div className="h-1.5 bg-gradient-to-r from-[#06abc7] via-[#0878bd] to-[#0b4f9e]" aria-hidden="true" />
        <button type="button" onClick={toggle} aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'} className="absolute top-5 right-5 inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500">
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
        <div className="px-6 pb-7 pt-7 sm:px-9 sm:pb-9">
          <header className="text-center">
            <span className="mx-auto mb-3 flex h-[86px] w-[86px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
              <img src={logoHospital} alt="Logotipo original del Hospital San Lorenzo" className="h-full w-full object-contain" />
            </span>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-blue-700 dark:text-cyan-300">Hospital San Lorenzo</p>
            <p className="mt-1 text-sm font-semibold text-slate-500 dark:text-slate-400">HSL Hostería</p>
            <div className="mt-5 mb-3 mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-cyan-300">
              <Icon size={23} strokeWidth={1.9} aria-hidden="true" />
            </div>
            <h1 id="recovery-title" className="text-[24px] sm:text-[26px] leading-tight font-bold tracking-tight text-slate-900 dark:text-slate-50">{title}</h1>
            <p className="mt-2 text-[14px] leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
          </header>
          <div className="mt-6">{children}</div>
          <footer className="mt-6 border-t border-slate-200 dark:border-slate-700 pt-4 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <ShieldCheck size={15} aria-hidden="true" /> Recuperación segura de acceso
          </footer>
        </div>
      </section>
    </main>
  )
}

function RecoveryError({ error }) {
  if (!error) return null
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-sm text-red-800 dark:text-red-200">
      <AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
      <span>{error}</span>
    </div>
  )
}

const primaryButton = 'inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#0967ad] hover:bg-[#075592] text-white font-semibold text-sm shadow-sm transition-colors disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-500'
const secondaryLink = 'inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-blue-800 dark:text-cyan-200 font-semibold text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-500'

function SolicitarRecuperacion() {
  const [email, setEmail] = useState('')
  const [enviado, setEnviado] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const enviar = async (event) => {
    event.preventDefault()
    const correo = email.trim()
    if (!correo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) {
      setError('Ingresá un correo electrónico válido.')
      return
    }
    if (loading) return
    setLoading(true)
    setError('')
    try {
      await api.post('/auth/recuperar', { email: correo })
      setEnviado(true)
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo completar la solicitud. Intentá de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  if (enviado) return (
    <RecoveryShell icon={CheckCircle2} title="Solicitud recibida" description="Si el correo está asociado a una cuenta activa, recibirás un enlace para recuperar el acceso.">
      <div role="status" className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm leading-relaxed text-emerald-900 dark:text-emerald-100">
        Revisá tu bandeja de entrada y la carpeta de correo no deseado. El enlace tiene una validez de una hora.
      </div>
      <Link to="/login" className={`${secondaryLink} mt-4`}><ArrowLeft size={17} aria-hidden="true" /> Volver al inicio de sesión</Link>
    </RecoveryShell>
  )

  return (
    <RecoveryShell icon={KeyRound} title="Recuperar contraseña" description="Ingresá el correo asociado a tu cuenta para solicitar un enlace de recuperación.">
      <form onSubmit={enviar} noValidate className="space-y-4">
        <div>
          <label htmlFor="recuperar-email" className="mb-2 block text-sm font-semibold text-slate-800 dark:text-slate-100">Correo electrónico</label>
          <div className="relative">
            <Mail size={19} aria-hidden="true" className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
            <input id="recuperar-email" type="email" inputMode="email" autoComplete="email" required autoFocus value={email} onChange={e => {setEmail(e.target.value); if (error) setError('')}} placeholder="Ingresá tu correo electrónico" className="h-[50px] w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 pl-12 pr-4 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-cyan-500" aria-invalid={Boolean(error)} aria-describedby={error ? 'recovery-error' : undefined} />
          </div>
        </div>
        <div id="recovery-error"><RecoveryError error={error} /></div>
        <button type="submit" disabled={loading} className={primaryButton}>{loading ? <Loader2 size={19} className="animate-spin" aria-hidden="true" /> : <Send size={19} aria-hidden="true" />}{loading ? 'Enviando solicitud...' : 'Enviar enlace de recuperación'}</button>
        <Link to="/login" className={secondaryLink}><ArrowLeft size={17} aria-hidden="true" /> Volver al inicio de sesión</Link>
      </form>
    </RecoveryShell>
  )
}

function DesbloquearConToken() {
  const { token } = useParams()
  const navigate = useNavigate()
  const [estado, setEstado] = useState('verificando')
  const [nombre, setNombre] = useState('')
  const [nuevaPass, setNuevaPass] = useState('')
  const [mostrarPass, setMostrarPass] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    let activo = true
    api.get(`/auth/verificar-token/${token}`)
      .then(r => { if (activo) { setEstado(r.data.valido ? 'valido' : 'invalido'); setNombre(r.data.nombre || '') } })
      .catch(() => { if (activo) setEstado('invalido') })
    return () => { activo = false }
  }, [token])

  const desbloquear = async (event) => {
    event.preventDefault()
    if (loading) return
    setLoading(true)
    setError('')
    try {
      const body = {}
      if (nuevaPass.trim()) body.nueva_password = nuevaPass.trim()
      await api.post(`/auth/desbloquear/${token}`, body)
      setEstado('exito')
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo recuperar el acceso. Intentá nuevamente.')
    } finally { setLoading(false) }
  }

  if (estado === 'verificando') return <RecoveryShell icon={LockKeyhole} title="Verificando enlace" description="Estamos comprobando que tu enlace de recuperación sea válido."><div role="status" className="flex items-center justify-center gap-2 text-sm text-blue-700 dark:text-cyan-200"><Loader2 size={20} className="animate-spin" aria-hidden="true" /> Verificando...</div></RecoveryShell>
  if (estado === 'invalido') return <RecoveryShell icon={AlertCircle} title="Enlace no válido" description="El enlace no es válido o ha expirado. Solicitá uno nuevo para recuperar tu acceso."><Link to="/recuperar" className={primaryButton}><Mail size={18} aria-hidden="true" /> Solicitar otro enlace</Link><Link to="/login" className={`${secondaryLink} mt-3`}><ArrowLeft size={17} aria-hidden="true" /> Volver al inicio de sesión</Link></RecoveryShell>
  if (estado === 'exito') return <RecoveryShell icon={CheckCircle2} title="Acceso recuperado" description="Tu cuenta está desbloqueada. Ya podés iniciar sesión con tus credenciales."><button type="button" onClick={() => navigate('/login')} className={primaryButton}>Ir al inicio de sesión <ArrowRight size={18} aria-hidden="true" /></button></RecoveryShell>

  return (
    <RecoveryShell icon={LockKeyhole} title="Restablecer acceso" description={nombre ? `Hola, ${nombre}. Confirmá el desbloqueo de tu cuenta.` : 'Confirmá el desbloqueo de tu cuenta.'}>
      <form onSubmit={desbloquear} className="space-y-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4">
          <label htmlFor="recuperar-nueva-pass" className="block text-sm font-semibold text-slate-800 dark:text-white">Nueva contraseña <span className="font-normal text-slate-500 dark:text-slate-400">(opcional)</span></label>
          <p className="mb-3 mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">Si dejás este campo vacío, se conservará tu contraseña actual.</p>
          <div className="relative">
            <input id="recuperar-nueva-pass" type={mostrarPass ? 'text' : 'password'} autoComplete="new-password" value={nuevaPass} onChange={e => setNuevaPass(e.target.value)} placeholder="Ingresá una nueva contraseña" className="h-[48px] w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3 pr-11 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-cyan-500" />
            <button type="button" onClick={() => setMostrarPass(v => !v)} aria-label={mostrarPass ? 'Ocultar contraseña' : 'Mostrar contraseña'} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700">{mostrarPass ? <EyeOff size={19} /> : <Eye size={19} />}</button>
          </div>
          {nuevaPass && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.</p>}
        </div>
        <RecoveryError error={error} />
        <button type="submit" disabled={loading} className={primaryButton}>{loading ? <Loader2 size={19} className="animate-spin" /> : <ShieldCheck size={19} />}{loading ? 'Confirmando...' : 'Confirmar recuperación'}</button>
        <Link to="/login" className={secondaryLink}><ArrowLeft size={17} /> Volver al inicio de sesión</Link>
      </form>
    </RecoveryShell>
  )
}

export { SolicitarRecuperacion, DesbloquearConToken }
export default function Recuperar() {
  const { token } = useParams()
  return token ? <DesbloquearConToken /> : <SolicitarRecuperacion />
}
