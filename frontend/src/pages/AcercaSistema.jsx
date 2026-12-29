import { version as APP_VERSION } from '../../package.json'
import { Info, ShieldCheck, Code2 } from 'lucide-react'
import logoHospital from '../assets/logo-hospital.png'
import retratoAutor from '../assets/retrato-autor-hsl.jpg'

export default function AcercaSistema(){
  return <main className="max-w-2xl mx-auto space-y-5">
    <header className="flex items-center gap-3"><Info className="text-blue-600 dark:text-cyan-400" size={25}/><h1 className="text-2xl font-bold text-slate-900 dark:text-white">Acerca del sistema</h1></header>
    <section className="card p-6 sm:p-9 text-center space-y-5">
      <img src={logoHospital} alt="Logotipo del Hospital San Lorenzo" className="h-24 sm:h-28 w-auto object-contain mx-auto"/>
      <div><h2 className="text-xl font-bold text-slate-900 dark:text-white">HSL Hostería</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Sistema de gestión integral · Hospital San Lorenzo</p></div>
      <div className="border-t border-slate-200 dark:border-slate-700 pt-6 space-y-4">
        <div className="mx-auto w-36 h-36 sm:w-40 sm:h-40 rounded-full p-1 bg-gradient-to-br from-blue-700 via-blue-500 to-cyan-400 shadow-lg shadow-blue-900/15">
          <img src={retratoAutor} alt="Retrato del autor del sistema" className="h-full w-full rounded-full object-cover object-top bg-slate-200 border-4 border-white dark:border-slate-900"/>
        </div>
        <div><p className="text-xs uppercase tracking-wider font-semibold text-blue-700 dark:text-cyan-300 mb-2">Autor del sistema</p>
          <p className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center justify-center gap-2"><Code2 size={18} className="text-blue-600 dark:text-cyan-400 shrink-0"/> Sistema elaborado por el Mtr. Jony Alexander Andino Pineda</p></div>
        <p className="text-sm text-slate-500 dark:text-slate-400">Versión {APP_VERSION}</p>
      </div>
      <p className="text-xs text-slate-500 dark:text-slate-400 flex justify-center items-center gap-2"><ShieldCheck size={15}/> Acceso sujeto a permisos y responsabilidades institucionales</p>
    </section>
  </main>
}
