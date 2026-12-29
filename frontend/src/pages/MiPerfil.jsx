import { UserRound as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useEffect, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import AvatarPerfil from '../components/AvatarPerfil'
import api from '../lib/api'
import { notify } from '../components/Feedback'
import { Camera, Trash2 } from 'lucide-react'

export default function MiPerfil(){
 const {user, notificarFoto}=useAuth()
 const {appearance,setAppearance,dark,toggle}=useTheme()
 const navigate=useNavigate()
 const location=useLocation()
 const regresar=()=>navigate(location.state?.from || (user?.rol==='empleado'?'/mis-tareas':'/'), {replace:true})
 const [busy,setBusy]=useState(false)
 const [message,setMessage]=useState('')
 const [confirmar,setConfirmar]=useState(false)
 const [archivoPendiente,setArchivoPendiente]=useState(null)
 const [preview,setPreview]=useState('')
 const [zoom,setZoom]=useState(1)
 useEffect(()=>{
   if(!archivoPendiente){setPreview('');return}
   const url=URL.createObjectURL(archivoPendiente)
   setPreview(url)
   return ()=>URL.revokeObjectURL(url)
 },[archivoPendiente])
 const elegirFoto=(ev)=>{
   const file=ev.target.files?.[0]
   ev.target.value=''
   if(!file)return
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>2*1024*1024){setMessage('Seleccioná una imagen JPG, PNG o WebP de hasta 2 MB.');return}
   setMessage('');setZoom(1);setArchivoPendiente(file)
 }
 const recortar=async(url)=>{
   const image=new Image()
   image.src=url
   await image.decode()
   const lado=Math.min(image.naturalWidth,image.naturalHeight)/zoom
   const sx=(image.naturalWidth-lado)/2
   const sy=(image.naturalHeight-lado)/2
   const canvas=document.createElement('canvas')
   canvas.width=512;canvas.height=512
   canvas.getContext('2d').drawImage(image,sx,sy,lado,lado,0,0,512,512)
   return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(new Error('No se pudo procesar la imagen.')),'image/jpeg',.88))
 }
 const upload=async()=>{
   if(!archivoPendiente||!preview)return
   setBusy(true);setMessage('')
   try{
     const foto=await recortar(preview)
     const fd=new FormData()
     fd.append('foto',foto,'perfil.jpg')
     await api.post('/perfil/foto',fd)
     setArchivoPendiente(null)
     notificarFoto(user?.rol==='empleado'?'empleado':'usuario',user.id);notify('Fotografía actualizada correctamente.','success')
     regresar()
   }catch(e){setMessage(e.response?.data?.error||e.message||'No se pudo guardar la fotografía.')}
   finally{setBusy(false)}
 }
 const remove=async()=>{setConfirmar(false);setBusy(true);try{await api.delete('/perfil/foto');notificarFoto(user?.rol==='empleado'?'empleado':'usuario',user.id);notify('Fotografía eliminada.','success');regresar()}catch(e){setMessage(e.response?.data?.error||'No se pudo quitar la foto.')}finally{setBusy(false)}}
 return <section className="max-w-2xl mx-auto space-y-5">
  <PageHeader icon={HeaderIcon} title="Mi perfil" eyebrow="Cuenta"></PageHeader>
  <section className="card p-4 sm:p-6 space-y-4" aria-labelledby="appearance-title">
    <div><h2 id="appearance-title" className="font-bold text-lg">Apariencia y personalización</h2><p className="text-sm text-slate-500 dark:text-slate-400">Preferencias visuales de esta cuenta en este navegador. No cambian los colores operativos ni los reportes.</p></div>
    <div className="grid gap-2 sm:grid-cols-3">{[{id:'classic',name:'Clásico institucional',bg:'#1e293b',accent:'#2563eb'},{id:'blue',name:'Azul neón',bg:'#0b1220',accent:'#38bdf8'},{id:'violet',name:'Violeta neón',bg:'#0f0b20',accent:'#c084fc'}].map(p=><button key={p.id} type="button" aria-pressed={appearance.palette===p.id} onClick={()=>setAppearance({palette:p.id})} className={`rounded-xl border p-3 text-left ${appearance.palette===p.id?'ring-2 ring-blue-500':'border-slate-200 dark:border-slate-700'}`}><div className="rounded-lg p-2 mb-2" style={{background:p.bg,color:p.accent}}><div className="h-2 w-12 rounded" style={{background:p.accent}}/><div className="mt-2 h-4 rounded border" style={{borderColor:p.accent}}/></div><span className="text-sm font-semibold">{p.name}</span></button>)}</div>
    <div className="grid gap-3 sm:grid-cols-2"><label className="block text-sm">Intensidad neón<select className="input mt-1 w-full" value={appearance.glow} onChange={e=>setAppearance({glow:e.target.value})}><option value="none">Sin brillo</option><option value="subtle">Sutil</option><option value="strong">Intenso</option></select></label><button type="button" onClick={toggle} className="btn-secondary self-end">{dark?'Cambiar a modo claro':'Cambiar a modo oscuro'}</button></div>
    <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={appearance.motion} onChange={e=>setAppearance({motion:e.target.checked})}/> Animaciones del menú lateral</label>
    <button type="button" className="btn-secondary btn-sm" onClick={()=>setAppearance({palette:'classic',glow:'subtle',motion:true})}>Restablecer estilo anterior</button>
  </section>
  <div className="card p-6 space-y-5">
   <div className="flex flex-col sm:flex-row gap-5 items-center sm:items-start"><AvatarPerfil user={user} size={104}/>
   <div className="flex-1 text-center sm:text-left"><div className="text-xl font-semibold text-slate-900 dark:text-white">{user?.nombre}</div><div className="text-sm text-slate-500 dark:text-slate-300 mt-1">{user?.rol==='empleado'?'Empleado':user?.rol}</div><div className="text-sm text-slate-500 mt-1">{user?.email||''}</div></div></div>
   <div className="flex flex-wrap items-center gap-3">
    <label className={`btn-primary btn-sm inline-flex gap-2 items-center cursor-pointer ${busy?'opacity-50 pointer-events-none':''}`}><Camera size={16}/> Cambiar fotografía<input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={elegirFoto} disabled={busy}/></label>
    <button type="button" className="btn-secondary btn-sm inline-flex items-center gap-2" disabled={busy} onClick={()=>setConfirmar(true)}><Trash2 size={16}/> Quitar fotografía</button>
   </div>
   <p className="text-xs text-slate-500">Fotografía opcional · JPG, PNG o WebP · máximo 2 MB. Solo las cuentas autorizadas podrán consultarla.</p>
   {archivoPendiente&&<div className="fixed inset-0 z-[80] bg-slate-950/70 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Recortar fotografía de perfil">
     <div className="card w-full max-w-sm p-5 sm:p-6 space-y-4">
       <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Ajustar fotografía</h2>
       <p className="text-sm text-slate-500 dark:text-slate-300">Centrar el rostro antes de guardar.</p>
       <div className="mx-auto h-56 w-56 overflow-hidden rounded-full ring-4 ring-blue-500/80 bg-slate-200 dark:bg-slate-700">
         {preview&&<img alt="Vista previa del recorte" src={preview} style={{transform:`scale(${zoom})`}} className="h-full w-full object-cover"/>}
       </div>
       <label className="block text-sm text-slate-700 dark:text-slate-200">Acercar imagen
         <input type="range" min="1" max="2" step="0.05" value={zoom} onChange={e=>setZoom(Number(e.target.value))} className="block w-full mt-2 accent-blue-600"/>
       </label>
       {message&&<p role="alert" className="text-sm text-red-600 dark:text-red-300">{message}</p>}
       <div className="flex justify-end gap-2">
         <button type="button" className="btn-secondary btn-sm" disabled={busy} onClick={()=>{setArchivoPendiente(null);setMessage('')}}>Cancelar</button>
         <button type="button" className="btn-primary btn-sm" disabled={busy} onClick={upload}>{busy?'Guardando…':'Guardar fotografía'}</button>
       </div>
     </div>
   </div>}
   {confirmar&&<div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Eliminar fotografía"><div className="card max-w-md w-full p-6 space-y-4"><h2 className="text-lg font-semibold">Quitar fotografía</h2><p>¿Querés eliminar la fotografía de tu perfil? Se mostrarán tus iniciales.</p><div className="flex justify-end gap-2"><button className="btn-secondary btn-sm" onClick={()=>setConfirmar(false)}>Cancelar</button><button className="btn-primary btn-sm" onClick={remove}>Eliminar</button></div></div></div>}
   {message&&<p role="status" className="rounded-lg bg-blue-50 dark:bg-blue-900/20 text-sm text-blue-700 dark:text-blue-200 p-3">{message}</p>}
  </div>
 </section>
}
