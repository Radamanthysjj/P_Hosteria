import { ShieldCheck as HeaderIcon, Layers3, ClipboardList, BarChart3, X, LockKeyhole, ClipboardCheck, Package, Users, UserRound, Building2, Settings } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { hoyLocal, fechaHoraHospital } from '../lib/fecha'

const BADGE = {
  LOGIN:                  { label: 'Login',            cls: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-400' },
  LOGIN_EMPLEADO:         { label: 'Login Empleado',   cls: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-400' },
  ENTRADA_INVENTARIO:     { label: 'Entrada',          cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
  SALIDA_INVENTARIO:      { label: 'Salida',           cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  BACKUP_GENERADO:        { label: 'Backup',           cls: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400' },
  TURNO_ASIGNADO:         { label: 'Turno',            cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400' },
  TAREA_COMPLETADA:       { label: '✓ Tarea',          cls: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400' },
  TAREA_NO_REALIZADA:     { label: '✕ No realizada',   cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  AREA_NO_REALIZADA:      { label: '✕ Área',           cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  ASIGNACION_NO_REALIZADA:{ label: '✕ Asignación',     cls: 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400' },
  OBSERVACION_GUARDADA:   { label: '📝 Observación',   cls: 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300' },
  CREAR_PERSONAL:         { label: '+ Personal',       cls: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400' },
  EDITAR_PERSONAL:        { label: '✏ Personal',       cls: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-400' },
  ELIMINAR_PERSONAL:      { label: '✕ Personal',       cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
  CREAR_USUARIO:          { label: '+ Usuario',        cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
  EDITAR_USUARIO:         { label: '✏ Usuario',        cls: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-400' },
  ELIMINAR_USUARIO:       { label: '✕ Usuario',        cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
  CREAR_SEDE:             { label: '+ Sede',           cls: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400' },
  EDITAR_SEDE:            { label: '✏ Sede',           cls: 'bg-cyan-100 text-cyan-700 dark:bg-cyan-900/40 dark:text-cyan-400' },
  ELIMINAR_SEDE:          { label: '✕ Sede',           cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
  ASIGNAR_PIN:            { label: '🔑 PIN',           cls: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400' },
  QUITAR_PIN:             { label: '🔑 Quitar PIN',    cls: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400' },
}

const ICONOS_MODULO = {Auth:LockKeyhole,Checklist:ClipboardCheck,Inventario:Package,Personal:Users,Usuarios:UserRound,Sedes:Building2,Sistema:Settings}
const MODULOS = ['', 'Auth', 'Checklist', 'Inventario', 'Personal', 'Usuarios', 'Sedes', 'Sistema']

export default function Auditoria() {
  const [registros, setRegistros] = useState([])
  const [stats, setStats]         = useState(null)
  const [loading, setLoading]     = useState(true)
  const [tab, setTab]             = useState('registros')
  const [search,  setSearch]      = useState('')
  const [modulo,  setModulo]      = useState('')
  const [usuario, setUsuario]     = useState('')
  const [desde,   setDesde]       = useState('')
  const [hasta,   setHasta]       = useState('')
  const [limit,   setLimit]       = useState(200)
  const [usuarios, setUsuarios]   = useState([])

  useEffect(() => {
    api.get('/auditoria/estadisticas').then(r => setStats(r.data)).catch(()=>{})
    api.get('/usuarios').then(r => setUsuarios(r.data)).catch(()=>{})
    cargar()
  }, [])

  const cargar = async () => {
    setLoading(true)
    try {
      const r = await api.get('/auditoria', { params: { search, modulo, desde, hasta, limit, usuario_nombre: usuario } })
      setRegistros(r.data)
      const s = await api.get('/auditoria/estadisticas')
      setStats(s.data)
    } catch(e) { console.error(e) }
    finally { setLoading(false) }
  }

  const limpiar = () => {
    setSearch(''); setModulo(''); setUsuario(''); setDesde(''); setHasta(''); setLimit(200)
    setTimeout(cargar, 50)
  }

  const fmt = (iso) => fechaHoraHospital(iso)

  // Exportar a Excel (CSV simplificado)
  const exportarCSV = () => {
    const headers = ['Fecha','Usuario','Acción','Módulo','Detalle','IP']
    const rows = registros.map(r => [
      fmt(r.fecha),
      r.usuario_nombre || '—',
      BADGE[r.accion]?.label || r.accion,
      r.modulo,
      (r.detalle || '—').replace(/,/g, ';'),
      r.ip || '—'
    ])
    const csv = [headers, ...rows].map(r => r.join(',')).join('\n')
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `auditoria_${hoyLocal()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  // Exportar a PDF (abre ventana de impresión)
  const exportarPDF = () => {
    const fechaHoy = new Date().toLocaleDateString('es-HN', { timeZone:'America/Tegucigalpa', day:'2-digit', month:'long', year:'numeric' })
    const filas = registros.map((r, i) => {
      const badge = BADGE[r.accion]
      const bgRow = i % 2 === 0 ? '#f8fafc' : '#fff'
      return `<tr style="background:${bgRow}">
        <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-size:8px;color:#64748b;white-space:nowrap">${fmt(r.fecha)}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-size:8.5px;font-weight:600">${r.usuario_nombre||'—'}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;text-align:center">
          <span style="background:#eff6ff;color:#1d4ed8;padding:2px 6px;border-radius:8px;font-size:7.5px;font-weight:700">${badge?.label||r.accion}</span>
        </td>
        <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-size:8px;color:#64748b">${r.modulo}</td>
        <td style="padding:5px 8px;border-bottom:1px solid #e2e8f0;font-size:8px;color:#334155;max-width:300px">${r.detalle||'—'}</td>
      </tr>`
    }).join('')

    const html = `<!DOCTYPE html><html><head><meta charset="UTF-8"/>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',Arial,sans-serif;}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style>
</head><body>
<div style="background:#1e3a5f;padding:16px 28px;display:flex;justify-content:space-between;align-items:center">
  <div><div style="color:#fff;font-size:14px;font-weight:700">🏥 Sistema de Hostería · Hospital San Lorenzo</div>
  <div style="color:#93c5fd;font-size:9px;margin-top:2px">Reporte de Auditoría del Sistema</div></div>
  <div style="text-align:right"><div style="color:#60a5fa;font-size:9px">Total: ${registros.length} eventos</div>
  <div style="color:#93c5fd;font-size:8px;margin-top:2px">Generado: ${fechaHoy}</div></div>
</div>
<div style="height:4px;background:linear-gradient(90deg,#2563eb,#0891b2)"></div>
<div style="padding:16px 28px">
<table style="width:100%;border-collapse:collapse;font-size:9px">
  <thead><tr>
    <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Fecha</th>
    <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Usuario</th>
    <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase">Acción</th>
    <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Módulo</th>
    <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Detalle</th>
  </tr></thead>
  <tbody>${filas}</tbody>
</table>
</div>
<div style="background:#1e3a5f;padding:8px 28px;display:flex;justify-content:space-between;margin-top:16px">
  <span style="color:#93c5fd;font-size:7.5px">Sistema de Hostería · Hospital San Lorenzo — Auditoría</span>
  <span style="color:#93c5fd;font-size:7.5px">${fechaHoy}</span>
</div>
</body></html>`

    const win = window.open('', '_blank')
    win.document.write(html)
    win.document.close()
    win.onload = () => setTimeout(() => win.print(), 600)
  }

  return (
    <div>
      {/* Header */}
      <PageHeader icon={HeaderIcon} title="Auditoría del Sistema" eyebrow="Administración" className="mb-6"><div className="flex gap-2 flex-wrap">
          {['registros','estadisticas'].map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={`px-4 py-2 rounded-xl text-sm font-medium border inline-flex items-center gap-2 transition-colors ${tab===t?'bg-blue-600 text-white border-blue-600':'btn-secondary'}`}>
              {t === 'registros' ? <><ClipboardList size={16} aria-hidden="true"/> Registros</> : <><BarChart3 size={16} aria-hidden="true"/> Estadísticas</>}
            </button>
          ))}
        </div></PageHeader>

      {/* Cards resumen */}
      {stats && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard label="Total eventos" value={stats.total} icon={HeaderIcon}/>
          {stats.porModulo.slice(0,3).map(m => (
            <StatCard icon={ICONOS_MODULO[m.modulo]||Layers3} key={m.modulo} label={m.modulo} value={m.total}/>
          ))}
        </div>
      )}

      {tab === 'registros' && (
        <>
          {/* Filtros */}
          <div className="card p-4 mb-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <input className="input text-sm" placeholder="Buscar..." value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>e.key==='Enter'&&cargar()}/>
              <select className="input text-sm" value={modulo} onChange={e=>setModulo(e.target.value)}>
                <option value="">Todos los módulos</option>
                {MODULOS.filter(Boolean).map(m=><option key={m} value={m}>{m}</option>)}
              </select>
              <select className="input text-sm" value={usuario} onChange={e=>setUsuario(e.target.value)}>
                <option value="">Todos los usuarios</option>
                {[...new Set(registros.map(r=>r.usuario_nombre).filter(Boolean))].sort().map(u=>(
                  <option key={u} value={u}>{u}</option>
                ))}
              </select>
              <input type="date" className="input text-sm" value={desde} onChange={e=>setDesde(e.target.value)}/>
              <input type="date" className="input text-sm" value={hasta} onChange={e=>setHasta(e.target.value)}/>
              <div className="flex gap-2">
                <button onClick={limpiar} className="btn-secondary btn-sm flex-1" aria-label="Limpiar filtros"><X size={16} aria-hidden="true"/></button>
                <button onClick={cargar} className="btn-primary btn-sm flex-1">Filtrar</button>
              </div>
            </div>
            <div className="flex justify-between items-center mt-3 flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-300">Mostrar:</span>
                {[100,200,500,1000].map(n=>(
                  <button key={n} onClick={()=>setLimit(n)} className={`text-xs px-2.5 py-1 rounded-lg border transition-all ${limit===n?'bg-blue-600 text-white border-blue-600':'btn-secondary'}`}>{n}</button>
                ))}
              </div>
              <div className="flex gap-2">
                <button onClick={exportarCSV} className="btn-secondary btn-sm">⬇ Excel/CSV</button>
                <button onClick={exportarPDF} className="btn-secondary btn-sm">⬇ PDF</button>
              </div>
            </div>
          </div>

          {/* Tabla */}
          <div className="card overflow-hidden">
            {loading ? (
              <div className="py-16 text-center text-slate-400 text-sm">Cargando registros...</div>
            ) : !registros.length ? (
              <div className="py-16 text-center text-slate-400 text-sm">No hay registros que coincidan</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 dark:bg-slate-700/50">
                    <tr>
                      {['Fecha','Usuario','Acción','Módulo','Detalle'].map(h=>(
                        <th key={h} className="text-left px-4 py-3 text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50 dark:divide-slate-700/50">
                    {registros.map(r => {
                      const badge = BADGE[r.accion]
                      return (
                        <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">{fmt(r.fecha)}</td>
                          <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-200 text-sm">{r.usuario_nombre||'—'}</td>
                          <td className="px-4 py-3">
                            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${badge?.cls||'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'}`}>
                              {badge?.label||r.accion}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{r.modulo}</td>
                          <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400 max-w-xs truncate" title={r.detalle}>{r.detalle||'—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-2 text-right">{registros.length} registro{registros.length!==1?'s':''} mostrado{registros.length!==1?'s':''}</p>
        </>
      )}

      {tab === 'estadisticas' && stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Por módulo */}
          <div className="card p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Eventos por módulo</h3>
            <div className="space-y-3">
              {stats.porModulo.map(m => {
                const pct = stats.total ? Math.round(m.total/stats.total*100) : 0
                return (
                  <div key={m.modulo}>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-700 dark:text-slate-300">{m.modulo}</span>
                      <span className="font-medium text-slate-800 dark:text-white">{m.total} <span className="text-xs text-slate-400">({pct}%)</span></span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                      <div className="h-full bg-blue-500 rounded-full" style={{width:`${pct}%`}}/>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Top usuarios */}
          <div className="card p-5">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Usuarios más activos</h3>
            <div className="space-y-2">
              {stats.porUsuario.map((u,i) => (
                <div key={u.usuario_nombre} className="flex items-center gap-3">
                  <span className={`text-xs font-bold w-5 text-center ${i===0?'text-amber-500':i===1?'text-slate-400':i===2?'text-orange-400':'text-slate-300'}`}>{i+1}</span>
                  <span className="flex-1 text-sm text-slate-700 dark:text-slate-300 truncate">{u.usuario_nombre}</span>
                  <span className="text-sm font-semibold text-slate-800 dark:text-white">{u.total}</span>
                </div>
              ))}
              {!stats.porUsuario.length && <p className="text-sm text-slate-400">Sin datos</p>}
            </div>
          </div>

          {/* Actividad 30 días */}
          <div className="card p-5 md:col-span-2">
            <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4">Actividad — últimos 30 días</h3>
            {!stats.porDia.length ? (
              <p className="text-sm text-slate-400">Sin actividad registrada</p>
            ) : (
              <div className="overflow-x-auto">
                <div className="flex items-end gap-1 h-28 min-w-[400px]">
                  {(() => {
                    const max = Math.max(...stats.porDia.map(d=>d.total),1)
                    return [...stats.porDia].reverse().map(d => (
                      <div key={d.dia} className="flex-1 flex flex-col items-center group relative">
                        <div className="w-full bg-blue-500 hover:bg-blue-400 rounded-t transition-all cursor-default"
                          style={{height:`${Math.max(4,(d.total/max)*96)}px`}}
                          title={`${d.dia}: ${d.total} evento${d.total!==1?'s':''}`}/>
                        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-full opacity-0 group-hover:opacity-100 bg-slate-800 text-white text-xs rounded px-2 py-1 whitespace-nowrap z-10 pointer-events-none">
                          {new Date(d.dia+'T12:00:00').toLocaleDateString('es-HN',{day:'2-digit',month:'short'})}: {d.total}
                        </div>
                      </div>
                    ))
                  })()}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
