require('dotenv').config()
const express = require('express')
const cors    = require('cors')
const path    = require('path')
const fs      = require('fs')
const app     = express()

// Solicitudes externas: una instalación local no necesita CORS abierto.
const corsOrigin = process.env.CORS_ORIGIN
if (corsOrigin) app.use(cors({ origin: corsOrigin.split(',').map(v => v.trim()) }))
app.disable('x-powered-by')
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()')
  next()
})
// La restauración histórica envía el backup como JSON; mantener su límite específico.
app.use('/api/backup/restaurar', express.json({ limit: '200mb', inflate: false }))
app.use(express.json({ limit: '2mb', inflate: false }))
// Límite conservador ante fuerza bruta de PIN/contraseña; funciona por proceso.
const loginHits = new Map()
app.use(['/api/auth/login', '/api/auth/login/empleado'], (req, res, next) => {
  const now = Date.now()
  if (loginHits.size > 10000) {
    for (const [key, value] of loginHits) if (now - value.start > 15 * 60000) loginHits.delete(key)
  }
  const key = `${req.ip}:${req.path}`
  const entry = loginHits.get(key)
  const current = !entry || now - entry.start > 15 * 60000 ? { start: now, hits: 0 } : entry
  current.hits += 1
  loginHits.set(key, current)
  if (current.hits > 30) return res.status(429).json({ error: 'Demasiados intentos. Probá nuevamente en 15 minutos.' })
  next()
})
// Protección CSRF para autenticación por cookie; rechaza orígenes cruzados.
app.use('/api', (req,res,next) => {
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next()
  const source = req.get('origin') || req.get('referer')
  if (source) {
    try {
      const incoming = new URL(source)
      const expectedHost = req.get('host')
      if (incoming.host !== expectedHost) return res.status(403).json({error:'Origen no autorizado'})
    } catch { return res.status(403).json({error:'Origen no válido'}) }
  } else if (req.headers.cookie?.includes('hsl_sesion=')) {
    return res.status(403).json({error:'Se requiere un origen verificable'})
  }
  next()
})
// Notificaciones de cambios: no incluyen nombres, datos clínicos ni contenido de registros.
// El cliente siempre vuelve a consultar sus propios endpoints con permisos y filtros.
const { authMiddleware } = require('./middleware/auth')
const { registrarCliente, emitirCambios, clasificarCambio } = require('./services/cambiosEnVivo')
app.get('/api/eventos', authMiddleware, (req, res) => registrarCliente(req, res))
app.use('/api', (req, res, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next()
  // Las respuestas exitosas se emiten después de confirmar la operación.
  res.once('finish', () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return
    const canal = clasificarCambio(req.path)
    if (canal) emitirCambios(canal)
  })
  next()
})
app.use('/api', require('./routes'))

// Verificación de que el backend terminó la inicialización y puede atender solicitudes.
app.get('/api/estado', (_req, res) => res.json({ ok: true }))

const PORT = process.env.PORT || 4000

