import { FolderOpen as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useEffect, useRef, useState } from 'react'
import { FolderOpen, Upload, FileText, FileSpreadsheet, Image as ImageIcon, Trash2, Eye, Download, CheckCircle2, X, Search, ShieldCheck, Paperclip, RefreshCw } from 'lucide-react'
import api from '../lib/api'
import { notify, askConfirm } from '../components/Feedback'
import DocumentosAdjuntos from '../components/DocumentosAdjuntos'

const SERVICIOS=[['general','General'],['cocina','Cocina'],['limpieza','Limpieza'],['lavanderia','Lavandería'],['sastreria','Sastrería']]
const CATEGORIAS=[['administrativo','Documento administrativo'],['fotografia','Fotografía'],['informes','Informe'],['otro','Otro documento']]
const maxBytes=20*1024*1024
const size=n=>n>=1048576?`${(n/1048576).toFixed(1)} MB`:`${(n/1024).toFixed(0)} KB`

export default function Archivos(){
  const [archivos,setArchivos]=useState([])
  const [servicio,setServicio]=useState('general')
  const [categoria,setCategoria]=useState('administrativo')
  const [descripcion,setDescripcion]=useState('')
  const [archivo,setArchivo]=useState(null)
  const [filtroServicio,setFiltroServicio]=useState('')
  const [filtroTipo,setFiltroTipo]=useState('')
  const [busqueda,setBusqueda]=useState('')
  const [cargando,setCargando]=useState(false)
  const [guardando,setGuardando]=useState(false)
  const [error,setError]=useState('')
  const [mensaje,setMensaje]=useState('')
  const [preview,setPreview]=useState(null)
  const fileRef=useRef(null)
  const urlsRef=useRef(new Set())

  const cargar=async()=>{
    setCargando(true);setError('')
    try{const r=await api.get('/archivos');setArchivos(Array.isArray(r.data)?r.data:[])}
    catch(e){setError(e.response?.data?.error||'No se pudo consultar la biblioteca de archivos.')}
    finally{setCargando(false)}
  }
  useEffect(()=>{cargar();return()=>{for(const url of urlsRef.current)URL.revokeObjectURL(url)}},[])
  const limpiar=()=>{setArchivo(null);setDescripcion('');if(fileRef.current)fileRef.current.value=''}
  const seleccionar=e=>{
    const f=e.target.files?.[0]
    if(!f)return
    if(f.size>maxBytes){notify('El archivo supera el límite de 20 MB.');e.target.value='';return}
    setArchivo(f);setMensaje('');setError('')
  }
  const guardar=async()=>{
    if(!archivo||guardando)return
    setGuardando(true);setError('');setMensaje('')
    try{
      const data=new FormData()
      data.append('archivo',archivo)
      data.append('descripcion',descripcion.trim())
      data.append('servicio',servicio)
      data.append('categoria_documental',categoria)
      await api.post('/archivos',data)
      limpiar()
      setMensaje('Archivo guardado correctamente en la biblioteca.')
      notify('Archivo guardado correctamente.','success')
      await cargar()
    }catch(e){setError(e.response?.data?.error||'No se pudo guardar el archivo. Revisá tus permisos y la conexión.')}
    finally{setGuardando(false)}
  }
  const obtener=async(a,descargar=false)=>{
    try{
      const r=await api.get(`/archivos/${a.id}/contenido${descargar?'?descargar=1':''}`,{responseType:'blob'})
      const url=URL.createObjectURL(r.data);urlsRef.current.add(url)
      if(!descargar&&a.tipo==='foto')setPreview({nombre:a.nombre_orig,url})
      else if(!descargar&&a.mimetype==='application/pdf')window.open(url,'_blank','noopener,noreferrer')
      else{const link=document.createElement('a');link.href=url;link.download=a.nombre_orig||'documento';document.body.appendChild(link);link.click();link.remove()}
      setTimeout(()=>{if(preview?.url!==url){URL.revokeObjectURL(url);urlsRef.current.delete(url)}},60000)
    }catch(e){notify(e.response?.data?.error||'No se pudo recuperar el archivo. Revisá tus permisos.')}
  }
  const cerrarPreview=()=>{if(preview){URL.revokeObjectURL(preview.url);urlsRef.current.delete(preview.url)}setPreview(null)}
  const eliminar=async a=>{
    if(!(await askConfirm(`¿Quitar «${a.nombre_orig}» de la biblioteca? Se conservará en el historial y en los respaldos.`)))return
    try{await api.delete(`/archivos/${a.id}`);setMensaje('Archivo archivado. Se conserva la trazabilidad.');await cargar()}
    catch(e){notify(e.response?.data?.error||'No se pudo archivar el documento.')}
  }
  const listados=archivos.filter(a=>(!filtroServicio||(a.servicio||'general')===filtroServicio)&&(!filtroTipo||a.tipo===filtroTipo)&&(!busqueda||`${a.nombre_orig} ${a.descripcion||''} ${a.usuario_nombre||''}`.toLowerCase().includes(busqueda.toLowerCase())))
  return <div className="space-y-5 text-slate-800 dark:text-slate-100">
    <PageHeader icon={HeaderIcon} title="Gestión de Archivos" eyebrow="Reportes y documentos"></PageHeader>
    <div className="rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30 p-3 text-sm flex gap-2"><ShieldCheck className="shrink-0 text-blue-600 dark:text-blue-300" size={19}/><p>Los documentos generales se organizan aquí. Las fotografías de antes y después de actividades se registran en <strong>Evidencias de Limpieza</strong>, vinculadas a cada trabajo.</p></div>
    {error&&<div role="alert" className="p-3 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/20 text-red-700 dark:text-red-300 text-sm">{error}</div>}
    {mensaje&&<div role="status" className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300 text-sm flex items-center gap-2"><CheckCircle2 size={17}/>{mensaje}</div>}
    <section className="card p-5 space-y-4">
      <div className="flex gap-2 items-center"><Upload size={19} className="text-blue-500"/><h2 className="font-semibold">Agregar archivo a la biblioteca</h2></div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <label className="text-sm font-medium">Servicio<select className="input mt-1 w-full" value={servicio} onChange={e=>setServicio(e.target.value)}>{SERVICIOS.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
        <label className="text-sm font-medium">Categoría documental<select className="input mt-1 w-full" value={categoria} onChange={e=>setCategoria(e.target.value)}>{CATEGORIAS.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label>
        <label className="text-sm font-medium md:col-span-2">Descripción (opcional)<input maxLength={300} className="input mt-1 w-full" value={descripcion} onChange={e=>setDescripcion(e.target.value)} placeholder="Describí brevemente el documento"/></label>
      </div>
      <label className="flex cursor-pointer flex-col items-center justify-center border-2 border-dashed border-slate-300 dark:border-slate-600 rounded-xl p-6 gap-2 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-500 transition-colors text-center">
        <Paperclip size={26} className="text-blue-600 dark:text-blue-300"/>
        <span className="font-semibold text-sm">{archivo?archivo.name:'Seleccionar un archivo'}</span>
        <span className="text-xs text-slate-500 dark:text-slate-400">PDF, imágenes, Word y Excel · Máximo 20 MB</span>
        {archivo&&<span className="text-xs text-blue-600 dark:text-blue-300">{size(archivo.size)} · Listo para guardar</span>}
        <input ref={fileRef} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,image/gif,.pdf,.doc,.docx,.xls,.xlsx" onChange={seleccionar}/>
      </label>
      <div className="flex flex-wrap items-center justify-end gap-2"><button type="button" className="btn-secondary inline-flex gap-2 items-center" onClick={limpiar} disabled={guardando}><X size={16}/> Cancelar</button><button type="button" className="btn-primary inline-flex gap-2 items-center" onClick={guardar} disabled={!archivo||guardando}><Upload size={16}/>{guardando?'Guardando...':'Guardar archivo'}</button></div>
    </section>
    <section className="card p-5 space-y-4">
      <div className="flex flex-wrap gap-3 justify-between items-center"><div className="flex gap-2 items-center"><FolderOpen size={19} className="text-blue-500"/><h2 className="font-semibold">Biblioteca de documentos <span className="text-slate-500 dark:text-slate-400 font-normal text-sm">({listados.length})</span></h2></div><button className="btn-secondary btn-sm inline-flex items-center gap-2" onClick={cargar}><RefreshCw size={15}/> Actualizar</button></div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3"><label className="text-sm">Servicio<select className="input mt-1 w-full" value={filtroServicio} onChange={e=>setFiltroServicio(e.target.value)}><option value="">Todos los servicios</option>{SERVICIOS.map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label className="text-sm">Tipo<select className="input mt-1 w-full" value={filtroTipo} onChange={e=>setFiltroTipo(e.target.value)}><option value="">Todos</option><option value="foto">Imágenes</option><option value="documento">Documentos</option></select></label><label className="text-sm">Buscar<div className="relative mt-1"><Search size={16} className="absolute left-3 top-3 text-slate-500"/><input className="input w-full pl-9" value={busqueda} onChange={e=>setBusqueda(e.target.value)} placeholder="Nombre o descripción"/></div></label></div>
      {cargando?<p className="text-sm text-slate-500">Cargando archivos...</p>:!listados.length?<p className="py-7 text-center text-sm text-slate-500 dark:text-slate-400">No hay documentos para los filtros seleccionados.</p>:<div className="divide-y divide-slate-200 dark:divide-slate-700">{listados.map(a=><div key={a.id} className="flex flex-wrap sm:flex-nowrap items-center gap-3 py-3"><div className="bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-300 p-3 rounded-xl">{a.tipo==='foto'?<ImageIcon size={22}/>:a.mimetype?.includes('spreadsheet')||a.mimetype?.includes('excel')?<FileSpreadsheet size={22}/>:<FileText size={22}/>}</div><div className="min-w-0 flex-1"><p className="text-sm font-semibold truncate">{a.nombre_orig}</p><p className="text-xs text-slate-500 dark:text-slate-400 truncate">{SERVICIOS.find(([v])=>v===(a.servicio||'general'))?.[1]||'General'} · {a.descripcion||'Sin descripción'}</p><p className="text-xs text-slate-500 dark:text-slate-400">{size(a.tamano||0)} · {new Date(a.fecha).toLocaleDateString('es-HN')}</p></div><div className="flex gap-2 shrink-0"><button className="btn-secondary btn-sm inline-flex items-center gap-1" onClick={()=>obtener(a)} title="Visualizar"><Eye size={15}/> Ver</button><button className="btn-secondary btn-sm inline-flex items-center gap-1" onClick={()=>obtener(a,true)} title="Descargar"><Download size={15}/><span className="hidden sm:inline">Descargar</span></button><button className="btn-secondary btn-sm text-red-600 dark:text-red-300 inline-flex items-center gap-1" onClick={()=>eliminar(a)} title="Archivar"><Trash2 size={15}/></button></div></div>)}</div>}
    </section>
    <DocumentosAdjuntos central soloLectura />
    {preview&&<div role="dialog" aria-modal="true" aria-label="Vista previa de fotografía" className="fixed inset-0 z-[999] flex items-center justify-center bg-slate-950/80 p-4" onClick={cerrarPreview}><div className="relative max-w-5xl max-h-[90vh]" onClick={e=>e.stopPropagation()}><button className="absolute -top-10 right-0 text-white flex items-center gap-2" onClick={cerrarPreview}><X size={19}/> Cerrar</button><img src={preview.url} alt={preview.nombre} className="max-h-[80vh] max-w-full object-contain rounded-xl"/><p className="text-center text-sm text-white mt-2">{preview.nombre}</p></div></div>}
  </div>
}
