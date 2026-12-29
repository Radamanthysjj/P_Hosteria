import {formatoPct,etiquetas} from '../lib/cumplimientoCore.mjs'
import useLiveRefresh from '../lib/useLiveRefresh'
import { MapPin as HslMapPin } from 'lucide-react'
import { useState, useEffect, useRef } from 'react'
import useStableQuery from '../lib/useStableQuery'
import {StableResults,ResultsPlaceholder} from '../components/StableResults'
import {GraphOption} from '../components/ReportOptions'
import {BarChart3,FileSpreadsheet,ClipboardCheck,CalendarDays,UserCheck,UserX,WashingMachine,Printer,ArrowRight,FileText,Eye,CheckCircle,Clock,AlertTriangle} from 'lucide-react'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { hoyLocal } from '../lib/fecha'
import {VisorPDF} from './CentroReportesInventario'
import {PageHeader,StatCard} from '../components/PanelUI'

export default function ReporteLimpieza({embedded=false,initial={}}) {
  const { user, puedeVer }  = useAuth()
  const [fecha, setFecha]   = useState(()=>initial.fecha||hoyLocal())
  const [sedeId, setSedeId] = useState(initial.sedeId||'')
  const [sedes, setSedes]   = useState([])
  const exportRequest=useRef(null),[exportError,setExportError]=useState('');
  useEffect(()=>()=>exportRequest.current?.abort(),[]);
  const [preview,setPreview]=useState(null),[busy,setBusy]=useState(false),[contenido,setContenido]=useState('ambos'),[graficas,setGraficas]=useState(true)
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview.url)},[preview])
  const exportar=async formato=>{const controller=new AbortController();exportRequest.current=controller;setExportError('');setBusy(true);try{const {data}=await api.get('/reporte/limpieza/'+formato,{params:{fecha,sede_id:sedeId,contenido,graficas:graficas?1:0},responseType:'blob',timeout:120000,signal:controller.signal});if(controller.signal.aborted)return;const url=URL.createObjectURL(data),nombre='HSL_cumplimiento_'+fecha+(formato==='pdf'?'.pdf':'.xlsx');if(formato==='pdf')setPreview({url,nombre});else{const a=document.createElement('a');a.href=url;a.download=nombre;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}}catch{if(!controller.signal.aborted)setExportError('No se pudo generar el reporte')}finally{if(exportRequest.current===controller){exportRequest.current=null;if(!controller.signal.aborted)setBusy(false)}}}


  useEffect(() => { if (user?.rol==='admin') api.get('/sedes').then(r=>setSedes(r.data)).catch(()=>setSedes([])) }, [])
  const [revision,setRevision]=useState(0)
  useLiveRefresh(['limpieza'],()=>setRevision(n=>n+1))
  const result=useStableQuery({revision,key:JSON.stringify([fecha,sedeId]),enabled:!!fecha,load:signal=>api.get('/reporte',{params:{fecha,...(sedeId?{sede_id:sedeId}:{})},signal}).then(r=>r.data),errorText:()=> 'No se pudo consultar el cumplimiento'});const {data:rep,loading,error}=result


  const statClr = p => p==null?'text-slate-500 dark:text-slate-400':p>=80?'text-emerald-600 dark:text-emerald-400':p>=40?'text-amber-600 dark:text-amber-400':'text-red-600 dark:text-red-400'
  const areaClr = p => p===100?'text-emerald-600 dark:text-emerald-400':p>0?'text-amber-600 dark:text-amber-400':'text-slate-300 dark:text-slate-600'
  const badgeA = a => a.estado==='completado'?'badge-green':a.estado==='en_proceso'?'badge-amber':['pendiente','no_realizado'].includes(a.estado)?'badge-red':'badge-blue'
  const lblA = a => etiquetas[a.estado]||'Sin datos'

  return (
    <div>
      {!embedded&&<PageHeader icon={BarChart3} title="Reportes de Limpieza" eyebrow="Reportes y documentos" className="mb-6 no-print"/>}
      <h2 className="hsl-report-heading text-lg font-semibold mb-3 flex items-center gap-2"><ClipboardCheck size={20}/> Cumplimiento de limpieza</h2>
      <div className="card p-4 mb-6 no-print flex gap-4 flex-wrap items-end">
        <div>
          <label className="label">Fecha</label>
          <input type="date" className="input" disabled={busy} value={fecha} onChange={e=>setFecha(e.target.value)}/>
        </div>
        {user?.rol==='admin' && sedes.length>0 && (
          <div>
            <label className="label">Sede</label>
            <select className="input" disabled={busy} value={sedeId} onChange={e=>setSedeId(e.target.value)}>
              <option value="">Todas las sedes</option>
              {sedes.map(s=><option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
        )}
      </div>

      <div className="card p-4 mb-4 hsl-report-toolbar no-print"><label><span className="label">Contenido</span><select className="input" disabled={busy} value={contenido} onChange={e=>setContenido(e.target.value)}><option value="ambos">Resumen y detalle</option><option value="resumen">Resumen</option><option value="detalle">Detalle</option></select></label><GraphOption checked={graficas} onChange={setGraficas} disabled={busy}/><div className="hsl-report-actions"><button className="btn-secondary" disabled={busy||loading||!rep||!!error} onClick={()=>exportar('excel')}><FileSpreadsheet size={17}/> Excel</button><button className="btn-primary" disabled={busy||loading||!rep||!!error} onClick={()=>exportar('pdf')}><Eye size={17}/> {busy?'Generando…':'Vista previa PDF'}</button></div></div>
      {exportError&&<p role="alert" className="text-red-700 dark:text-red-300 mb-3">{exportError}</p>}
      {error&&<p role="alert" className="text-red-700 dark:text-red-300 mb-3">{error}</p>}
      {preview&&<VisorPDF {...preview} onClose={()=>setPreview(null)}/>}
      <StableResults pending={loading} hasData={!!rep}><div className="hsl-query-status" role="status">{loading?'Actualizando…':error?'Sin actualizar':''}</div>{!rep
        ? <ResultsPlaceholder label={error?'Consulta no disponible':'Consultando cumplimiento…'} cards={['Cumplimiento general','Completados','En proceso','Pendientes']}/>
        : <>
          <div className="card p-5 mb-5">
            <div className="text-xs text-slate-400 mb-3 uppercase tracking-wide font-medium">
              {new Date(fecha+'T12:00:00').toLocaleDateString('es-HN',{weekday:'long',year:'numeric',month:'long',day:'numeric'})}
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-5">
              {[
                { icon:ClipboardCheck, label:'Cumplimiento general', value:formatoPct(rep.promedio_porcentaje), color:statClr(rep.promedio_porcentaje) },
                { icon:CheckCircle, label:'Completados',  value:rep.completados,  color:'text-emerald-600 dark:text-emerald-400' },
                { icon:Clock, label:'En proceso',   value:rep.en_proceso,   color:'text-amber-600 dark:text-amber-400' },
                { icon:AlertTriangle, label:'Pendientes',   value:rep.pendientes,   color:'text-red-600 dark:text-red-400' },
              ].map(s=>(
                <StatCard key={s.label} label={s.label} value={s.value} tone={s.color} icon={s.icon}/>
              ))}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-4">{rep.actividades_completadas} de {rep.total_actividades} actividades evaluables realizadas · {rep.no_realizados} no realizados · {rep.sin_iniciar} no iniciados · {rep.sin_asignaciones} sin actividades.</p>
          </div>

          <div className="space-y-4">
            {rep.personal.map(r => (
              <div key={r.turno_id} className="card overflow-hidden">
                <div className="flex items-center gap-4 px-5 py-4 border-b border-slate-100 dark:border-slate-700 flex-wrap">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-500 to-blue-700 text-white flex items-center justify-center text-sm font-bold shrink-0">
                    {r.personal.nombre.split(' ').map(p=>p[0]).slice(0,2).join('')}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-bold text-slate-800 dark:text-white">
                      {r.personal.nombre}
                      <span className="ml-2 text-xs bg-slate-100 dark:bg-slate-700 text-slate-400 px-2 py-0.5 rounded-full font-normal">{r.personal.turno}</span>
                    </div>
                    {user?.rol==='admin' && <div className="text-xs text-slate-400">{r.personal.sede_nombre}</div>}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-slate-400 mb-1">Promedio general</div>
                    <span className={`text-sm font-bold ${statClr(r.porcentaje_general)}`}>{formatoPct(r.porcentaje_general)}</span>
                  </div>
                </div>

                {r.asignaciones.length===0 && <div className="px-5 py-4 text-sm text-slate-400 italic">Sin asignaciones</div>}

                {r.asignaciones.map((a, idx) => (
                  <div key={a.asignacion_id} className={`px-5 py-4 ${idx<r.asignaciones.length-1?'border-b border-slate-100 dark:border-slate-700/50':''}`}>
                    <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                      <span className="text-blue-600 dark:text-blue-400 font-semibold text-sm"><HslMapPin className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {a.zona}</span>
                      <span className={badgeA(a)}>{lblA(a)}</span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-2">
                      {a.detalle_areas.map(da=>(
                        <div key={da.id} className="text-center p-2.5 bg-slate-50 dark:bg-slate-700/50 rounded-lg">
                          <div className={`text-lg font-bold ${areaClr(da.porcentaje)}`}>{formatoPct(da.porcentaje)}</div>
                          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">{da.area}</div>
                          <div className="text-xs text-slate-400">{da.completados}/{da.total}</div>
                          {da.no_realizados>0 && <div className="text-xs text-red-400">{da.no_realizados} no realiz.</div>}
                        </div>
                      ))}
                    </div>
                    {a.observacion && (
                      <div className="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 rounded-lg p-2.5 text-xs text-amber-700 dark:text-amber-400 mt-2">
                        <strong>Observación:</strong> {a.observacion}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}
            {!rep.personal.length && <div className="card p-12 text-center text-slate-400 text-sm">No hay datos para esta fecha</div>}
          </div>
        </>
      }</StableResults>
    </div>
  )
}
