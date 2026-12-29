// Horario de cierre calculado exclusivamente con fecha/hora del hospital.
const { fechaSQL, desplazarFechaSQL, fechaHoraLocalSQL } = require('./fecha')
const TOLERANCIA_MINUTOS = 15
const HORARIOS = { A:['06:00','14:00'], B:['14:00','20:00'], C:['20:00','06:00'] }
function codigoTurno(valor) {
  const s=String(valor||'').trim().toLowerCase()
  if (['a','mañana','manana','turno a'].includes(s)) return 'A'
  if (['b','tarde','turno b'].includes(s)) return 'B'
  if (['c','noche','turno c'].includes(s)) return 'C'
  return null
}
function minutos(v) {
  const m=String(v||'').match(/^(\d{1,2}):(\d{2})/)
  return m ? Number(m[1])*60+Number(m[2]) : NaN
}
function cierreChecklist(fecha, turno, horarios = HORARIOS, instante = new Date()) {
  const codigo=codigoTurno(turno)
  const intervalo=codigo && horarios[codigo]
  if (!intervalo) return { abierto:false, error:'Horario de turno no configurado' }
  const [inicio, fin] = intervalo.map(minutos)
  if (![inicio,fin].every(Number.isFinite)) return { abierto:false, error:'Horario de turno inválido' }
  const dia=fechaSQL(fecha)
  const diaFin=fin<=inicio ? desplazarFechaSQL(dia,1) : dia
  const total=fin+TOLERANCIA_MINUTOS
  const limiteDia=total >= 1440 ? desplazarFechaSQL(diaFin,1) : diaFin
  const limiteMin=total%1440
  const limite=`${limiteDia} ${String(Math.floor(limiteMin/60)).padStart(2,'0')}:${String(limiteMin%60).padStart(2,'0')}:00`
  const fechaInicio=`${dia} ${String(Math.floor(inicio/60)).padStart(2,'0')}:${String(inicio%60).padStart(2,'0')}:00`
  const ahora=fechaHoraLocalSQL(instante)
  return { abierto:ahora>=fechaInicio && ahora<limite, limite, inicio:fechaInicio, codigo }
}
module.exports={ cierreChecklist, codigoTurno, TOLERANCIA_MINUTOS }
