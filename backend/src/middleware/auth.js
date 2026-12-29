const db  = require('../config/db')

const { verifySession, clearCookie } = require('../services/session')
const authMiddleware = async (req, res, next) => {
  try {
    const user = await verifySession(req)
    if (!user) { clearCookie(res); return res.status(401).json({ error: 'Sesión finalizada. Iniciá sesión nuevamente.' }) }
    req.user = user
    next()
  } catch (err) { console.error('Error al validar sesión:',err.message); return res.status(500).json({error:'No fue posible validar la sesión'}) }
}

const soloAdmin = (req, res, next) =>
  req.user?.rol === 'admin' ? next() : res.status(403).json({ error: 'Solo administradores' })

// Permisos a la carta por módulo. El admin siempre tiene acceso total.
// Si un supervisor NO tiene una fila configurada para ese módulo, se le
// permite (comportamiento actual, para no romper cuentas ya en uso) — la
// restricción solo aplica cuando el admin la configura explícitamente.
// MWG8: Correspondencia de recursos HTTP con los permisos visibles de navegación.
// Las rutas no clasificadas mantienen su comprobación original (fail-closed
// para roles personalizados que no tengan un permiso legado explícito).
function moduloRuta(ruta, modulo) {
  const p=String(ruta||'').replace(/^\/api(?=\/)/,'')
  if(p.startsWith('/roles-excel/asistencia-manual'))return 'asistencia'
  if(p.startsWith('/roles-excel/'))return 'roles_excel'
  if(p.startsWith('/limpieza/evidencias'))return 'evidencias_limpieza'
  if(p.startsWith('/inventario/dashboard'))return 'inventario_dashboard'
  if(p.startsWith('/inventario/reporte'))return 'inventario_reportes'
  if(p.startsWith('/inventario/kardex'))return 'inventario_analisis'
  if(p.startsWith('/inventario/apertura'))return 'inventario_apertura'
  if(p.startsWith('/cocina/solicitudes-dashboard'))return 'inventario_dashboard'
  if(p.startsWith('/cocina/solicitudes')||p.startsWith('/cocina/firmas')||p.startsWith('/cocina/recepciones/'))return 'pedidos_cocina'
  if(p.startsWith('/hosteria/'))return 'operaciones_servicio'
  if(p.startsWith('/cocina/productos')||p.startsWith('/cocina/catalogo'))return 'inventario'
  if(p.startsWith('/inventario/'))return 'inventario'
  if(p==='/dashboard'||p.startsWith('/dashboard/'))return 'resumen'
  if(p.startsWith('/turnos-diarios'))return 'turnos'
  if(p.startsWith('/turnos-laborales')||p.startsWith('/programacion-laboral')||p.startsWith('/cambios-turno'))return 'roles_excel'
  if(p.startsWith('/saldo-vacaciones'))return 'ausentismo'
  if(p.startsWith('/asistencia'))return 'asistencia'
  if(p.startsWith('/ausentismo'))return 'ausentismo'
  if(p.startsWith('/chequeos')||p.startsWith('/observaciones'))return 'checklist'
  if(p.startsWith('/personal')||p.startsWith('/asignaciones'))return 'personal'
  if(p.startsWith('/archivos')||p.startsWith('/documentos'))return 'archivos'
  if(p.startsWith('/reporte'))return 'reportes'
  return modulo
}

// Accesos mínimos del portal de empleados. Un empleado solo puede consultar
// sus turnos (filtrados por personal_id en el controlador) y gestionar sus
// evidencias de checklist (validadas por asignación y sede en el controlador).
// NO incluye la administración de turnos, reglas, informes ni revisiones.
function accesoPortalEmpleado(usuario, metodo, ruta) {
  if (usuario?.rol !== 'empleado') return false
  const p = String(ruta || '').replace(/^\/api(?=\/)/, '')
  const m = String(metodo || '').toUpperCase()
  if (m === 'GET' && p === '/turnos-diarios') return true
  if (m === 'GET' && (p === '/limpieza/evidencias/reglas' || p === '/limpieza/evidencias' || /^\/limpieza\/evidencias\/foto\/\d+$/.test(p))) return true
  if (m === 'POST' && p === '/limpieza/evidencias') return true
  return false
}

function verificarPermiso(modulo, nivel = 'ver') {
  return async (req,res,next) => {
    try {
      if (accesoPortalEmpleado(req.user, req.method, req.path)) return next()
      // El módulo Checklists necesita consultar los turnos asignados del día.
      // Un rol con permiso Ver Checklist puede cargar esa lista aunque el
      // permiso independiente de administrar turnos esté desactivado.
      // Solo se extiende a GET /turnos-diarios; nunca a cambios ni historiales.
      if (req.method === 'GET' && req.path === '/turnos-diarios' && req.user?.rol !== 'empleado') {
        const servicio = require('../services/rolesPermisos')
        const [turnos, checklist] = await Promise.all([
          servicio.efectivo(req.user, 'turnos'),
          servicio.efectivo(req.user, 'checklist')
        ])
        if (turnos.ver || checklist.ver) return next()
        return res.status(403).json({error:'No tenés permiso para consultar los turnos o checklists.'})
      }
      const p=await require('../services/rolesPermisos').efectivo(req.user,moduloRuta(req.path,modulo))
      if(!(nivel==='editar'?p.editar:p.ver))return res.status(403).json({error:'No tenés permiso para esta operación.'})
      next()
    }catch(e){console.error('verificarPermiso',e);res.status(500).json({error:'No se pudo validar el permiso'})}
  }
}

module.exports = { authMiddleware, soloAdmin, verificarPermiso, moduloRuta, accesoPortalEmpleado }
