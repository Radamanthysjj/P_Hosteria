import ModuleReportButton from '../components/ModuleReportButton'
import { CalendarDays as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import {useEffect,useMemo,useState} from 'react'
import api from '../lib/api'
import {askConfirm} from '../components/Feedback'
import MiniCalendar from '../components/MiniCalendar'
import {CalendarDays,UploadCloud,FileSpreadsheet,Download,GitCompare,ShieldAlert,CheckCircle2,Search,Users,RefreshCw} from 'lucide-react'
import {mesLocal,hoyLocal} from '../lib/fecha'

const opciones=[['cocina','Cocina'],['lavanderia','Lavandería'],['limpieza','Limpieza']]
const etiquetas={A:'Turno A',B:'Turno B',C:'Turno C',L:'Libre',F:'Feriado',V:'Vacaciones',IN:'Incapacidad'}
const estilos={A:'bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-200',B:'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',C:'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-200',L:'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-200',F:'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',V:'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',IN:'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200'}
const normalize=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^\p{L}\p{N} ]/gu,' ').toUpperCase().replace(/\s+/g,' ').trim()
const msg=e=>e.response?.data?.error||e.message||'Ocurrió un error.'
const periodoHoy=()=>mesLocal(new Date())

export default function RolesExcel(){
  const [servicio,setServicio]=useState('limpieza')
  const [periodo,setPeriodo]=useState(periodoHoy)
  const [archivo,setArchivo]=useState(null)
  const [descargandoPlantilla,setDescargandoPlantilla]=useState(false)
  const [preview,setPreview]=useState(null)
  const [vinculos,setVinculos]=useState({})
  const [versiones,setVersiones]=useState([])
  const [consulta,setConsulta]=useState(null)
  const [comparacion,setComparacion]=useState(null)
  const [versionSeleccionada,setVersionSeleccionada]=useState('')
  const [fecha,setFecha]=useState(hoyLocal)
  const [cobertura,setCobertura]=useState([])
  const [cargando,setCargando]=useState(false)
  const [error,setError]=useState('')
  const [exito,setExito]=useState('')
  const [vista,setVista]=useState('mensual')
  const [busqueda,setBusqueda]=useState('')
  const [marcando,setMarcando]=useState(null)
  const [estadoManual,setEstadoManual]=useState('presente')
  const [notaManual,setNotaManual]=useState('')
  const parametros={servicio,periodo}
  const refrescar=async()=>{
    const r=await api.get('/roles-excel/versiones',{params:parametros})
    setVersiones(r.data);return r.data
  }
  useEffect(()=>{
    setPreview(null);setArchivo(null);setVinculos({});setConsulta(null);setComparacion(null);setVersionSeleccionada('');setError('');setExito('')
    api.get('/roles-excel/versiones',{params:{servicio,periodo}}).then(r=>setVersiones(r.data)).catch(e=>setError(msg(e)))
  },[servicio,periodo])
  const consultar=async(version='')=>{
    setCargando(true);setError('')
    try {const r=await api.get('/roles-excel/consultar',{params:{servicio,periodo,...(version?{version}:{})}});setConsulta(r.data);setVersionSeleccionada(String(r.data.version.version));}
    catch(e){setConsulta(null);setError(msg(e))}
    finally{setCargando(false)}
  }
  const descargarPlantilla=async()=>{
    setDescargandoPlantilla(true);setError('')
    try{
      const r=await api.get('/roles-excel/plantilla',{params:{servicio,periodo},responseType:'blob'})
      const url=URL.createObjectURL(r.data)
      const a=document.createElement('a');a.href=url;a.download=`Plantilla-Rol-${servicio}-${periodo}.xlsx`;document.body.appendChild(a);a.click();a.remove()
      setTimeout(()=>URL.revokeObjectURL(url),1500)
    }catch(e){
      let detalle='No se pudo generar la plantilla.'
      try{if(e.response?.data instanceof Blob){const t=await e.response.data.text();detalle=JSON.parse(t).error||detalle}}catch{}
      setError(detalle)
    }finally{setDescargandoPlantilla(false)}
  }
  const importarArchivo=async()=>{
    if(!archivo)return setError('Seleccioná un Excel .xlsx.')
    setCargando(true);setError('');setPreview(null);setExito('')
    try{
      const f=new FormData();f.append('servicio',servicio);f.append('periodo',periodo);f.append('archivo',archivo)
      const r=await api.post('/roles-excel/preview',f)
      setPreview(r.data)
      const m={};for(const p of r.data.personas)if(p.personal_id)m[normalize(p.nombre_excel)]=String(p.personal_id)
      setVinculos(m)
    }catch(e){setError(msg(e))}finally{setCargando(false)}
  }
  const duplicados=useMemo(()=>{
    const ids=Object.values(vinculos).filter(Boolean)
    return new Set(ids.filter((id,i)=>ids.indexOf(id)!==i))
  },[vinculos])
  const faltan=preview?.personas.filter(p=>!vinculos[normalize(p.nombre_excel)]).length||0
  const confirmar=async()=>{
    if(!preview||faltan||duplicados.size)return
    if(!await askConfirm(`¿Guardar el rol de ${servicio} correspondiente a ${periodo}, con ${preview.personas.length} trabajadores? ${versiones.length?'Se conservará la versión anterior.':''} Las asistencias y ausencias permanecerán sin cambios.`))return
    setCargando(true);setError('');setExito('')
    try{
      const f=new FormData();f.append('servicio',servicio);f.append('periodo',periodo);f.append('archivo',archivo);f.append('vinculos',JSON.stringify(vinculos))
      const r=await api.post('/roles-excel/importar',f)
      setExito(`Rol guardado: versión ${r.data.version}, ${r.data.empleados} empleados y ${r.data.dias} asignaciones.`)
      setPreview(null);setArchivo(null);setVinculos({})
      await refrescar();await consultar()
    }catch(e){setError(msg(e))}finally{setCargando(false)}
  }
  const comparar=async()=>{
    setCargando(true);setError('')
    try{const r=await api.get('/roles-excel/comparar',{params:parametros});setComparacion(r.data)}catch(e){setError(msg(e))}finally{setCargando(false)}
  }
  const bajarPDF=async()=>{
    if(!versionSeleccionada)return
    setError('')
    try{
      const r=await api.get('/roles-excel/reporte/pdf',{params:{servicio,periodo,version:versionSeleccionada},responseType:'blob'})
      const url=URL.createObjectURL(r.data),a=document.createElement('a');a.href=url;a.download=`Rol-${servicio}-${periodo}-v${versionSeleccionada}.pdf`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(e){setError('No se pudo descargar el PDF institucional. '+msg(e))}
  }
  const bajar=async v=>{
    setError('')
    try{
      const r=await api.get(`/roles-excel/original/${v}`,{params:parametros,responseType:'blob'})
      const url=URL.createObjectURL(r.data);const a=document.createElement('a');a.href=url;a.download=`Rol-${servicio}-${periodo}-v${v}.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
    }catch(e){setError('No se pudo descargar el Excel original. '+msg(e))}
  }
  const verDia=async()=>{
    setCargando(true);setError('')
    try{const r=await api.get('/roles-excel/cobertura',{params:{fecha}});setCobertura(r.data);setVista('diaria')}catch(e){setError(msg(e))}finally{setCargando(false)}
  }
  const guardarAsistencia=async()=>{
    if(!marcando)return
    setCargando(true);setError('')
    try{
      await api.post('/roles-excel/asistencia-manual',{personal_id:marcando.personal_id,fecha,servicio:marcando.servicio,estado:estadoManual,nota:notaManual})
      setMarcando(null);setNotaManual('');await verDia()
    }catch(e){setError(msg(e))}finally{setCargando(false)}
  }
  const agrupados=useMemo(()=>{
    if(!consulta)return []
    const grupos=new Map()
    for(const d of consulta.dias){if(!grupos.has(d.personal_id))grupos.set(d.personal_id,{id:d.personal_id,nombre:d.nombre_actual,dias:{}});grupos.get(d.personal_id).dias[Number(d.fecha.slice(-2))]=d.codigo}
    return [...grupos.values()].filter(p=>normalize(p.nombre).includes(normalize(busqueda)))
  },[consulta,busqueda])
  const numeroDias=Number(periodo.slice(0,4))&&Number(periodo.slice(5,7))?new Date(Number(periodo.slice(0,4)),Number(periodo.slice(5,7)),0).getDate():30
  const field='rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 px-3 py-2 min-h-[40px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500'
  return <div className="space-y-6 pb-10 text-slate-800 dark:text-slate-100">
    <PageHeader icon={HeaderIcon} title="Roles mensuales de turnos" eyebrow="Gestión del personal"><ModuleReportButton type="roles" initial={{servicio,periodo,version:versionSeleccionada}}/></PageHeader>
    <div className="card p-5 space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <label className="space-y-2"><span className="text-sm font-semibold">Servicio</span><select className={field+' w-full'} value={servicio} onChange={e=>setServicio(e.target.value)}>{opciones.map(([v,n])=><option value={v} key={v}>{n}</option>)}</select></label>
        <div className="space-y-2"><span className="text-sm font-semibold">Mes de referencia</span><MiniCalendar mode="month" value={periodo} onSelect={setPeriodo}/></div>
        <div className="flex items-end"><p className="text-xs text-slate-500 dark:text-slate-400">Seleccioná el período y verificá la información antes de confirmar.</p></div>
      </div>
      <div className="border-t border-slate-200 dark:border-slate-700 pt-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-900/20 p-3">
          <div className="flex-1 min-w-48"><p className="font-semibold text-sm text-slate-800 dark:text-slate-100">Plantilla Excel del mes seleccionado</p><p className="text-xs text-slate-600 dark:text-slate-300 mt-1">Descargá una plantilla vacía para {opciones.find(o=>o[0]===servicio)?.[1]}. También podés importar tus archivos habituales.</p></div>
          <button className="btn-secondary inline-flex items-center gap-2" type="button" onClick={descargarPlantilla} disabled={descargandoPlantilla}><Download size={17}/>{descargandoPlantilla?'Generando...':'Descargar plantilla Excel'}</button>
        </div>
        <label className="block text-sm font-semibold">Archivo Excel real (.xlsx, máximo 6 MB)</label>
        <input type="file" accept=".xlsx" className="block w-full text-sm file:mr-4 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white" onChange={e=>{setArchivo(e.target.files?.[0]||null);setPreview(null)}}/>
        <button className="btn-primary inline-flex items-center gap-2" onClick={importarArchivo} disabled={cargando||!archivo}><UploadCloud size={17}/> {cargando?'Procesando...':'Revisar Excel antes de guardar'}</button>
      </div>
    </div>
    {error&&<div role="alert" className="rounded-xl p-4 bg-red-50 dark:bg-red-900/30 text-red-800 dark:text-red-200 border border-red-200 dark:border-red-700">{error}</div>}
    {exito&&<div role="status" className="rounded-xl p-4 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-700">{exito}</div>}
    {preview&&<section className="card p-5 space-y-4">
      <h2 className="font-bold text-lg flex items-center gap-2"><Users size={20}/> Conciliación de personal · {preview.personas.length} empleados</h2>
      <p className="text-sm text-slate-500 dark:text-slate-400">Las coincidencias exactas se proponen automáticamente. Revisá los nombres antes de guardar: un empleado no puede corresponder a dos filas.</p>
      {!!preview.alertas.length&&<p className="text-sm text-amber-700 dark:text-amber-300"><ShieldAlert size={16} className="inline"/> {preview.alertas.length} días sin asignación. No se importarán como asistencia ni como ausencias.</p>}
      <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left bg-slate-100 dark:bg-slate-800"><tr><th className="p-3">Nombre en Excel</th><th className="p-3">Vincular con empleado existente</th><th className="p-3">Estado</th></tr></thead><tbody>{preview.personas.map(p=>{const key=normalize(p.nombre_excel),id=vinculos[key]||'';return <tr className="border-b border-slate-200 dark:border-slate-700" key={key}><td className="p-3">{p.nombre_excel}</td><td className="p-3"><select aria-label={`Empleado correspondiente a ${p.nombre_excel}`} className={field+' w-full max-w-md'} value={id} onChange={e=>setVinculos(m=>({...m,[key]:e.target.value}))}><option value="">Seleccionar empleado...</option>{preview.empleados.map(e=><option key={e.id} value={e.id}>{e.nombre}{e.departamento?' · '+e.departamento:''}</option>)}</select></td><td className="p-3">{!id?<span className="text-amber-700 dark:text-amber-300">Pendiente</span>:duplicados.has(id)?<span className="text-red-600 dark:text-red-300">Duplicado</span>:<span className="text-emerald-700 dark:text-emerald-300">Vinculado</span>}</td></tr>})}</tbody></table></div>
      <div className="flex flex-wrap justify-between items-center gap-3"><p className="text-sm">Sin vincular: <strong>{faltan}</strong> · Duplicados: <strong>{duplicados.size}</strong></p><button className="btn-primary" disabled={cargando||!!faltan||!!duplicados.size} onClick={confirmar}>Confirmar y guardar nueva versión</button></div>
    </section>}
    <section className="card p-5 space-y-4">
      <h2 className="text-lg font-bold flex items-center gap-2"><FileSpreadsheet size={20}/> Consultar roles guardados</h2>
      <div className="flex gap-2 flex-wrap items-center"><button className="btn-secondary inline-flex items-center gap-2" onClick={()=>consultar()} disabled={cargando}><Search size={16}/> Consultar rol vigente</button><button className="btn-secondary inline-flex items-center gap-2" onClick={comparar} disabled={cargando||versiones.length<2}><GitCompare size={16}/> Comparar dos últimas versiones</button><span className="text-sm text-slate-500 dark:text-slate-400">{versiones.length} versión(es)</span></div>
      {!!versiones.length&&<div className="flex flex-wrap gap-2">{versiones.map(v=><div className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 p-2" key={v.id}><button onClick={()=>consultar(v.version)} className="text-sm font-semibold hover:underline">Versión {v.version}</button><button title="Descargar archivo Excel original" aria-label={`Descargar versión ${v.version}`} onClick={()=>bajar(v.version)} className="text-blue-600 dark:text-blue-300"><Download size={16}/></button></div>)}</div>}
      {!!comparacion&&<div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 space-y-2"><h3 className="font-semibold">Diferencias de las últimas versiones</h3>{comparacion.mensaje?<p className="text-sm">{comparacion.mensaje}</p>:<><p className="text-sm">{comparacion.cambios.length} asignaciones cambiadas</p><div className="max-h-56 overflow-auto text-sm">{comparacion.cambios.map((x,i)=><p className="py-1 border-b border-slate-100 dark:border-slate-700" key={i}>{x.nombre} · {x.fecha}: {x.anterior||'sin registro'} → {x.nuevo||'sin registro'}</p>)}</div></>}</div>}
      {consulta&&<div className="space-y-3"><div className="flex items-center flex-wrap gap-3"><p className="text-sm font-semibold">Versión {versionSeleccionada} · {agrupados.length} empleados</p><button className="btn-secondary btn-sm flex items-center gap-2" onClick={bajarPDF}><Download size={15}/> PDF institucional</button></div><div className="flex flex-wrap gap-2">{Object.entries(etiquetas).map(([k,n])=><span className={`rounded-md px-2 py-1 text-xs ${estilos[k]}`} key={k}>{k}: {n}</span>)}</div>
        {(consulta.conflictos.length>0||consulta.sin_registro.length>0)&&<div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/25 text-amber-900 dark:text-amber-200 text-sm"><ShieldAlert className="inline mr-2" size={18}/>{consulta.conflictos.length} conflictos con Ausentismo · {consulta.sin_registro.length} días V/IN sin registro correspondiente. Revisar manualmente; no se cambió ningún dato.</div>}
        <input className={field+' w-full md:w-80'} placeholder="Buscar empleado..." value={busqueda} onChange={e=>setBusqueda(e.target.value)}/>
        <div className="overflow-x-auto"><table className="text-xs whitespace-nowrap border-collapse"><thead><tr><th className="sticky left-0 z-10 bg-slate-100 dark:bg-slate-800 p-2 text-left min-w-52">Empleado</th>{Array.from({length:numeroDias},(_,i)=><th key={i} className="p-2 border border-slate-200 dark:border-slate-700">{i+1}</th>)}</tr></thead><tbody>{agrupados.map(p=><tr key={p.id}><th className="sticky left-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-2 text-left">{p.nombre}</th>{Array.from({length:numeroDias},(_,i)=>{const c=p.dias[i+1];return <td key={i} className="border border-slate-200 dark:border-slate-700 p-1"><span className={'inline-flex justify-center min-w-6 rounded px-1.5 py-1 '+(estilos[c]||'')}>{c||'—'}</span></td>})}</tr>)}</tbody></table></div>
      </div>}
    </section>
    <section className="card p-5 space-y-3"><h2 className="font-bold text-lg">Consulta diaria de programación y ausentismo</h2><div className="flex gap-2 flex-wrap items-end"><label className="text-sm font-semibold">Fecha <input className={field+' block mt-1'} type="date" value={fecha} onChange={e=>setFecha(e.target.value)}/></label><button className="btn-primary" disabled={cargando} onClick={verDia}>Consultar día</button></div>
      {vista==='diaria'&&<div className="grid grid-cols-2 lg:grid-cols-4 gap-2">{[
        ['Programados',cobertura.filter(x=>['A','B','C'].includes(x.codigo)).length],
        ['Marcados manualmente',cobertura.filter(x=>Boolean(x.asistencia_manual)).length],
        ['Pendientes de marcar',cobertura.filter(x=>['A','B','C'].includes(x.codigo)&&!x.asistencia_manual).length],
        ['Con incidencia registrada',cobertura.filter(x=>Boolean(x.tipo_ausencia)).length]
      ].map(([t,n])=><div className="rounded-xl border border-slate-200 dark:border-slate-700 p-3" key={t}><p className="text-xs text-slate-500 dark:text-slate-400">{t}</p><p className="text-2xl font-bold mt-1">{n}</p></div>)}</div>}
      {vista==='diaria'&&<div className="overflow-auto"><table className="text-sm w-full"><thead className="bg-slate-100 dark:bg-slate-800"><tr>{['Servicio','Empleado','Turno / situación','Asistencia manual','Ausentismo'].map(k=><th className="p-2 text-left" key={k}>{k}</th>)}<th className="p-2 text-left">Acción manual</th></tr></thead><tbody>{cobertura.map((d,i)=><tr key={i} className="border-b border-slate-200 dark:border-slate-700"><td className="p-2 capitalize">{d.servicio}</td><td className="p-2">{d.nombre}</td><td className="p-2"><span className={'rounded px-2 py-1 '+estilos[d.codigo]}>{etiquetas[d.codigo]}</span></td><td className="p-2">{d.asistencia_manual||'Sin marcación'}</td><td className="p-2">{d.tipo_ausencia?`${d.tipo_ausencia} (${d.estado_ausencia})`:'—'}</td><td className="p-2">{['A','B','C'].includes(d.codigo)&&<button className="btn-secondary btn-sm" onClick={()=>{setMarcando(d);setEstadoManual(d.asistencia_manual||'presente');setNotaManual('')}}>{d.asistencia_manual?'Corregir marcación':'Marcar asistencia'}</button>}</td></tr>)}</tbody></table>{!cobertura.length&&<p className="text-sm mt-3 text-slate-500 dark:text-slate-400">No hay programación importada vigente para esta fecha.</p>}</div>}
    </section>
    {marcando&&<div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true"><div className="card p-5 w-full max-w-md space-y-4">
      <h3 className="font-bold text-lg">Confirmar asistencia manual</h3><p className="text-sm">{marcando.nombre} · {fecha} · {etiquetas[marcando.codigo]}</p>
      {marcando.tipo_ausencia&&<p className="text-sm text-amber-800 dark:text-amber-300">Atención: registra {marcando.tipo_ausencia} ({marcando.estado_ausencia}). Revisá antes de marcar; esta acción no modifica Ausentismo.</p>}
      <label className="block text-sm font-semibold space-y-1">Estado<select className={field+' w-full'} value={estadoManual} onChange={e=>setEstadoManual(e.target.value)}><option value="presente">Presente</option><option value="tardanza">Tardanza</option><option value="ausente">Ausente</option></select></label>
      <label className="block text-sm font-semibold space-y-1">Observación<textarea className={field+' w-full'} rows={2} value={notaManual} onChange={e=>setNotaManual(e.target.value)} placeholder="Motivo, incidencia, justificación (si procede)"/></label>
      <div className="flex justify-end gap-2"><button className="btn-secondary" onClick={()=>setMarcando(null)}>Cancelar</button><button className="btn-primary" disabled={cargando||Boolean(marcando.tipo_ausencia&&!notaManual.trim())} onClick={guardarAsistencia}>Guardar marcación</button></div>
    </div></div>}
    <p className="text-xs text-slate-500 dark:text-slate-400">Importar un rol no crea ni modifica asistencias, vacaciones, incapacidades o permisos. Los estados de asistencia se registran manualmente desde Asistencia o mediante el botón de marcación de esta consulta diaria.</p>
  </div>
}
