import { useState, useRef, useEffect } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { hoyLocal, mesLocal } from '../lib/fecha'

const DIAS_SEMANA = ['D','L','M','M','J','V','S']
const NOMBRE_MES = fechaYYYYMM =>
  new Date(fechaYYYYMM + '-01T12:00:00').toLocaleDateString('es-HN', { month: 'long', year: 'numeric' })

/**
 * Mini calendario: un botón con ícono que abre una ventana pequeña para
 * escoger una fecha (mode="day"), un mes completo (mode="month"), o un año
 * completo (mode="year") — sin listas fijas ni rangos limitados.
 *
 * Props:
 *  - value: 'YYYY-MM-DD' (day) / 'YYYY-MM' (month) / número o string de año (year)
 *  - onSelect(valor): se llama con la fecha/mes/año elegido
 *  - mode: 'day' | 'month' | 'year' (default 'day')
 *  - label: texto que se muestra en el botón (opcional, si no se calcula solo)
 */
export default function MiniCalendar({ value, onSelect, mode = 'day', label }) {
  const [abierto, setAbierto] = useState(false)
  const ref = useRef(null)

  // ── Modo año: grilla de 12 años con navegación por década ──
  const [decadaInicio, setDecadaInicio] = useState(() => {
    const base = value ? parseInt(value) : new Date().getFullYear()
    return base - (base % 10 === 0 ? 4 : (base % 10) - 1 < 0 ? 4 : (base % 10) - 1)
  })

  useEffect(() => {
    if (mode === 'year' && value) {
      const y = parseInt(value)
      if (y < decadaInicio || y > decadaInicio + 11) {
        setDecadaInicio(y - 5)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, mode])

  const anclaMes = mode === 'day' ? (value || '').slice(0, 7) : mode === 'month' ? (value || '') : null
  const [visibleMes, setVisibleMes] = useState(anclaMes || mesLocal())

  useEffect(() => {
    if (anclaMes) setVisibleMes(anclaMes)
  }, [value])

  useEffect(() => {
    const cerrarFuera = e => { if (ref.current && !ref.current.contains(e.target)) setAbierto(false) }
    const cerrarEsc=e=>{if(e.key==='Escape'&&ref.current?.contains(document.activeElement)){setAbierto(false);ref.current.querySelector('button')?.focus()}}
    document.addEventListener('mousedown', cerrarFuera)
    document.addEventListener('keydown',cerrarEsc)
    return () => {document.removeEventListener('mousedown', cerrarFuera);document.removeEventListener('keydown',cerrarEsc)}
  }, [])

  const [y, m] = visibleMes.split('-').map(Number)
  const primerDia = mode !== 'year' ? new Date(y, m - 1, 1).getDay() : 0
  const diasMes   = mode !== 'year' ? new Date(y, m, 0).getDate() : 0
  const dias = Array.from({ length: diasMes }, (_, i) => i + 1)

  const cambiarMes = delta => {
    const d = new Date(y, m - 1 + delta, 1)
    setVisibleMes(`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`)
  }

  const elegirDia = dia => {
    const fecha = `${visibleMes}-${String(dia).padStart(2,'0')}`
    onSelect(mode === 'day' ? fecha : visibleMes)
    setAbierto(false)
  }

  const elegirMesCompleto = () => { onSelect(visibleMes); setAbierto(false) }
  const elegirAnio = anio => { onSelect(anio); setAbierto(false) }
  const cambiarDecada = delta => setDecadaInicio(d => d + delta * 10)

  const hoyAnio = Number(hoyLocal().slice(0,4))
  const anosDecada = Array.from({ length: 12 }, (_, i) => decadaInicio + i)

  const textoBoton = label || (
    mode === 'day' ? (value ? new Date(value+'T12:00:00').toLocaleDateString('es-HN',{day:'numeric',month:'short',year:'numeric'}) : 'Elegir fecha') :
    mode === 'year' ? (value ? String(value) : 'Elegir año') :
    NOMBRE_MES(value || visibleMes)
  )

  const hoyStr = hoyLocal()

  return (
    <div className="relative" ref={ref}>
      <button
        type="button" aria-expanded={abierto} onClick={() => setAbierto(o => !o)}
        className="btn-secondary flex items-center gap-2 text-sm capitalize">
        <Calendar size={15}/> {textoBoton}
      </button>

      {abierto && mode === 'year' && (
        <div className="absolute z-30 mt-2 right-0 w-64 card p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <button onClick={() => cambiarDecada(-1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300">
              <ChevronLeft size={16}/>
            </button>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{decadaInicio} – {decadaInicio+11}</span>
            <button onClick={() => cambiarDecada(1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300">
              <ChevronRight size={16}/>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {anosDecada.map(anio => {
              const esHoy = anio === hoyAnio
              const esSel = anio === parseInt(value)
              return (
                <button
                  key={anio}
                  onClick={() => elegirAnio(anio)}
                  className={`py-2.5 rounded-lg text-sm font-medium transition-colors
                    ${esSel ? 'bg-[#0b4f9e] text-white' : esHoy ? 'bg-cyan-50 dark:bg-cyan-900/30 text-[#0b4f9e] dark:text-cyan-400 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                  {anio}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {abierto && mode !== 'year' && (
        <div className="absolute z-30 mt-2 right-0 w-72 card p-3 shadow-xl">
          <div className="flex items-center justify-between mb-2">
            <button onClick={() => mode === 'month' ? cambiarMes(-12) : cambiarMes(-1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300">
              <ChevronLeft size={16}/>
            </button>
            <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 capitalize">{mode === 'month' ? y : NOMBRE_MES(visibleMes)}</span>
            <button onClick={() => mode === 'month' ? cambiarMes(12) : cambiarMes(1)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300">
              <ChevronRight size={16}/>
            </button>
          </div>

          {mode === 'month' ? (
            <div className="grid grid-cols-3 gap-2" role="group" aria-label="Elegir mes del año">
              {Array.from({length:12},(_,i)=>{
                const valor=`${y}-${String(i+1).padStart(2,'0')}`
                const nombre=new Date(y,i,15).toLocaleDateString('es-HN',{month:'short'})
                return <button type="button" key={valor} onClick={()=>{onSelect(valor);setAbierto(false)}}
                  aria-pressed={value===valor}
                  className={`capitalize py-2.5 rounded-lg text-sm font-semibold transition-colors ${value===valor?'bg-blue-700 text-white':'hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200'}`}>
                  {nombre}
                </button>
              })}
            </div>
          ) : <>
          <div className="grid grid-cols-7 mb-1">
            {DIAS_SEMANA.map((d,i) => (
              <div key={i} className="text-center text-[11px] font-semibold text-slate-400 py-1">{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-0.5">
            {Array(primerDia).fill(null).map((_,i) => <div key={`e${i}`}/>)}
            {dias.map(dia => {
              const fechaDia = `${visibleMes}-${String(dia).padStart(2,'0')}`
              const esHoy = fechaDia === hoyStr
              const esSel = mode === 'day' && fechaDia === value
              return (
                <button
                  key={dia}
                  onClick={() => elegirDia(dia)}
                  className={`aspect-square rounded-lg text-xs font-medium transition-colors
                    ${esSel ? 'bg-[#0b4f9e] text-white' : esHoy ? 'bg-cyan-50 dark:bg-cyan-900/30 text-[#0b4f9e] dark:text-cyan-400 font-bold' : 'hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300'}`}>
                  {dia}
                </button>
              )
            })}
          </div>

          </>}
        </div>
      )}
    </div>
  )
}