async function aplicarMigracionesLocales() {
  const dbMigracion = require('./config/db')
  await dbMigracion.query(require('./services/firmasReportes').ddl)
  await dbMigracion.query(require('./services/historico').ddl)
  for(const sql of require('./services/historicoAvanzado').ddl) await dbMigracion.query(sql)
  await dbMigracion.query(require('./services/firmasPersonales').ddl)
  const addColumn = async (tabla, columna, tipo) => {
    try { await dbMigracion.query(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${tipo}`) }
    catch (error) { if (error.code !== 'ER_DUP_FIELDNAME') throw error }
  }
  // MWG12: migrate fresh and existing installations without discarding historical requests.
  await addColumn('firmas_config','tratamiento','VARCHAR(30) NULL')
  await dbMigracion.query(`CREATE TABLE IF NOT EXISTS firmas_imagenes (
    documento VARCHAR(80) NOT NULL, posicion VARCHAR(15) NOT NULL,
    png MEDIUMBLOB NOT NULL, actualizado DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY(documento,posicion)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  await dbMigracion.query(`CREATE TABLE IF NOT EXISTS cocina_solicitud_firmas (
    solicitud_id BIGINT NOT NULL, posicion VARCHAR(15) NOT NULL,
    png MEDIUMBLOB NOT NULL, registrado DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY(solicitud_id,posicion),
    FOREIGN KEY(solicitud_id) REFERENCES cocina_solicitudes(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  const [[facturaCol]] = await dbMigracion.query(`SELECT IS_NULLABLE AS permite_nulo
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='cocina_recepciones' AND COLUMN_NAME='factura'`)
  if (facturaCol?.permite_nulo === 'NO')
    await dbMigracion.query('ALTER TABLE cocina_recepciones MODIFY factura VARCHAR(80) NULL')
  await addColumn('cocina_recepciones','referencia_recepcion','VARCHAR(80) NULL')
  await addColumn('cocina_recepciones','fecha_factura','DATE NULL')
  await addColumn('inventario_movimientos','cocina_recepcion_id','BIGINT NULL')
  // MWG11: columnas no destructivas para vincular facturas posteriores a recepciones físicas.
  const invDb = require('./config/db')
  for (const [col, ddl] of [
    ['referencia_recepcion', 'VARCHAR(80) NULL'],
    ['fecha_factura', 'DATE NULL']
  ]) {
    try { await invDb.query(`ALTER TABLE inventario_movimientos ADD COLUMN ${col} ${ddl}`) }
    catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e }
  }
  // Tabla creada también en instalaciones anteriores sin alterar otros registros.
  const dbSesion = require('./config/db')
  await dbSesion.query(`CREATE TABLE IF NOT EXISTS auth_sesiones (
    token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
    tipo ENUM('usuario','empleado') NOT NULL,
    principal_id INT NOT NULL,
    ultima_actividad DATETIME NOT NULL,
    vence DATETIME NOT NULL,
    INDEX idx_vencimiento (vence), INDEX idx_principal (tipo,principal_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)

  // Presencia: independiente de las consultas automáticas del navegador.
  try {
    await dbSesion.query('ALTER TABLE auth_sesiones ADD COLUMN ultima_interaccion DATETIME NULL')
  } catch (e) { if (e.code !== 'ER_DUP_FIELDNAME') throw e }
  await dbSesion.query(`CREATE TABLE IF NOT EXISTS perfil_fotos (
    tipo ENUM('usuario','empleado') NOT NULL,
    principal_id INT NOT NULL,
    archivo VARCHAR(90) NOT NULL,
    mime VARCHAR(32) NOT NULL,
    actualizado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (tipo,principal_id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)

  const db = require('./config/db')
  const { fechaHoraLocalSQL } = require('./utils/fecha')

  try {
    // Ampliar catálogo de roles en instalaciones existentes.
    await db.query("ALTER TABLE usuarios MODIFY COLUMN rol VARCHAR(40) NOT NULL DEFAULT 'supervisor'")
    await require('./services/rolesPermisos').asegurarTabla()
    try {
      await db.query('ALTER TABLE asignaciones_diarias ADD COLUMN area_ids_json TEXT NULL AFTER zona')
      console.log('✓ Soporte de checklist por asignación habilitado')
    } catch (e) {
      if (e.code !== 'ER_DUP_FIELDNAME') throw e
    }

    // Migración v2.23 — separar la asignación diaria de la asignación histórica.
    // Versiones anteriores reutilizaban chequeos.asignacion_id para IDs de
    // asignaciones_diarias. En bases antiguas ese campo puede conservar una FK
    // hacia la tabla `asignaciones`, provocando ER_NO_REFERENCED_ROW_2 y haciendo
    // imposible marcar cualquier tarea. Desde ahora asig_diaria_id es la
    // referencia canónica del checklist diario.
    for (const [columna, definicion] of [
      ['turno_diario_id', 'INT NULL'],
      ['asig_diaria_id',  'INT NULL']
    ]) {
      const [[existeCol]] = await db.query(
        `SELECT COUNT(*) AS n FROM information_schema.COLUMNS
         WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chequeos' AND COLUMN_NAME=?`,
        [columna]
      )
      if (!existeCol.n) await db.query(`ALTER TABLE chequeos ADD COLUMN ${columna} ${definicion}`)
    }

    // Permitir NULL en la referencia legada; no se usa para chequeos nuevos.
    await db.query('ALTER TABLE chequeos MODIFY COLUMN asignacion_id INT NULL')

    // Eliminar solamente FKs antiguas que estén ligadas a asignacion_id.
    const [fksAsignacion] = await db.query(`
      SELECT DISTINCT k.CONSTRAINT_NAME
      FROM information_schema.KEY_COLUMN_USAGE k
      WHERE k.TABLE_SCHEMA=DATABASE()
        AND k.TABLE_NAME='chequeos'
        AND k.COLUMN_NAME='asignacion_id'
        AND k.REFERENCED_TABLE_NAME IS NOT NULL`)
    for (const fk of fksAsignacion) {
      await db.query(`ALTER TABLE chequeos DROP FOREIGN KEY \`${fk.CONSTRAINT_NAME.replace(/`/g, '')}\``)
    }

    // Recuperar chequeos de versiones intermedias donde el ID diario se guardó
    // en asignacion_id y dejar poblada la referencia canónica.
    await db.query(`
      UPDATE chequeos c
      JOIN asignaciones_diarias ad
        ON ad.id=c.asignacion_id AND ad.personal_id=c.personal_id AND ad.fecha=c.fecha
      SET c.asig_diaria_id=ad.id,
          c.turno_diario_id=ad.turno_diario_id
      WHERE c.asig_diaria_id IS NULL`)

    const [[idxDiaria]] = await db.query(`
      SELECT COUNT(*) AS n FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='chequeos' AND INDEX_NAME='unico_chequeo_diario'`)
    if (!idxDiaria.n) {
      await db.query('ALTER TABLE chequeos ADD UNIQUE KEY unico_chequeo_diario (personal_id,item_id,fecha,asig_diaria_id)')
    }
    console.log('✓ Estructura del checklist diario verificada')

    // v2.25 — Auditoría en hora local de Honduras. Algunas instalaciones
    // antiguas guardaron CURRENT_TIMESTAMP en UTC y por la noche mostraban
    // registros del día siguiente. Se detecta una sola vez usando una regla
    // segura: una auditoría no puede estar varias horas en el futuro.
    await db.query(`CREATE TABLE IF NOT EXISTS app_migrations (
      clave VARCHAR(100) PRIMARY KEY,
      aplicado DATETIME NOT NULL,
      detalle VARCHAR(255) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
    const [[auditMig]] = await db.query("SELECT clave FROM app_migrations WHERE clave='v2_25_auditoria_honduras' LIMIT 1")
    if (!auditMig) {
      const [[mx]] = await db.query("SELECT DATE_FORMAT(MAX(fecha), '%Y-%m-%d %H:%i:%s') AS max_fecha FROM auditoria")
      const ahoraLocal = fechaHoraLocalSQL()
      let corregidos = 0
      if (mx?.max_fecha) {
        const wall = v => {
          const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/)
          return m ? Date.UTC(+m[1], +m[2]-1, +m[3], +m[4], +m[5], +m[6]) : NaN
        }
        const diferenciaHoras = (wall(mx.max_fecha) - wall(ahoraLocal)) / 3600000
        if (diferenciaHoras > 2 && diferenciaHoras <= 8) {
          // Por integridad de datos no movemos todo el historial a ciegas. Solo
          // corregimos timestamps imposibles que todavía están en el futuro
          // respecto a Honduras y encajan con el desfase UTC (+6 h).
          const [r] = await db.query(
            `UPDATE auditoria
             SET fecha=DATE_SUB(fecha, INTERVAL 6 HOUR)
             WHERE fecha > ? AND fecha <= DATE_ADD(?, INTERVAL 8 HOUR)`,
            [ahoraLocal, ahoraLocal]
          )
          corregidos = r.affectedRows || 0
          console.log(`✓ Auditoría futura corregida de UTC a Honduras: ${corregidos} registros`)
        }
      }
      await db.query(
        "INSERT INTO app_migrations (clave, aplicado, detalle) VALUES ('v2_25_auditoria_honduras', ?, ?)",
        [ahoraLocal, corregidos ? `Se restaron 6 horas a ${corregidos} registros` : 'No se detectaron fechas UTC desplazadas']
      )
    }


  } catch (e) {
    console.error('⚠ No se pudieron completar las migraciones locales:', e.message)
  }
}

// La cuenta inicial se crea SOLO en una base vacía mediante los datos temporales
// escritos localmente por configurar_inicial.py. Nunca se incluyen credenciales
// administrativas fijas en el código ni en el esquema SQL.
async function crearAdministradorInicial(db) {
  const [[row]] = await db.query("SELECT COUNT(*) AS n FROM usuarios WHERE rol='admin'")
  if (Number(row.n) > 0) return
  const archivo = '/app/setup/bootstrap_admin.json'
  if (!fs.existsSync(archivo)) {
    throw Error('No hay administrador inicial. Ejecutá INICIAR_MAC.sh o INICIAR_WINDOWS.bat para configurar una instalación nueva.')
  }
  const info = JSON.parse(fs.readFileSync(archivo, 'utf8'))
  const email = String(info.email || '').trim().toLowerCase()
  const nombre = String(info.nombre || '').trim()
  const password = String(info.password || '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || nombre.length < 2 || password.length < 12) {
    throw Error('Datos de configuración inicial inválidos.')
  }
  const bcrypt = require('bcrypt')
  const hash = await bcrypt.hash(password, 12)
  await db.query('INSERT INTO usuarios (nombre,email,password_hash,rol,sede_id) VALUES (?,?,?,?,NULL)',
    [nombre, email, hash, 'admin'])
  // Eliminar el archivo con contraseña en texto claro inmediatamente después de usarlo.
  fs.unlinkSync(archivo)
  console.log('✓ Administrador inicial creado; configuración temporal eliminada.')
}

async function iniciar() {
  await aplicarMigracionesLocales()
  // La instalación nueva se inicializa completamente desde mysql/init.sql.
  const db = require('./config/db')
  const [[ready]] = await db.query("SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='cocina_solicitudes'")
  if (!ready.n) throw Error('Esquema incompleto: se necesita una base inicializada con mysql/init.sql.')
  // Esquema idempotente en instalaciones que vienen de 19.6; no elimina datos.
  await db.query(`CREATE TABLE IF NOT EXISTS cocina_solicitud_consecutivos (
    anio SMALLINT UNSIGNED PRIMARY KEY, ultimo INT UNSIGNED NOT NULL DEFAULT 0
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  await db.query(`CREATE TABLE IF NOT EXISTS cocina_solicitud_revisiones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY, solicitud_id BIGINT NOT NULL,
    usuario_id INT NOT NULL, accion VARCHAR(45) NOT NULL, motivo VARCHAR(500),
    antes_json JSON NULL, despues_json JSON NULL,
    creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_solicitud_revisiones (solicitud_id,id),
    FOREIGN KEY (solicitud_id) REFERENCES cocina_solicitudes(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  await db.query(`CREATE TABLE IF NOT EXISTS hosteria_operaciones (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    servicio ENUM('lavanderia','sastreria') NOT NULL,
    tipo VARCHAR(40) NOT NULL, fecha DATE NOT NULL,
    departamento VARCHAR(140) NOT NULL, descripcion VARCHAR(200) NOT NULL,
    cantidad DECIMAL(12,2) NOT NULL, unidad VARCHAR(30) NOT NULL,
    referencia VARCHAR(80) NULL, observaciones VARCHAR(500) NULL,
    usuario_id INT NOT NULL, creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_operacion_servicio_fecha(servicio,fecha),
    FOREIGN KEY(usuario_id) REFERENCES usuarios(id)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  const [[campoDepartamento]]=await db.query(`SELECT COUNT(*) AS n FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='inventario_movimientos' AND COLUMN_NAME='departamento_destino'`)
  if(!campoDepartamento.n)await db.query('ALTER TABLE inventario_movimientos ADD COLUMN departamento_destino VARCHAR(140) NULL')
  // Migración 19.8 idempotente; crea tablas adicionales sin limpiar datos existentes.
  const sqlRoles = fs.readFileSync(path.resolve(__dirname,'./migrations/19_8_roles_excel.sql'),'utf8')
  for(const statement of sqlRoles.replace(/^--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean)) await db.query(statement)
  // 19.9: datos identificativos y adscripción sin eliminar ni reemplazar trabajadores.
  // En registros históricos, inferir servicio por el departamento; los casos sin
  // departamento quedan provisionalmente en Limpieza y se pueden reclasificar.
  const [colsPersonal] = await db.query(`SELECT COLUMN_NAME AS nombre FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='personal'`)
  const existentes = new Set(colsPersonal.map(c=>c.nombre))
  for (const [col, sql] of Object.entries({
    servicio: "ALTER TABLE personal ADD COLUMN servicio VARCHAR(20) NOT NULL DEFAULT 'limpieza'",
    identidad: "ALTER TABLE personal ADD COLUMN identidad CHAR(13) NULL",
    correo: "ALTER TABLE personal ADD COLUMN correo VARCHAR(254) NULL",
    celular: "ALTER TABLE personal ADD COLUMN celular VARCHAR(8) NULL",
    rtn: "ALTER TABLE personal ADD COLUMN rtn CHAR(14) NULL"
  })) if (!existentes.has(col)) await db.query(sql)
  const [indices] = await db.query(`SELECT INDEX_NAME FROM information_schema.STATISTICS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='personal'`)
  if (!indices.some(i=>i.INDEX_NAME==='uq_personal_identidad'))
    await db.query('ALTER TABLE personal ADD UNIQUE KEY uq_personal_identidad (identidad)')
  const [migracion] = await db.query("SELECT clave FROM app_migrations WHERE clave='v19_9_personal_servicio' LIMIT 1")
  if (!migracion.length) {
    await db.query(`UPDATE personal p LEFT JOIN departamentos d ON d.id=p.departamento_id
      SET p.servicio=CASE
        WHEN LOWER(COALESCE(d.nombre,'')) LIKE '%lavander%' THEN 'lavanderia'
        WHEN LOWER(COALESCE(d.nombre,'')) LIKE '%cocina%' THEN 'cocina'
        WHEN LOWER(COALESCE(d.nombre,'')) LIKE '%sastrer%' THEN 'sastreria'
        ELSE 'limpieza' END`)
    await db.query("INSERT INTO app_migrations (clave,aplicado,detalle) VALUES ('v19_9_personal_servicio',NOW(),'Campos personales y adscripción por servicio; revisar registros históricos sin departamento')")
  }
  // 19.9.3: ampliar únicamente el catálogo de artículos. NULL significa
  // pendiente de clasificar; no altera cantidades, precios ni movimientos.
  const [[colClasificacion]] = await db.query(`SELECT COUNT(*) AS n FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='inventario_items' AND COLUMN_NAME='clasificacion_cocina'`)
  if (!colClasificacion.n) await db.query(`ALTER TABLE inventario_items
    ADD COLUMN clasificacion_cocina ENUM('perecederos','abarroteria') NULL DEFAULT NULL`)
  // 19.9.5: evidencias vinculadas a asignaciones; no modifica registros previos.
  const sqlEvidencias = fs.readFileSync(path.resolve(__dirname, './migrations/19_9_5_evidencias.sql'), 'utf8')
  for (const statement of sqlEvidencias.replace(/^--.*$/gm, '').split(';').map(x => x.trim()).filter(Boolean)) await db.query(statement)
  // Biblioteca general por servicio; conserva archivos existentes y sus vínculos.
  const [colsArchivos] = await db.query(`SELECT COLUMN_NAME AS nombre FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='archivos'`)
  const colsArch = new Set(colsArchivos.map(x=>x.nombre))
  for(const [c,ddl] of Object.entries({
    servicio: "ALTER TABLE archivos ADD COLUMN servicio VARCHAR(20) NULL",
    categoria_documental: "ALTER TABLE archivos ADD COLUMN categoria_documental VARCHAR(50) NULL",
    eliminado_en: "ALTER TABLE archivos ADD COLUMN eliminado_en DATETIME NULL",
    eliminado_por: "ALTER TABLE archivos ADD COLUMN eliminado_por INT NULL"
  }))if(!colsArch.has(c))await db.query(ddl)
  await crearAdministradorInicial(db)
  require('./services/backupProgramado').iniciar()
  app.listen(PORT, '0.0.0.0', () => {
    console.log('='.repeat(50))
    console.log('  Sistema de Limpieza Hospitalaria — API')
    console.log(`  http://localhost:${PORT}`)
    console.log('='.repeat(50))
  })
}

iniciar().catch(err => {
  console.error('✗ No se pudo iniciar la API:', err)
  process.exit(1)
})

// Migración idempotente: documentos vinculados sin eliminar registros existentes.
const esquemaDocs = require('./config/db')
esquemaDocs.query(`CREATE TABLE IF NOT EXISTS documentos_vinculados (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, archivo_id INT NOT NULL UNIQUE,
 entidad ENUM('solicitud','recepcion','inventario_item','inventario_movimiento') NOT NULL,
 entidad_id BIGINT NOT NULL, sha256 CHAR(64) NOT NULL, eliminado_en DATETIME NULL,
 eliminado_por INT NULL, creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_documentos_registro(entidad,entidad_id,eliminado_en),
 FOREIGN KEY (archivo_id) REFERENCES archivos(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`)
 .then(()=>console.log('Esquema documental preparado'))
 .catch(e=>console.error('Esquema documental:',e.message))
