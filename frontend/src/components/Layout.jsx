import { version as APP_VERSION } from '../../package.json'
import { Outlet, NavLink, useLocation, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import api from '../lib/api'
import { useEffect, useRef, Suspense } from 'react'
import {
  LayoutDashboard, CalendarClock, ClipboardCheck, Users, Package,
  Paperclip, BarChart3, KeyRound, Building2, ShieldCheck, DatabaseBackup,
  Sun, Moon, LogOut, MapPin, Hospital, Menu, X, PanelLeftClose, PanelLeftOpen, UserCheck, UserX, CalendarOff, Building, LayoutGrid, FileText, FileSpreadsheet, MailCheck, WashingMachine, CalendarDays, Camera, Info, ChevronDown, Settings2, FolderOpen, Search
} from 'lucide-react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import logoHospital from '../assets/logo-hospital.png'
import AvatarPerfil from './AvatarPerfil'
import AcercaSistema from '../pages/AcercaSistema'

const ROL_LABEL = { admin:'Administrador general', jefe_hosteria:'Jefe de Hostería', responsable_modulo:'Responsable de módulo', supervisor:'Supervisor', digitador:'Digitador', auditoria:'Consulta / Auditoría' }

const nav = [
  { to:'/',           label:'Resumen',       roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'resumen',   Icon: LayoutDashboard,  color:'text-blue-400',   bg:'bg-blue-500/10' },
  { to:'/turnos',      label:'Turnos del día', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'turnos', Icon: CalendarClock,  color:'text-amber-400',   bg:'bg-amber-500/10' },
  { to:'/roles-turnos', label:'Roles mensuales Excel', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'roles_excel', Icon: CalendarDays, color:'text-cyan-400', bg:'bg-cyan-500/10' },
  { to:'/asistencia',  label:'Asistencia',     roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'asistencia', Icon: UserCheck,      color:'text-green-400',   bg:'bg-green-500/10' },
  { to:'/ausentismo',  label:'Ausentismo',     roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'ausentismo', Icon: UserX,          color:'text-rose-400',    bg:'bg-rose-500/10' },
  { to:'/checklist',  label:'Checklists',    roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'checklist',  Icon: ClipboardCheck,   color:'text-emerald-400',bg:'bg-emerald-500/10' },
  { to:'/evidencias-limpieza', label:'Evidencias de Limpieza', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'evidencias_limpieza', Icon: Camera, color:'text-sky-400', bg:'bg-sky-500/10' },
  { to:'/personal',   label:'Personal',      roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'personal',   Icon: Users,            color:'text-cyan-400',   bg:'bg-cyan-500/10' },
  { to:'/inventario/dashboard', label:'Dashboard Inventarios', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'inventario_dashboard', Icon: BarChart3, color:'text-cyan-400', bg:'bg-cyan-500/10' },
  { to:'/inventario/reportes', label:'Reportes de inventarios', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'inventario_reportes', Icon: FileSpreadsheet, color:'text-blue-400', bg:'bg-blue-500/10' },
  { to:'/inventario', label:'Inventario',    roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'inventario', Icon: Package,          color:'text-violet-400', bg:'bg-violet-500/10' },
  { to:'/inventario/movimientos', label:'Movimientos',    roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'inventario', Icon: ClipboardCheck,          color:'text-violet-400', bg:'bg-violet-500/10' },
  { to:'/cocina/solicitudes', label:'Pedidos de Cocina', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'pedidos_cocina', Icon: FileText, color:'text-amber-400', bg:'bg-amber-500/10' },
  { to:'/archivos',   label:'Archivos',      roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'archivos',   Icon: Paperclip,        color:'text-pink-400',   bg:'bg-pink-500/10' },
  { to:'/historico', label:'Análisis histórico', roles:['admin','jefe_hosteria'], Icon:BarChart3, color:'text-cyan-400', bg:'bg-cyan-500/10' },
  { to:'/reporte',    label:'Centro de Reportes',      roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'reportes',   Icon: BarChart3,        color:'text-indigo-400', bg:'bg-indigo-500/10' },
  { to:'/hosteria/operaciones', label:'Control por servicio', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'operaciones_servicio', Icon: WashingMachine, color:'text-emerald-400', bg:'bg-emerald-500/10' },
  { to:'/inventario/analisis', label:'Análisis y Kardex Cocina', roles:['admin','jefe_hosteria','responsable_modulo','supervisor','digitador','auditoria'], modulo:'inventario_analisis', Icon: BarChart3, color:'text-cyan-400', bg:'bg-cyan-500/10' },
  { to:'/inventario/apertura', label:'Carga inicial', roles:['admin'], Icon: ClipboardCheck, color:'text-emerald-400', bg:'bg-emerald-500/10' },
  { to:'/roles-permisos', label:'Roles y permisos', roles:['admin'], Icon: ShieldCheck, color:'text-amber-400', bg:'bg-amber-500/10' },
  { to:'/usuarios-conectados', label:'Usuarios conectados', roles:['admin','jefe_hosteria'], Icon: UserCheck, color:'text-emerald-400', bg:'bg-emerald-500/10' },
  { to:'/usuarios',   label:'Usuarios',      roles:['admin'],             Icon: KeyRound,         color:'text-yellow-400', bg:'bg-yellow-500/10' },
  { to:'/sedes',      label:'Sedes',         roles:['admin'],             Icon: Building2,        color:'text-teal-400',   bg:'bg-teal-500/10' },
  { to:'/departamentos', label:'Departamentos', roles:['admin'],          Icon: Building,         color:'text-cyan-400',   bg:'bg-cyan-500/10' },
  { to:'/areas',      label:'Áreas checklist', roles:['admin'],           Icon: LayoutGrid,       color:'text-indigo-400', bg:'bg-indigo-500/10' },
  { to:'/feriados',   label:'Feriados',      roles:['admin'],             Icon: CalendarOff,      color:'text-rose-400',   bg:'bg-rose-500/10' },
  { to:'/auditoria',  label:'Auditoría',     roles:['admin'],             modulo:'auditoria',    Icon: ShieldCheck,      color:'text-rose-400',   bg:'bg-rose-500/10' },
  { to:'/configuracion/correo', label:'Correo', roles:['admin'], Icon: MailCheck, color:'text-cyan-400', bg:'bg-cyan-500/10' },
  { to:'/backup',     label:'Backup',        roles:['admin'],             modulo:'backup',       Icon: DatabaseBackup,   color:'text-slate-400',  bg:'bg-slate-500/10' },
]

const GRUPOS = [
  {id:'personal',titulo:'Gestión del Personal',Icon:Users,rutas:['/personal','/roles-turnos','/turnos','/asistencia','/ausentismo']},
  {id:'limpieza',titulo:'Control de Limpieza',Icon:ClipboardCheck,rutas:['/checklist','/evidencias-limpieza','/areas']},
  {id:'inventarios',titulo:'Inventarios y Pedidos',Icon:Package,rutas:['/inventario','/inventario/movimientos','/inventario/dashboard','/inventario/analisis','/inventario/apertura','/cocina/solicitudes']},
  {id:'operaciones',titulo:'Operaciones por Servicio',Icon:WashingMachine,rutas:['/hosteria/operaciones']},
  {id:'documentos',titulo:'Reportes y Documentos',Icon:FolderOpen,rutas:['/historico','/inventario/reportes','/reporte','/archivos']},
  {id:'administracion',titulo:'Administración',Icon:Settings2,rutas:['/roles-permisos','/usuarios','/usuarios-conectados','/sedes','/departamentos','/feriados','/auditoria','/configuracion/correo','/backup']}
]

function Sidebar({mobile = false, sidebarCollapsed, toggleSidebarCollapsed, user, grupoAbierto, setGrupoAbierto, puedeVer, setSidebarOpen, notif, toggle, dark, logout, filtroMenu, setFiltroMenu, abrirAcerca}) {
  const [menuFlotante, setMenuFlotante] = useState(null)
  const [pista, setPista] = useState(null)
  const flyoutRef = useRef(null)
  const ruta = useLocation()
  useEffect(()=>{setMenuFlotante(null);setPista(null)},[ruta.key])

  // Los submenús deben quedar fuera del <nav> desplazable para no ser recortados.
  const mostrarPista = (event, texto) => {
    if (mobile || !sidebarCollapsed || menuFlotante) return
    const rect = event.currentTarget.getBoundingClientRect()
    setPista({ texto, top: rect.top + rect.height / 2, left: rect.right + 12 })
  }
  const alternarGrupo = (event, grupoId) => {
    if (mobile || !sidebarCollapsed) {
      setMenuFlotante(null)
      setGrupoAbierto(grupoAbierto === grupoId ? null : grupoId)
      return
    }
    setPista(null)
    const rect = event.currentTarget.getBoundingClientRect()
    setMenuFlotante(actual => actual?.id === grupoId ? null : {
      id: grupoId,
      top: Math.max(12, Math.min(rect.top, window.innerHeight - 300)),
      left: rect.right + 8
    })
  }
  useEffect(() => {
    if (!menuFlotante) return
    const cerrarFuera = event => {
      if (flyoutRef.current?.contains(event.target) || event.target.closest?.('[data-hsl-grupo-contraido]')) return
      setMenuFlotante(null)
    }
    const cerrarEscape = event => { if (event.key === 'Escape') setMenuFlotante(null) }
    const cerrarScroll = event => { if (!flyoutRef.current?.contains(event.target)) setMenuFlotante(null) }
    document.addEventListener('pointerdown', cerrarFuera)
    document.addEventListener('keydown', cerrarEscape)
    window.addEventListener('resize', cerrarEscapeOrResize)
    function cerrarEscapeOrResize() { setMenuFlotante(null) }
    document.addEventListener('scroll', cerrarScroll, true)
    return () => {
      document.removeEventListener('pointerdown', cerrarFuera)
      document.removeEventListener('keydown', cerrarEscape)
      window.removeEventListener('resize', cerrarEscapeOrResize)
      document.removeEventListener('scroll', cerrarScroll, true)
    }
  }, [menuFlotante])
  useEffect(() => {
    if (!sidebarCollapsed || mobile) { setMenuFlotante(null); setPista(null) }
  }, [sidebarCollapsed, mobile])

  const grupoActivo = menuFlotante && GRUPOS.find(g => g.id === menuFlotante.id)
  const enlacesActivos = grupoActivo ? nav.filter(n => grupoActivo.rutas.includes(n.to) && (n.roles.includes(user?.rol)||(user?.rol?.startsWith('rol_')&&n.modulo)) && (!n.modulo || puedeVer(n.modulo)) && (n.to!=='/inventario/reportes'||puedeVer('inventario'))) : []
  return (
    <>
    <aside aria-label="Navegación principal" className={`${mobile ? 'w-full hsl-mobile-sidebar' : sidebarCollapsed ? 'w-[76px] hidden lg:flex' : 'w-64 hidden lg:flex'} bg-slate-900 dark:bg-slate-950 flex-col shrink-0 h-full min-h-0 shadow-xl ${mobile ? '' : 'transition-[width] duration-200 ease-out'}`}>
      {/* Logo */}
      <div className={`${!mobile && sidebarCollapsed ? 'px-3 py-4' : mobile ? 'px-4 py-3 hsl-mobile-header' : 'p-5'} shrink-0 border-b border-slate-800/60`}>
        <div className={`flex items-center ${!mobile && sidebarCollapsed ? 'flex-col gap-3' : 'gap-3'}`}>
          <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center shrink-0 p-1 shadow-lg shadow-blue-900/40">
            <img src={logoHospital} alt="Hospital San Lorenzo" className="w-full h-full object-contain"/>
          </div>
          {(mobile || !sidebarCollapsed) && <div className="min-w-0">
            <div className="text-white text-sm font-bold leading-tight">Sistema Hostería</div>
            <div className="text-slate-400 text-xs">Hospital San Lorenzo</div>
          </div>}
          {!mobile && (
            <button type="button" onClick={toggleSidebarCollapsed}
              className={`${sidebarCollapsed ? 'mx-auto' : 'ml-auto'} inline-flex shrink-0 items-center justify-center h-9 w-9 rounded-lg text-slate-300 hover:text-white hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400 transition-colors`}
              title={sidebarCollapsed ? 'Expandir menú' : 'Ocultar menú'}
              aria-label={sidebarCollapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
              aria-expanded={!sidebarCollapsed}>
              {sidebarCollapsed ? <PanelLeftOpen size={19}/> : <PanelLeftClose size={19}/>}
            </button>
          )}
          {mobile && (
            <button type="button" aria-label="Cerrar menú" onClick={()=>setSidebarOpen(false)} className="ml-auto min-h-11 min-w-11 flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400">
              <X size={20}/>
            </button>
          )}
        </div>
      </div>

      {/* Sede */}
      {user?.sede_nombre && (
        <div title={user.sede_nombre} className={`${!mobile && sidebarCollapsed ? 'mx-2 justify-center px-2' : 'mx-4 px-3'} hsl-mobile-sede shrink-0 mt-3 py-2 rounded-xl bg-blue-600/10 border border-blue-600/20 flex items-center gap-2`}>
          <MapPin size={16} className="text-blue-400 shrink-0"/>
          {(mobile || !sidebarCollapsed) && <div className="text-blue-400 text-xs font-medium truncate">{user.sede_nombre}</div>}
        </div>
      )}

      {/* Búsqueda de módulos: evita recorrer el menú completo. */}
      {(mobile || !sidebarCollapsed) && <div className="mx-3 mt-3 relative shrink-0 hsl-mobile-search">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/>
        <input aria-label="Buscar módulo" type="search" value={filtroMenu} onChange={e=>setFiltroMenu(e.target.value)} placeholder="Buscar módulo…" className="w-full rounded-lg bg-slate-800 border border-slate-700 pl-9 pr-2 py-2 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"/>
      </div>}
      {/* Nav */}
      <nav className={`hsl-sidebar-nav flex-1 min-h-0 ${!mobile && sidebarCollapsed ? 'px-2 py-3' : 'p-3'} space-y-0.5 mt-2 overflow-y-auto overscroll-contain overflow-x-hidden`} aria-label="Secciones">
        {nav.filter(n=>n.to==='/'&&(!filtroMenu||n.label.toLowerCase().includes(filtroMenu.toLowerCase()))).filter(n=>(n.roles.includes(user?.rol)||(user?.rol?.startsWith('rol_')&&n.modulo))&&(!n.modulo||puedeVer(n.modulo))&&(n.to!=='/inventario/reportes'||puedeVer('inventario'))).map(({to,label,Icon,color,bg})=>(
<NavLink key={to} to={to} end={to==='/'||to==='/inventario'}
            onClick={() => setSidebarOpen(false)}
            title={!mobile && sidebarCollapsed ? label : undefined}
            aria-label={label}
            className={({ isActive }) =>
              `group relative flex items-center ${!mobile && sidebarCollapsed ? 'justify-center px-1 py-2.5' : 'gap-3 px-3 py-2.5'} hsl-mobile-link rounded-xl text-sm font-medium transition-colors duration-200 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}>
            {({ isActive }) => (
              <>
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                  isActive ? 'bg-white/20' : `${bg} group-hover:bg-slate-700`
                }`}>
                  <Icon size={15} className={isActive ? 'text-white' : `${color} group-hover:text-white transition-colors`} strokeWidth={2}/>
                </div>
                {(mobile || !sidebarCollapsed) && <span className="flex-1 truncate">{label}</span>}
                {label === 'Ausentismo' && notif > 0 && (
                  <span className={`bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-5 text-center ${!mobile && sidebarCollapsed ? 'absolute -top-1 -right-0.5' : ''}`}>
                    {notif > 99 ? '99+' : notif}
                  </span>
                )}
              </>
            )}
          </NavLink>
        ))}
        {GRUPOS.map(g=>{
          const visibles=nav.filter(n=>g.rutas.includes(n.to)&&(!filtroMenu||n.label.toLowerCase().includes(filtroMenu.toLowerCase())||g.titulo.toLowerCase().includes(filtroMenu.toLowerCase()))&&(n.roles.includes(user?.rol)||(user?.rol?.startsWith('rol_')&&n.modulo))&&(!n.modulo||puedeVer(n.modulo))&&(n.to!=='/inventario/reportes'||puedeVer('inventario')))
          if (!visibles.length) return null
          const abierto=Boolean(filtroMenu)||grupoAbierto===g.id
          return <div key={g.id} className="space-y-1">
            <button type="button" aria-expanded={!mobile && sidebarCollapsed ? menuFlotante?.id === g.id : abierto} aria-label={g.titulo} title={!mobile && sidebarCollapsed ? g.titulo : undefined} data-hsl-grupo-contraido={!mobile && sidebarCollapsed ? 'true' : undefined} onClick={event=>alternarGrupo(event,g.id)} onMouseEnter={event=>mostrarPista(event,g.titulo)} onMouseLeave={()=>setPista(null)} onFocus={event=>mostrarPista(event,g.titulo)} onBlur={()=>setPista(null)}
              className={`w-full flex items-center ${!mobile&&sidebarCollapsed?'justify-center px-1':'gap-3 px-3'} ${mobile ? 'min-h-11 py-2.5 hsl-mobile-group' : 'py-2.5'} rounded-xl text-sm font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors ${abierto?'bg-slate-800/80':''}`}>
              <g.Icon size={18} className="shrink-0 text-sky-400"/>
              {(mobile||!sidebarCollapsed)&&<><span className="flex-1 text-left">{g.titulo}</span><ChevronDown size={15} className={`transition-transform ${abierto?'rotate-180':''}`}/></>}
            </button>
            {abierto&&(mobile||!sidebarCollapsed)&&<div className="pl-4 space-y-0.5">
              {visibles.map(({to,label,Icon,color,bg})=>(
<NavLink key={to} to={to} end={to==='/'||to==='/inventario'}
            onClick={() => setSidebarOpen(false)}
            title={!mobile && sidebarCollapsed ? label : undefined}
            aria-label={label}
            className={({ isActive }) =>
              `group relative flex items-center ${!mobile && sidebarCollapsed ? 'justify-center px-1 py-2.5' : 'gap-3 px-3 py-2.5'} hsl-mobile-link rounded-xl text-sm font-medium transition-colors duration-200 ${
                isActive
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/80'
              }`}>
            {({ isActive }) => (
              <>
                <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-all duration-200 ${
                  isActive ? 'bg-white/20' : `${bg} group-hover:bg-slate-700`
                }`}>
                  <Icon size={15} className={isActive ? 'text-white' : `${color} group-hover:text-white transition-colors`} strokeWidth={2}/>
                </div>
                {(mobile || !sidebarCollapsed) && <span className="flex-1 truncate">{label}</span>}
                {label === 'Ausentismo' && notif > 0 && (
                  <span className={`bg-red-500 text-white text-xs font-bold px-1.5 py-0.5 rounded-full min-w-5 text-center ${!mobile && sidebarCollapsed ? 'absolute -top-1 -right-0.5' : ''}`}>
                    {notif > 99 ? '99+' : notif}
                  </span>
                )}
              </>
            )}
          </NavLink>
              ))}
            </div>}
          </div>
        })}
      </nav>

      {/* Footer */}
      <div className={`${!mobile && sidebarCollapsed ? 'p-2' : mobile ? 'px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] hsl-mobile-footer' : 'p-3'} shrink-0 border-t border-slate-800/60 space-y-2`}>
        <button onClick={toggle} title={dark ? 'Modo claro' : 'Modo oscuro'} aria-label={dark ? 'Activar modo claro' : 'Activar modo oscuro'}
          className={`w-full flex items-center ${!mobile && sidebarCollapsed ? 'justify-center px-1' : 'gap-3 px-3'} ${mobile ? 'min-h-11' : ''} py-2.5 rounded-xl text-sm text-slate-400 hover:text-white hover:bg-slate-800 transition-all duration-200 group`}>
          <div className="w-7 h-7 rounded-lg bg-slate-700 group-hover:bg-slate-600 flex items-center justify-center transition-colors">
            {dark
              ? <Sun size={14} className="text-amber-400" strokeWidth={2}/>
              : <Moon size={14} className="text-slate-400 group-hover:text-white" strokeWidth={2}/>}
          </div>
          {(mobile || !sidebarCollapsed) && (dark ? 'Modo claro' : 'Modo oscuro')}
        </button>

        <div className={`flex items-center ${!mobile && sidebarCollapsed ? 'flex-col gap-2 px-1' : 'gap-2 px-2'} py-2.5 rounded-xl bg-slate-800/60 border border-slate-700/40`}>
          <Link to="/mi-perfil" onClick={()=>{setMenuFlotante(null);setPista(null);setSidebarOpen(false)}} title="Mi perfil y fotografía" aria-label="Abrir mi perfil" className={`flex min-w-0 flex-1 items-center ${!mobile && sidebarCollapsed ? 'justify-center' : 'gap-3'} rounded-lg p-1 hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 transition-colors`}>
            <AvatarPerfil user={user} size={34}/>
            {(mobile || !sidebarCollapsed) && <div className="flex-1 min-w-0">
              <div className="text-white text-xs font-medium truncate">{user?.nombre}</div>
              <div className="text-slate-400 text-xs truncate">{ROL_LABEL[user?.rol] || user?.rol_nombre || user?.rol}</div>
            </div>}
          </Link>
          <button onClick={logout}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-all duration-200"
            title="Cerrar sesión" aria-label="Cerrar sesión">
            <LogOut size={14} strokeWidth={2}/>
          </button>
        </div>
        <button type="button" onClick={()=>{setSidebarOpen(false);abrirAcerca()}} aria-label={`Acerca del sistema, versión ${APP_VERSION}`} title={`Acerca del sistema · Versión ${APP_VERSION}`} className={`w-full flex items-center ${!mobile && sidebarCollapsed ? 'justify-center px-1' : 'justify-between px-3'} py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 transition-colors`}>
          {(mobile || !sidebarCollapsed) && <span className="text-xs font-medium tabular-nums">Versión: {APP_VERSION}</span>}
          <Info size={17} className="shrink-0" aria-hidden="true"/>
        </button>
      </div>
    </aside>
    {!mobile && sidebarCollapsed && pista && !menuFlotante && createPortal(
      <div role="tooltip" className="fixed z-[120] pointer-events-none rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xl"
        style={{ left: pista.left, top: pista.top, transform: 'translateY(-50%)' }}>
        {pista.texto}
      </div>, document.body
    )}
    {!mobile && sidebarCollapsed && grupoActivo && enlacesActivos.length > 0 && createPortal(
      <div ref={flyoutRef} role="navigation" aria-label={`Submódulos de ${grupoActivo.titulo}`}
        className="fixed z-[110] w-72 max-w-[calc(100vw-100px)] max-h-[min(75vh,560px)] overflow-y-auto rounded-xl border border-slate-700 bg-slate-900 p-2 text-white shadow-2xl"
        style={{ left: Math.min(menuFlotante.left, window.innerWidth - 300), top: Math.max(12, Math.min(menuFlotante.top, window.innerHeight - Math.min(560, 80 + enlacesActivos.length * 44) - 12)) }}>
        <div className="flex items-center justify-between px-3 py-2 border-b border-slate-700/80">
          <span className="text-xs font-bold text-slate-200">{grupoActivo.titulo}</span>
          <button type="button" className="p-1.5 rounded-md hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400" aria-label="Cerrar submenú" onClick={()=>setMenuFlotante(null)}><X size={16}/></button>
        </div>
        <div className="py-1">
          {enlacesActivos.map(({to,label,Icon})=>(
            <NavLink key={to} to={to} onClick={()=>{setMenuFlotante(null);setSidebarOpen(false)}}
              className={({isActive}) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400 ${isActive ? 'bg-blue-600 text-white' : 'text-slate-200 hover:bg-slate-800 hover:text-white'}`}>
              <Icon size={17} aria-hidden="true"/><span>{label}</span>
            </NavLink>
          ))}
        </div>
      </div>, document.body
    )}
    </>
  )

}

// Navegación táctil específica: no hereda los estados ni las dimensiones del sidebar de escritorio.
function MobileMenu({user,puedeVer,cerrar,toggle,dark,logout,abrirAcerca}) {
  const [buscar,setBuscar]=useState('')
  const [expandido,setExpandido]=useState(null)
  const permitidos=nav.filter(item =>
    (item.roles.includes(user?.rol) || (user?.rol?.startsWith('rol_') && !!item.modulo)) &&
    (!item.modulo || puedeVer(item.modulo)) && (item.to!=='/inventario/reportes'||puedeVer('inventario'))
  )
  const filtro=buscar.trim().toLocaleLowerCase('es')
  const coincide=item=>!filtro||item.label.toLocaleLowerCase('es').includes(filtro)
  const enlace=item=><NavLink key={item.to} to={item.to} end={item.to==='/'||item.to==='/inventario'}
    onClick={cerrar} aria-label={item.label}
    className={({isActive})=>`hsl-touch-link flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${isActive?'bg-blue-600 text-white':'bg-slate-800/45 text-slate-100 hover:bg-slate-800'}`}>
    <span className="shrink-0 w-9 h-9 grid place-items-center rounded-lg bg-slate-700/70"><item.Icon size={19}/></span>
    <span className="flex-1 min-w-0">{item.label}</span>
  </NavLink>
  return <section className="hsl-phone-menu flex flex-col h-full min-h-0 bg-slate-950 text-white" aria-label="Menú móvil">
    <header className="hsl-phone-heading shrink-0 flex items-center gap-2 px-3 py-2 border-b border-slate-700/70">
      <img src={logoHospital} alt="Hospital San Lorenzo" className="h-10 w-10 shrink-0 rounded-lg bg-white p-1 object-contain"/>
      <div className="min-w-0 flex-1"><strong className="block truncate text-sm">HSL Hostería</strong><span className="block truncate text-xs text-slate-400">Menú principal</span></div>
      <button type="button" onClick={cerrar} aria-label="Cerrar menú" className="h-11 w-11 shrink-0 grid place-items-center rounded-xl bg-slate-800"><X size={22}/></button>
    </header>
    <div className="shrink-0 px-3 pt-3 pb-2">
      <label className="relative block"><Search size={18} aria-hidden="true" className="absolute top-1/2 -translate-y-1/2 left-3 text-slate-400"/><span className="sr-only">Buscar módulo</span>
        <input type="search" value={buscar} onChange={e=>setBuscar(e.target.value)} placeholder="Buscar módulo..." className="w-full h-11 rounded-xl border border-slate-700 bg-slate-800 pl-10 pr-3 text-sm text-white"/>
      </label>
    </div>
    <nav aria-label="Módulos disponibles" className="hsl-phone-scroll flex-1 min-h-0 overflow-y-auto overscroll-contain px-2 pb-3 space-y-1">
      {permitidos.filter(i=>i.to==='/' && coincide(i)).map(enlace)}
      {GRUPOS.map(g=>{
        const items=permitidos.filter(i=>g.rutas.includes(i.to)&&(!filtro||coincide(i)||g.titulo.toLocaleLowerCase('es').includes(filtro)))
        if(!items.length)return null
        const abierto=!!filtro||expandido===g.id
        return <section key={g.id} className="rounded-xl border border-slate-800/90 overflow-hidden">
          <button type="button" aria-expanded={abierto} onClick={()=>setExpandido(abierto?null:g.id)} className="hsl-touch-link flex items-center w-full gap-3 text-left px-3 py-2.5 bg-slate-900 text-sm font-semibold">
            <g.Icon size={20} className="text-sky-400 shrink-0"/><span className="min-w-0 flex-1">{g.titulo}</span><ChevronDown size={18} className={abierto?'rotate-180':''}/>
          </button>
          {abierto&&<div className="space-y-1 p-2 bg-slate-950">{items.map(enlace)}</div>}
        </section>
      })}
      {!permitidos.some(i=>coincide(i)||GRUPOS.some(g=>g.titulo.toLocaleLowerCase('es').includes(filtro)&&g.rutas.includes(i.to)))&&<p className="p-4 text-center text-sm text-slate-400">No hay módulos con ese nombre.</p>}
    </nav>
    <footer className="hsl-phone-foot shrink-0 px-2 pt-2 pb-[max(.65rem,env(safe-area-inset-bottom))] border-t border-slate-800 bg-slate-950">
      <div className="hsl-phone-foot-actions flex items-center gap-2">
        <Link to="/mi-perfil" onClick={cerrar} className="min-w-0 flex-1 flex items-center gap-2 rounded-lg px-2 py-1.5 bg-slate-900">
          <AvatarPerfil user={user} size={32}/><span className="min-w-0"><span className="block truncate text-xs font-semibold">{user?.nombre}</span><span className="block truncate text-[11px] text-slate-400">Mi perfil</span></span>
        </Link>
        <button type="button" onClick={toggle} aria-label={dark?'Modo claro':'Modo oscuro'} className="min-h-10 min-w-10 grid place-items-center rounded-lg bg-slate-800">{dark?<Sun size={19}/>:<Moon size={19}/>}</button>
        <button type="button" onClick={logout} aria-label="Cerrar sesión" className="min-h-10 min-w-10 grid place-items-center rounded-lg bg-slate-800"><LogOut size={19}/></button>
        <button type="button" onClick={()=>{cerrar();abrirAcerca()}} aria-label="Acerca del sistema" className="min-h-10 min-w-10 grid place-items-center rounded-lg bg-slate-800"><Info size={19}/></button>
      </div>
    </footer>
  </section>
}

export default function Layout() {
  const { user, logout, avisoExpira, puedeVer } = useAuth()
  const { dark, toggle } = useTheme()
  const location = useLocation()
  const [grupoAbierto, setGrupoAbierto] = useState(null)
  useEffect(() => {
    const g=GRUPOS.find(g=>g.rutas.includes(location.pathname))
    if (g) setGrupoAbierto(g.id)
  },[location.pathname])
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const mobileDialogRef = useRef(null)
  const mobileOpenButtonRef = useRef(null)
  // Dialog nativo: foco confinado, fondo inerte y Escape gestionado por el navegador.
  // La barra lateral de escritorio permanece montada y no cambia con el menú móvil.
  useEffect(() => {
    const dialog = mobileDialogRef.current
    if (!dialog) return
    if (sidebarOpen && !dialog.open) { dialog.showModal(); dialog.querySelector('[aria-label="Cerrar menú"]')?.focus() }
    if (!sidebarOpen && dialog.open) { dialog.close(); mobileOpenButtonRef.current?.focus() }
  }, [sidebarOpen])
  useEffect(() => {
    setSidebarOpen(false)
  }, [location.key])
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1024px)')
    const closeOnDesktop = () => { if (media.matches) setSidebarOpen(false) }
    media.addEventListener?.('change', closeOnDesktop)
    return () => media.removeEventListener?.('change', closeOnDesktop)
  }, [])

  // Preferencia exclusivamente visual y separada por cuenta; no guarda credenciales.
  const sidebarPreferenceKey = user?.id != null ? `hsl-sidebar-collapsed:${user.id}` : null
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  useEffect(() => {
    if (!sidebarPreferenceKey) return
    try {
      setSidebarCollapsed(localStorage.getItem(sidebarPreferenceKey) === 'true')
    } catch { setSidebarCollapsed(false) }
  }, [sidebarPreferenceKey, user?.id])
  const toggleSidebarCollapsed = () => {
    const next = !sidebarCollapsed
    setSidebarCollapsed(next)
    if (sidebarPreferenceKey) {
      try { localStorage.setItem(sidebarPreferenceKey, String(next)) } catch { /* almacenamiento opcional */ }
    }
  }
  useEffect(()=>{const handler=e=>{if(!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='k'||document.querySelector('dialog[open]'))return;const search=[...document.querySelectorAll('input[type=search][aria-label="Buscar módulo"]')].find(x=>x.getClientRects().length);if(search){e.preventDefault();search.focus()}else if(window.matchMedia('(max-width:1023px)').matches){e.preventDefault();setSidebarOpen(true)}};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[])
  const [acercaAbierto, setAcercaAbierto] = useState(false)
  const acercaDialogRef = useRef(null)
  useEffect(() => {
    const element = acercaDialogRef.current
    if (!acercaAbierto || !element) return
    if (!element.open) element.showModal()
    return () => { if (element.open) element.close() }
  }, [acercaAbierto])
  const [filtroMenu, setFiltroMenu] = useState('')
  const [notif, setNotif] = useState(0)

  useEffect(() => {
    if (user?.rol === 'admin') {
      const cargar = () => api.get('/ausentismo/notificaciones').then(r => setNotif(r.data.total)).catch(()=>{})
      cargar()
      const t = setInterval(cargar, 60000)
      return () => clearInterval(t)
    }
  }, [user])


  const accesible = item => (item.roles.includes(user?.rol) || (user?.rol?.startsWith('rol_') && !!item.modulo)) && (!item.modulo || puedeVer(item.modulo)) && (item.to!=='/inventario/reportes'||puedeVer('inventario'))
  const accesosMovil = ['/', '/checklist', '/inventario'].map(path => nav.find(item => item.to === path)).filter(item => item && accesible(item))
  const rutaActual = nav.find(n=>n.to===location.pathname)
  const rutaAutorizada = !rutaActual || ((rutaActual.roles.includes(user?.rol) ||
    (user?.rol?.startsWith('rol_') && Boolean(rutaActual.modulo))) &&
    (!rutaActual.modulo || puedeVer(rutaActual.modulo)))
  const sidebarProps = {sidebarCollapsed,toggleSidebarCollapsed,user,grupoAbierto,setGrupoAbierto,puedeVer,setSidebarOpen,notif,toggle,dark,logout,filtroMenu,setFiltroMenu,abrirAcerca:()=>setAcercaAbierto(true)}
  return (
    <div className="h-[100dvh] overflow-hidden flex bg-slate-50 dark:bg-slate-900">
      {/* Sidebar desktop */}
      <Sidebar {...sidebarProps}/>

      {/* Panel móvil accesible y adaptativo. El modo escritorio no cambia. */}
      <dialog
        ref={mobileDialogRef}
        aria-label="Menú principal de HSL Hostería"
        onCancel={()=>setSidebarOpen(false)}
        onClose={() => { setSidebarOpen(false); mobileOpenButtonRef.current?.focus() }}
        onClick={event => { if (event.target === event.currentTarget) setSidebarOpen(false) }}
        className="hsl-mobile-dialog lg:hidden fixed inset-0 m-0 p-0 w-screen max-w-none h-[100dvh] max-h-none bg-transparent text-white overflow-hidden backdrop:bg-slate-950/45"
      >
        <div className="hsl-mobile-drawer h-full max-h-[100dvh] flex flex-col min-h-0 bg-slate-900 dark:bg-slate-950 shadow-2xl" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
          <MobileMenu user={user} puedeVer={puedeVer} cerrar={()=>{mobileDialogRef.current?.close();setSidebarOpen(false)}} toggle={toggle} dark={dark} logout={logout} abrirAcerca={()=>setAcercaAbierto(true)}/>
        </div>
      </dialog>

      <main className="hsl-app-main flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain">
        {/* Top bar móvil */}
        <div className="hsl-mobile-topbar lg:hidden flex items-center gap-2 px-4 py-2 bg-slate-900 border-b border-slate-800 sticky top-0 z-40">
          <button type="button" ref={mobileOpenButtonRef} aria-label="Abrir menú" aria-haspopup="dialog" aria-expanded={sidebarOpen} onClick={()=>setSidebarOpen(true)} className="h-11 w-11 -ml-2 flex items-center justify-center rounded-lg text-slate-200 hover:text-white hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400">
            <Menu size={22}/>
          </button>
          <div className="flex flex-1 items-center gap-2">
            <img src={logoHospital} alt="Hospital San Lorenzo" className="w-7 h-7 object-contain rounded bg-white p-0.5"/>
            <span className="text-white text-sm font-bold min-w-0 truncate">{location.pathname==='/mi-perfil'?'Mi perfil':rutaActual?.label || 'Resumen'}</span>
          </div>
        </div>
        <div className="hsl-main-content p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          {/* Mantener montados el menú y la barra móvil cuando llega un chunk nuevo. */}
          <Suspense fallback={<div role="status" aria-live="polite" className="min-h-[45vh] flex items-center justify-center text-slate-600 dark:text-slate-300"><span className="sr-only">Cargando contenido del módulo</span><div aria-hidden="true" className="w-8 h-8 rounded-full border-4 border-blue-600 border-t-transparent animate-spin"/></div>}>
            {rutaAutorizada ? <Outlet/> : <div role="alert" className="rounded-xl border border-amber-300 bg-amber-50 p-5 text-amber-900 dark:bg-slate-800 dark:text-amber-200"><h1 className="font-bold">Acceso no autorizado</h1><p className="mt-2 text-sm">Tu rol no tiene acceso a este módulo. Consulta con el administrador.</p></div>}
          </Suspense>
        </div>
        <nav aria-label="Accesos rápidos" className="hsl-quick-nav lg:hidden">
          {accesosMovil.map(item => <NavLink key={item.to} to={item.to} end={item.to === '/'||item.to==='/inventario'}
            className={({isActive}) => `hsl-quick-link ${isActive ? 'is-active' : ''}`}>
            <item.Icon size={20} aria-hidden="true"/><span>{item.to === '/' ? 'Inicio' : item.label}</span>
          </NavLink>)}
          <button type="button" className="hsl-quick-link" onClick={()=>setSidebarOpen(true)} aria-haspopup="dialog" aria-expanded={sidebarOpen} aria-label="Ver todos los módulos">
            <LayoutGrid size={20} aria-hidden="true"/><span>Módulos</span>
          </button>
        </nav>
      </main>
      {acercaAbierto && (
        <dialog ref={acercaDialogRef} aria-label="Acerca del sistema" onClose={()=>setAcercaAbierto(false)} onCancel={()=>setAcercaAbierto(false)} className="w-[calc(100%-1.5rem)] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-2xl bg-slate-50 dark:bg-slate-900 p-4 sm:p-6 shadow-2xl border border-slate-200 dark:border-slate-700 backdrop:bg-slate-950/70">
          <button type="button" onClick={()=>setAcercaAbierto(false)} aria-label="Cerrar acerca del sistema" title="Cerrar" className="absolute top-3 right-3 z-10 h-9 w-9 flex items-center justify-center rounded-lg bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400"><X size={20}/></button>
          <AcercaSistema/>
        </dialog>
      )}
    </div>
  )
}
