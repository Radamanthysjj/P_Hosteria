import { useEffect, useState } from 'react'
import { UserRound } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

// El indicador queda fuera del retrato: centrado horizontalmente y sin cubrir la foto.
export default function AvatarPerfil({ user, size = 38, version = 0, estado = 'activo' }) {
  const { fotoVersiones } = useAuth()
  const [fallo, setFallo] = useState(false)
  const tipo = user?.rol === 'empleado' ? 'empleado' : (user?.tipo || 'usuario')
  const id = user?.principal_id || user?.id
  const initials = (user?.nombre || 'Usuario').trim().split(/\s+/).slice(0, 2).map(n => n[0]).join('').toUpperCase()
  const color = estado === 'activo' ? 'bg-emerald-500' : estado === 'inactivo' ? 'bg-amber-400' : 'bg-slate-400'
  const v = fotoVersiones?.[`${tipo}:${id}`] || version
  const src = `/api/perfil/foto/${tipo}/${id}?v=${v}`
  // Permitir volver a cargar una imagen que previamente no existía.
  useEffect(() => { setFallo(false) }, [src])
  const dot = Math.max(10, Math.min(13, size * .24))
  return <span className="relative inline-flex shrink-0 align-middle" style={{width:size,height:size+dot+5}} title={`${user?.nombre||'Usuario'} · ${estado}`}>
    <span className="absolute top-0 left-0 overflow-hidden rounded-full ring-2 ring-blue-500/65 dark:ring-cyan-400/70 bg-blue-700" style={{width:size,height:size}}>
      {!fallo && id ? <img key={src} src={src} onError={() => setFallo(true)} className="w-full h-full object-cover" alt={`Fotografía de ${user?.nombre||'usuario'}`}/> :
      <span className="flex h-full w-full items-center justify-center text-white font-semibold" style={{fontSize:size*.32}}>{initials || <UserRound size={size*.48}/>}</span>}
    </span>
    <span role="img" aria-label={`Estado ${estado}`} className={`absolute left-1/2 -translate-x-1/2 rounded-full ring-2 ring-white dark:ring-slate-900 ${color}`} style={{top:size+3,width:dot,height:dot}}/>
  </span>
}
