import { Mail as HslMail, CheckCircle as HslCheckCircle, AlertTriangle as HslAlertTriangle } from 'lucide-react'
import { MailCheck as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import {useState} from 'react'
import api from '../lib/api'
import {MailCheck,ShieldCheck} from 'lucide-react'
export default function Correo(){return <main className="max-w-5xl mx-auto w-full space-y-5"><PageHeader icon={HeaderIcon} title="Configuración y diagnóstico de correo" eyebrow="Administración"></PageHeader><DiagnosticoCorreo/></main>}
function DiagnosticoCorreo() {
  const [estado, setEstado] = useState(null)
  const [verificando, setVerificando] = useState(false)
  const [probando, setProbando] = useState(false)
  const [prueba, setPrueba] = useState(null)

  const verificar = async () => {
    setVerificando(true); setEstado(null)
    try {
      const r = await api.get('/admin/correo/estado')
      setEstado(r.data)
    } catch(e) {
      setEstado({ ok:false, error: e.response?.data?.error || 'No se pudo verificar' })
    } finally { setVerificando(false) }
  }

  const enviarPrueba = async () => {
    setProbando(true); setPrueba(null)
    try {
      const r = await api.post('/admin/correo/prueba')
      setPrueba(r.data)
    } catch(e) {
      setPrueba({ ok:false, error: e.response?.data?.error || 'No se pudo enviar el correo de prueba' })
    } finally { setProbando(false) }
  }

  return (
    <div className="card p-6 mt-5">
      <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-2"><HslMail className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Diagnóstico de correo de recuperación</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mb-4">
        Primero verifica la autenticación con Gmail. Después envía un correo real de prueba al correo de tu usuario administrador.
      </p>
      <div className="flex flex-wrap gap-2">
        <button onClick={verificar} disabled={verificando || probando} className="btn-secondary text-sm">
          {verificando ? 'Verificando...' : '1. Verificar configuración'}
        </button>
        <button onClick={enviarPrueba} disabled={probando || verificando} className="btn-primary text-sm">
          {probando ? 'Enviando...' : '2. Enviar correo de prueba'}
        </button>
      </div>
      {estado && (
        <div className={`mt-4 p-3 rounded-xl text-sm border ${estado.ok
          ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400'
          : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400'}`}>
          {estado.ok
            ? <><HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Autenticación SMTP correcta{estado.cuenta ? ` con ${estado.cuenta}` : ''}.</>
            : <><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {estado.error}</>}
        </div>
      )}
      {prueba && (
        <div className={`mt-3 p-3 rounded-xl text-sm border ${prueba.ok
          ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/50 text-emerald-700 dark:text-emerald-400'
          : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50 text-red-600 dark:text-red-400'}`}>
          {prueba.ok ? <><HslCheckCircle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {prueba.mensaje}</> : <><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {prueba.error}</>}
        </div>
      )}
    </div>
  )
}
