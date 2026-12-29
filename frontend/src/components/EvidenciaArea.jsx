import { useEffect, useState } from 'react'
import api from '../lib/api'
import { Camera, ShieldCheck, AlertTriangle, Upload, Image as ImageIcon, RefreshCw } from 'lucide-react'

// Al preparar la imagen en el navegador se limita tamaño y se descartan metadatos
// EXIF (incluida ubicación GPS). Nunca comprueba por sí misma si aparecen pacientes.
async function prepararFoto(file){
  if(!file || !['image/jpeg','image/png','image/webp'].includes(file.type))throw new Error('Seleccioná una imagen JPG, PNG o WEBP.')
  const url=URL.createObjectURL(file)
  try{
    const img=await new Promise((resolve,reject)=>{
      const el=new Image();el.onload=()=>resolve(el);el.onerror=()=>reject(new Error('No se pudo leer la imagen.'));el.src=url
    })
    const escala=Math.min(1,1600/Math.max(img.naturalWidth,img.naturalHeight))
    const canvas=document.createElement('canvas')
    canvas.width=Math.max(1,Math.round(img.naturalWidth*escala))
    canvas.height=Math.max(1,Math.round(img.naturalHeight*escala))
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error('Tu navegador no permite preparar la imagen.')
    ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.85))
    if(!blob)throw new Error('No se pudo preparar la imagen para guardarla.')
    if(blob.size>8*1024*1024)throw new Error('La imagen supera el tamaño permitido.')
    return new File([blob],`evidencia-${Date.now()}.jpg`,{type:'image/jpeg'})
  }finally{URL.revokeObjectURL(url)}
}

