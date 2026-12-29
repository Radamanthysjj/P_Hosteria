import React, { Suspense } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import './index.css'
import { AuthProvider, useAuth } from './context/AuthContext'
import { ThemeProvider } from './context/ThemeContext'
import Layout        from './components/Layout'
import Feedback from './components/Feedback'
const Login = React.lazy(() => import('./pages/Login'))
const Recuperar = React.lazy(() => import('./pages/Recuperar'))
const Historico = React.lazy(() => import('./pages/Historico'))
const Dashboard = React.lazy(() => import('./pages/Dashboard'))
const Checklist = React.lazy(() => import('./pages/Checklist'))
const EvidenciasLimpieza = React.lazy(() => import('./pages/EvidenciasLimpieza'))
const Personal = React.lazy(() => import('./pages/Personal'))
const MovimientosInventario = React.lazy(() => import('./pages/MovimientosInventario'))
const Inventario = React.lazy(() => import('./pages/Inventario'))
const CentroReportesInventario = React.lazy(() => import('./pages/CentroReportesInventario'))
const DashboardInventarios = React.lazy(() => import('./pages/DashboardInventarios'))
const SolicitudesCocina = React.lazy(() => import('./pages/SolicitudesCocina'))
const Archivos = React.lazy(() => import('./pages/Archivos'))
const Reporte = React.lazy(() => import('./pages/CentroReportes'))
const Usuarios = React.lazy(() => import('./pages/Usuarios'))
const RolesPermisos = React.lazy(() => import('./pages/RolesPermisos'))
const CargaInicialInventario = React.lazy(() => import('./pages/CargaInicialInventario'))
const AnalisisOperativo = React.lazy(() => import('./pages/AnalisisOperativo'))
const OperacionesHosteria = React.lazy(() => import('./pages/OperacionesHosteria'))
const Sedes = React.lazy(() => import('./pages/Sedes'))
const Feriados = React.lazy(() => import('./pages/Feriados'))
const Departamentos = React.lazy(() => import('./pages/Departamentos'))
const Areas = React.lazy(() => import('./pages/Areas'))
const Auditoria = React.lazy(() => import('./pages/Auditoria'))
const Backup = React.lazy(() => import('./pages/Backup'))
const Correo = React.lazy(() => import('./pages/Correo'))
const TurnosDiarios = React.lazy(() => import('./pages/TurnosDiarios'))
const MisTareas = React.lazy(() => import('./pages/MisTareas'))
const Asistencia = React.lazy(() => import('./pages/Asistencia'))
const Ausentismo = React.lazy(() => import('./pages/Ausentismo'))
const RolesExcel = React.lazy(() => import('./pages/RolesExcel'))
const AcercaSistema = React.lazy(() => import('./pages/AcercaSistema'))
const MiPerfil = React.lazy(() => import('./pages/MiPerfil'))
const Conectados = React.lazy(() => import('./pages/Conectados'))

function PageLoading() {
  return <div role="status" aria-live="polite" className="min-h-[50vh] flex items-center justify-center text-slate-700 dark:text-slate-200">
    <span className="sr-only">Cargando módulo</span>
    <div aria-hidden="true" className="w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
  </div>
}

function StandalonePage({ children }) {
  return <Suspense fallback={<PageLoading/>}>{children}</Suspense>
}

function Protected({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
      <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  // Empleados solo van a /mis-tareas
  if (user.rol === 'empleado') return <Navigate to="/mis-tareas" replace />
  return children
}

// La vista específica de inventarios y el Centro de Reportes son accesos independientes.
function InventoryReportRoute(){
  const {puedeVer}=useAuth();
  return puedeVer('inventario_reportes')&&puedeVer('inventario')?<CentroReportesInventario/>:<div role="alert" className="card p-5">Sin permiso para consultar reportes de inventarios.</div>;
}

function ProtectedEmpleado({ children }) {
  const { user, loading } = useAuth()
  if (loading) return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-900">
      <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"/>
    </div>
  )
  if (!user) return <Navigate to="/login" replace />
  return children
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <ThemeProvider>
        <Feedback/>
        <BrowserRouter>
          {/* MWG3: No envolver Routes/Layout con Suspense: evita desmontar el menú al cargar un módulo. */}
          <Routes>
            <Route path="/login" element={<StandalonePage><Login /></StandalonePage>} />
            <Route path="/recuperar" element={<StandalonePage><Recuperar /></StandalonePage>} />
            <Route path="/recuperar/:token" element={<StandalonePage><Recuperar /></StandalonePage>} />
            <Route path="/" element={<Protected><Layout /></Protected>}>
              <Route index element={<Dashboard />} />
              <Route path="historico" element={<Historico />} />
              <Route path="mi-perfil" element={<MiPerfil/>}/>
              <Route path="usuarios-conectados" element={<Conectados/>}/>
              <Route path="checklist"  element={<Checklist />} />
              <Route path="evidencias-limpieza" element={<EvidenciasLimpieza />} />
              <Route path="personal"   element={<Personal />} />
              <Route path="inventario" element={<Inventario />} />
              <Route path="inventario/movimientos" element={<MovimientosInventario />} />
              <Route path="inventario/reportes" element={<InventoryReportRoute />} />
              <Route path="inventario/dashboard" element={<DashboardInventarios />} />
              <Route path="cocina/solicitudes" element={<SolicitudesCocina />} />
              <Route path="archivos"   element={<Archivos />} />
              <Route path="reporte"    element={<Reporte />} />
              <Route path="usuarios"   element={<Usuarios />} />
              <Route path="roles-permisos" element={<RolesPermisos />} />
              <Route path="inventario/apertura" element={<CargaInicialInventario />} />
              <Route path="inventario/analisis" element={<AnalisisOperativo />} />
              <Route path="hosteria/operaciones" element={<OperacionesHosteria />} />
              <Route path="sedes"      element={<Sedes />} />
              <Route path="feriados"   element={<Feriados />} />
              <Route path="departamentos" element={<Departamentos />} />
              <Route path="areas" element={<Areas />} />
              <Route path="auditoria"  element={<Auditoria />} />
              <Route path="configuracion/correo" element={<Correo />} />
              <Route path="backup"      element={<Backup />} />
              <Route path="acerca" element={<AcercaSistema />} />
              <Route path="turnos"      element={<TurnosDiarios />} />
              <Route path="asistencia"  element={<Asistencia />} />
              <Route path="ausentismo"  element={<Ausentismo />} />
              <Route path="roles-turnos" element={<RolesExcel />} />
            </Route>
            <Route path="/mi-perfil-empleado" element={<ProtectedEmpleado><StandalonePage><MiPerfil/></StandalonePage></ProtectedEmpleado>}/>
            <Route path="/mis-tareas" element={<ProtectedEmpleado><StandalonePage><MisTareas /></StandalonePage></ProtectedEmpleado>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </AuthProvider>
  </React.StrictMode>
)
