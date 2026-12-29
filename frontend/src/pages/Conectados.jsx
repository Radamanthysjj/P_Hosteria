import { UserCheck as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useEffect, useState } from 'react'
import api from '../lib/api'
import AvatarPerfil from '../components/AvatarPerfil'
import { RefreshCw, MonitorDot, ShieldCheck } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export default function Conectados(){
 const {user}=useAuth()
 const [sesiones,setSesiones]=useState([])
 const [unicos,setUnicos]=useState(0)
 const [historial,setHistorial]=useState([])
 const [loading,setLoading]=useState(true)
 const [error,setError]=useState('')
 const [confirmar,setConfirmar]=useState(null)
 const cargar=async()=>{try{const r=await api.get('/sesiones/conectados');setSesiones(r.data.sesiones||[]);setUnicos(r.data.usuarios_unicos||0);setError('')}catch(e){setError(e.response?.data?.error||'No se pudo cargar el panel.')}finally{setLoading(false)}}
 const cargarHistorial=async()=>{try{const r=await api.get('/sesiones/historial');setHistorial(r.data||[])}catch{/* El listado de sesiones sigue disponible. */}}
 useEffect(()=>{cargar();cargarHistorial();const t=setInterval(()=>{if(document.visibilityState==='visible')cargar()},30000);return()=>clearInterval(t)},[])
 const cerrar=async(s)=>{setConfirmar(null);try{await api.post(`/sesiones/${s.id}/cerrar`);await cargar()}catch(e){setError(e.response?.data?.error||'No se pudo cerrar la sesión.')}}
 if(!['admin','jefe_hosteria'].includes(user?.rol))return <div className="card p-6">No tenés autorización para consultar sesiones.</div>
 return <section className="space-y-5"><PageHeader icon={HeaderIcon} title="Usuarios conectados" eyebrow="Administración"><button className="btn-secondary btn-sm inline-flex items-center gap-2" onClick={cargar}><RefreshCw size={16}/> Actualizar</button></PageHeader>
 <div className="grid grid-cols-2 gap-3"><div className="card p-4"><div className="text-sm text-slate-500">Sesiones activas</div><div className="text-3xl font-bold">{sesiones.length}</div></div><div className="card p-4"><div className="text-sm text-slate-500">Usuarios distintos</div><div className="text-3xl font-bold">{unicos}</div></div></div>
 {error&&<p role="alert" className="text-red-600">{error}</p>}
 <div className="card overflow-hidden"><div className="p-4 border-b dark:border-slate-700 flex gap-2 items-center font-semibold"><MonitorDot size={20}/> Sesiones en línea</div>{loading?<div className="p-6 text-sm">Cargando sesiones…</div>:!sesiones.length?<div className="p-6 text-sm text-slate-500">No hay sesiones activas.</div>:<div className="divide-y dark:divide-slate-700">{sesiones.map(s=><div key={s.id} className="p-4 flex flex-wrap gap-3 items-center"><AvatarPerfil user={{...s,id:s.principal_id}} estado={s.estado} size={46}/><div className="flex-1 min-w-[150px]"><div className="font-medium text-slate-800 dark:text-white">{s.nombre}</div><div className="text-sm text-slate-500">{s.rol} · {s.tipo==='empleado'?'Empleado':'Usuario del sistema'}</div></div><div className="text-sm text-slate-500">Última actividad: {s.ultima_interaccion?new Date(s.ultima_interaccion).toLocaleString('es-HN'): 'Sin datos'}</div><span className={`px-3 py-1 rounded-full text-xs font-semibold ${s.estado==='activo'?'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200':'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200'}`}>{s.estado==='activo'?'Activo':'Inactivo'}</span>{user?.rol==='admin'&&<button onClick={()=>setConfirmar(s)} className="btn-secondary btn-sm">Cerrar sesión</button>}</div>)}</div>}</div>
 {confirmar&&<div className="fixed inset-0 z-50 bg-slate-950/65 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Confirmar cierre de sesión"><div className="card max-w-md w-full p-6 space-y-4"><h2 className="text-lg font-semibold">Cerrar sesión remota</h2><p>¿Finalizar la sesión de <strong>{confirmar.nombre}</strong>? La operación quedará registrada en auditoría.</p><div className="flex justify-end gap-2"><button className="btn-secondary btn-sm" onClick={()=>setConfirmar(null)}>Cancelar</button><button className="btn-primary btn-sm" onClick={()=>cerrar(confirmar)}>Confirmar cierre</button></div></div></div>}
 <div className="card overflow-hidden"><div className="p-4 border-b dark:border-slate-700 font-semibold">Historial reciente de accesos</div><div className="divide-y dark:divide-slate-700 max-h-72 overflow-y-auto">{historial.length?historial.map((h,i)=><div key={`${h.fecha}-${i}`} className="p-3 flex flex-wrap items-center gap-3 text-sm"><span className="font-medium flex-1 min-w-[150px]">{h.usuario_nombre}</span><span className="text-slate-500">{h.accion==='LOGIN'?'Inicio de sesión':h.accion==='LOGIN_EMPLEADO'?'Inicio con PIN':h.accion==='LOGOUT'?'Cierre de sesión':'Cierre remoto'}</span><time className="text-slate-500">{new Date(h.fecha).toLocaleString('es-HN')}</time></div>):<p className="p-4 text-sm text-slate-500">Todavía no hay eventos registrados.</p>}</div></div>
 <div className="card p-4 flex gap-3 items-start text-sm text-slate-500"><ShieldCheck size={20} className="shrink-0"/>Las consultas automáticas no cuentan como actividad humana. Un empleado conectado no equivale a una asistencia registrada.</div>
 </section>
}