const ESTADOS = {pendiente:'Pendiente',en_revision:'En revisión',verificada:'Verificada',observada:'Con observaciones',no_aplica:'No aplica justificado'}
export default function EvidenciaArea({ asignacionId, areaId, itemId=null, soloLectura=false, compacta=false }) {
  const [datos,setDatos]=useState(null)
  const [archivos,setArchivos]=useState({antes:null,despues:null})
  const [nota,setNota]=useState('')
  const [cargando,setCargando]=useState(false)
  const [error,setError]=useState('')
  const [ok,setOk]=useState('')
  const [fotoVista,setFotoVista]=useState(null)
  const [urlVista,setUrlVista]=useState('')
  const cargar=async()=>{
    if(!asignacionId||!areaId)return
    try{const r=await api.get('/limpieza/evidencias',{params:{asignacion_id:asignacionId,area_id:areaId,...(itemId?{item_id:itemId}:{})}});setDatos(r.data)}
    catch(e){setError(e.response?.data?.error||'No se pudieron consultar las evidencias.')}
  }
  useEffect(()=>{setDatos(null);setError('');cargar()},[asignacionId,areaId,itemId])
  useEffect(()=>{let alive=true,url
    if(fotoVista){api.get(`/limpieza/evidencias/foto/${fotoVista}`,{responseType:'blob'}).then(r=>{
      url=URL.createObjectURL(r.data);if(alive)setUrlVista(url);else URL.revokeObjectURL(url)
    }).catch(()=>{if(alive)setError('No se pudo abrir la imagen.')})}
    return()=>{alive=false;if(url)URL.revokeObjectURL(url);setUrlVista('')}
  },[fotoVista])
  const enviar=async()=>{
    setError('');setOk('')
    if(!archivos.antes&&!archivos.despues){setError('Seleccioná una fotografía.');return}
    setCargando(true)
    try{
      for(const momento of ['antes','despues']){
        if(!archivos[momento])continue
        const fd=new FormData()
        fd.append('asignacion_id',String(asignacionId));fd.append('area_id',String(areaId))
        if(itemId)fd.append('item_id',String(itemId));fd.append('momento',momento);fd.append('nota',nota);fd.append('foto',await prepararFoto(archivos[momento]))
        await api.post('/limpieza/evidencias',fd)
      }
      setArchivos({antes:null,despues:null});setNota('');setOk('Fotografía guardada. Queda pendiente de revisión del supervisor.');await cargar()
    }catch(e){setError(e.response?.data?.error||e.message||'No se pudo guardar la fotografía.');await cargar()}
    finally{setCargando(false)}
  }
  const fotos=datos?.ultima||{}
  return <section className={`rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 ${compacta?'p-3':'p-4'} space-y-3`}>
    <div className="flex gap-3 items-start justify-between flex-wrap">
      <div><h3 className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100"><Camera size={18} className="text-blue-500"/> {itemId?'Evidencia de actividad':'Evidencias del área'}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{datos?.obligatoria?'Fotos de antes y después requeridas por supervisión':'Fotografías opcionales para esta actividad o área'}</p></div>
      <span className="text-xs font-semibold rounded-full border border-slate-300 dark:border-slate-600 px-2.5 py-1 text-slate-700 dark:text-slate-200">{ESTADOS[datos?.estado]||'Cargando...'}</span>
    </div>
    {datos?.estado==='observada' && datos?.revisiones?.[0]?.observacion && <p className="rounded-lg p-2 bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 text-xs">Observación: {datos.revisiones[0].observacion}</p>}
    <div className="grid grid-cols-2 gap-3">
      {['antes','despues'].map(momento=><div key={momento} className="min-w-0 space-y-2">
        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">{momento==='antes'?'Antes':'Después'}</div>
        {fotos[momento] ? <button type="button" onClick={()=>setFotoVista(fotos[momento].id)} className="w-full min-h-20 flex flex-col items-center justify-center gap-1 p-2 rounded-xl border border-emerald-300 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200 text-xs"><ImageIcon size={20}/><span>Ver foto #{fotos[momento].id}</span></button>
        : <div className="min-h-20 flex items-center justify-center text-center p-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 text-xs text-slate-500 dark:text-slate-400">Sin fotografía</div>}
        {!soloLectura&&<label className="cursor-pointer w-full flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold border border-blue-300 dark:border-blue-600 text-blue-700 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-900/30">
          <Camera size={15}/> {archivos[momento]?archivos[momento].name:'Seleccionar imagen'}
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={e=>setArchivos(v=>({...v,[momento]:e.target.files?.[0]||null}))}/>
        </label>}
      </div>)}
    </div>
    {!soloLectura&&<>
      <p className="flex gap-1.5 text-xs text-slate-500 dark:text-slate-400"><ShieldCheck size={15} className="shrink-0"/> Evitá fotografiar pacientes, expedientes y cualquier dato clínico o personal.</p>
      <label className="block text-xs font-medium text-slate-700 dark:text-slate-200">Nota (opcional)<textarea rows="2" maxLength={500} value={nota} onChange={e=>setNota(e.target.value)} className="input mt-1 w-full" placeholder="Observación sobre el trabajo"/></label>
      <button type="button" onClick={enviar} disabled={cargando||(!archivos.antes&&!archivos.despues)} className="btn-primary btn-sm inline-flex items-center gap-2 disabled:opacity-50"><Upload size={15}/>{cargando?'Guardando fotografías...':'Guardar evidencias'}</button>
    </>}
    {!!datos?.fotos?.length&&<p className="text-xs text-slate-500 dark:text-slate-400">Historial: {datos.fotos.length} fotografía(s) conservada(s). Las imágenes enviadas no se sobrescriben.</p>}
    {ok&&<p role="status" className="text-sm text-emerald-700 dark:text-emerald-300">{ok}</p>}
    {error&&<p role="alert" className="flex items-center gap-2 text-sm text-red-700 dark:text-red-300"><AlertTriangle size={16}/>{error}</p>}
    {fotoVista&&<div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/85 p-4" onClick={()=>setFotoVista(null)}><div className="max-h-[95vh] max-w-3xl space-y-3" onClick={e=>e.stopPropagation()}><button className="rounded-lg bg-white px-3 py-2 text-sm text-slate-800" onClick={()=>setFotoVista(null)}>Cerrar imagen</button>{urlVista?<img className="max-h-[78vh] w-auto rounded-xl object-contain" src={urlVista} alt="Fotografía de evidencia de limpieza"/>:<p className="text-white text-sm">Cargando imagen…</p>}</div></div>}
  </section>
}
