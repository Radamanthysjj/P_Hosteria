import { notify, askConfirm } from './Feedback'
import {useCallback,useEffect,useRef,useState} from 'react'
import {Paperclip,Upload,Eye,Download,Trash2,FileText,FileImage,FileSpreadsheet,RefreshCw,ShieldCheck,Search,FileUp,AlertCircle,CheckCircle2} from 'lucide-react'
import api from '../lib/api'

const fmtBytes = bytes => !bytes?'—':bytes<1024*1024?`${(bytes/1024).toFixed(1)} KB`:`${(bytes/1024/1024).toFixed(1)} MB`
const archivoIcono = mime => mime?.startsWith('image/')?FileImage:mime?.includes('excel')||mime?.includes('spreadsheet')?FileSpreadsheet:FileText
const descargarBlob = (blob, nombre) => {
 const url=URL.createObjectURL(blob), link=document.createElement('a')
 link.href=url;link.download=nombre||'documento';document.body.appendChild(link);link.click();link.remove()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
}

export default function DocumentosAdjuntos({entidad,entidadId,central=false,soloLectura=false}) {
 const fileRef=useRef(null)
 const [documentos,setDocumentos]=useState([])
 const [cargando,setCargando]=useState(false)
 const [subiendo,setSubiendo]=useState(false)
 const [error,setError]=useState('')
 const [exito,setExito]=useState('')
 const [descripcion,setDescripcion]=useState('')
 const [buscar,setBuscar]=useState('')
 const [filtro,setFiltro]=useState(entidad||'')
 const cargar=useCallback(async()=>{
  if(!central&&(!entidad||!entidadId))return
  setCargando(true);setError('')
  try {const r=await api.get('/documentos',{params:central?{entidad:filtro||undefined,buscar:buscar||undefined}:{entidad,entidad_id:entidadId}});setDocumentos(r.data||[])}
  catch(e){setError(e.response?.data?.error||'No se pudieron cargar los documentos')}
  finally{setCargando(false)}
 },[central,entidad,entidadId,filtro,buscar])
 useEffect(()=>{cargar()},[cargar])
 const subir=async(e)=>{
  const files=Array.from(e.target.files||[])
  if(!files.length)return
  if(files.some(f=>f.size>15*1024*1024)){setError('El tamaño máximo por archivo es 15 MB');e.target.value='';return}
  setSubiendo(true);setError('');setExito('')
  try{for(const f of files){const body=new FormData();body.append('archivo',f);body.append('entidad',entidad);body.append('entidad_id',String(entidadId));body.append('descripcion',descripcion);await api.post('/documentos',body)}
   setExito(`${files.length} documento(s) guardado(s)`);setDescripcion('');await cargar()
  }catch(err){setError(err.response?.data?.error||'No se pudo adjuntar uno de los documentos')}
  finally{setSubiendo(false);if(fileRef.current)fileRef.current.value=''}
 }
 const abrir=async(doc,download)=>{setError('');try{const r=await api.get(`/documentos/${doc.id}/contenido`,{params:download?{descargar:1}:{},responseType:'blob'});if(download)descargarBlob(r.data,doc.nombre_orig);else{const url=URL.createObjectURL(r.data);window.open(url,'_blank','noopener,noreferrer');setTimeout(()=>URL.revokeObjectURL(url),60000)}}catch(e){setError('No se pudo recuperar el documento. Comprobá los permisos.')}}
 const retirar=async(doc)=>{if(!(await askConfirm(`¿Retirar ${doc.nombre_orig} de la lista? El archivo se conservará para auditoría.`)))return;setError('');try{await api.delete(`/documentos/${doc.id}`);await cargar()}catch(e){setError(e.response?.data?.error||'No se pudo retirar el documento')}}
 return <section className="card p-4 sm:p-6 space-y-4 min-w-0" aria-label="Documentos adjuntos">
  <div className="flex flex-wrap items-start justify-between gap-3"><div className="flex gap-3 items-start min-w-0"><span className="w-11 h-11 rounded-xl bg-sky-50 dark:bg-sky-950 text-sky-700 dark:text-sky-300 grid place-items-center shrink-0"><Paperclip size={21}/></span><div><h3 className="font-bold text-lg text-slate-900 dark:text-white">{central?'Gestión documental':'Documentos adjuntos'}</h3><p className="text-sm text-slate-500 dark:text-slate-400">{central?'Consulta los documentos vinculados a todos los inventarios y solicitudes.':'Facturas, solicitudes firmadas, órdenes y evidencias relacionadas con este registro.'}</p></div></div><button className="btn-secondary btn-sm" type="button" onClick={cargar} disabled={cargando}><RefreshCw size={16}/> Actualizar</button></div>
  {central?<div className="grid grid-cols-1 md:grid-cols-[220px_1fr] gap-3"><label className="text-sm">Tipo de registro<select className="input mt-1" value={filtro} onChange={e=>setFiltro(e.target.value)}><option value="">Todos</option><option value="solicitud">Solicitudes</option><option value="recepcion">Recepciones</option><option value="inventario_item">Artículos</option><option value="inventario_movimiento">Movimientos</option></select></label><label className="text-sm">Buscar documento<div className="relative mt-1"><Search size={16} className="absolute left-3 top-3 text-slate-400"/><input className="input pl-9" value={buscar} onChange={e=>setBuscar(e.target.value)} placeholder="Nombre o descripción"/></div></label></div>:!soloLectura&&<div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50/70 dark:bg-slate-900/30 p-4 space-y-3"><div className="flex flex-wrap items-center gap-3"><div className="flex-1 min-w-[200px]"><label className="label" htmlFor={`descripcion-doc-${entidad}`}>Descripción (opcional)</label><input id={`descripcion-doc-${entidad}`} className="input" maxLength={300} placeholder="Ej. Factura del proveedor" value={descripcion} onChange={e=>setDescripcion(e.target.value)}/></div><input ref={fileRef} type="file" multiple className="sr-only" accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.doc,.docx,.xls,.xlsx" onChange={subir}/><button type="button" className="btn-primary self-end min-h-[44px]" disabled={subiendo} onClick={()=>fileRef.current?.click()}><FileUp size={18}/>{subiendo?'Subiendo…':'Adjuntar documentos'}</button></div><p className="text-xs text-slate-500 dark:text-slate-400 flex gap-2 items-center"><ShieldCheck size={15}/> Máximo 15 MB por archivo. Acceso autenticado y registro de operaciones.</p></div>}
  {error&&<p role="alert" className="text-sm text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/30 p-3 rounded-lg flex gap-2"><AlertCircle size={17}/>{error}</p>}{exito&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300 flex gap-2"><CheckCircle2 size={17}/>{exito}</p>}
  {cargando?<p className="text-sm text-slate-500 dark:text-slate-300">Cargando documentos…</p>:!documentos.length?<div className="py-8 text-center text-slate-500 dark:text-slate-400 text-sm border border-slate-200 dark:border-slate-700 rounded-xl"><Paperclip className="mx-auto mb-2" size={24}/>{central?'No hay documentos que coincidan con la búsqueda.':'Este registro todavía no tiene documentos adjuntos.'}</div>:<div className="grid grid-cols-1 xl:grid-cols-2 gap-3">{documentos.map(doc=>{const Icono=archivoIcono(doc.mimetype);return <article key={doc.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3 flex gap-3 min-w-0 items-center"><span className="w-10 h-10 bg-slate-100 dark:bg-slate-800 rounded-lg grid place-items-center shrink-0"><Icono size={20}/></span><div className="flex-1 min-w-0"><p title={doc.nombre_orig} className="font-semibold text-sm truncate">{doc.nombre_orig}</p><p className="text-xs text-slate-500 dark:text-slate-400 truncate">{central?`${doc.entidad} #${doc.entidad_id} · `:''}{fmtBytes(doc.tamano)} · {doc.usuario_nombre||'Usuario'}</p>{doc.descripcion&&<p className="text-xs text-slate-500 truncate dark:text-slate-300">{doc.descripcion}</p>}</div><div className="flex flex-wrap gap-1 shrink-0"><button type="button" className="btn-secondary btn-sm" title="Visualizar" aria-label={`Visualizar ${doc.nombre_orig}`} onClick={()=>abrir(doc,false)}><Eye size={16}/></button><button type="button" className="btn-secondary btn-sm" title="Descargar" aria-label={`Descargar ${doc.nombre_orig}`} onClick={()=>abrir(doc,true)}><Download size={16}/></button>{!soloLectura&&<button type="button" className="btn-danger btn-sm" title="Retirar de lista" aria-label={`Retirar ${doc.nombre_orig}`} onClick={()=>retirar(doc)}><Trash2 size={16}/></button>}</div></article>})}</div>}
 </section>
}
