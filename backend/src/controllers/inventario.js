const {excelPrint,footer}=require('../services/reportLayout')
const db     = require('../config/db')
const path   = require('path')
const fs     = require('fs')
const { registrarAuditoria } = require('./auditoria')
const { hoyLocal } = require('../utils/fecha')
const { validarEntrada, proveedorValido, referenciaValida, facturaValida, fechaValida } = require('../utils/validacionInventario')


// ── INVENTARIO ALMACENES ──────────────────────────────────────
exports.listarAlmacenes = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM inventario_almacenes WHERE activo=TRUE ORDER BY id')
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

// ── INVENTARIO CATEGORÍAS ─────────────────────────────────────
exports.listarCategorias = async (req, res) => {
  const { almacen_id } = req.query
  try {
    let sql = 'SELECT c.*, a.nombre AS almacen_nombre FROM inventario_categorias c JOIN inventario_almacenes a ON a.id=c.almacen_id WHERE c.activo=TRUE'
    const params = []
    if (almacen_id) { sql += ' AND c.almacen_id=?'; params.push(almacen_id) }
    sql += ' ORDER BY c.almacen_id, c.tipo, c.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.crearCategoria = async (req, res) => {
  const { nombre, tipo, almacen_id } = req.body
  if (!nombre || !tipo || !almacen_id) return res.status(400).json({ error: 'Nombre, tipo y almacén son obligatorios' })
  try {
    const [r] = await db.query('INSERT INTO inventario_categorias (almacen_id,nombre,tipo) VALUES (?,?,?)', [almacen_id, nombre, tipo])
    res.status(201).json({ id: r.insertId, nombre, tipo, almacen_id })
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.editarCategoria = async (req, res) => {
  const { nombre, tipo } = req.body
  if (!nombre || !tipo) return res.status(400).json({ error: 'Nombre y tipo son obligatorios' })
  try {
    await db.query('UPDATE inventario_categorias SET nombre=?, tipo=? WHERE id=?', [nombre, tipo, req.params.id])
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.eliminarCategoria = async (req, res) => {
  try {
    const [[chk]] = await db.query('SELECT COUNT(*) AS n FROM inventario_items WHERE categoria_id=?', [req.params.id])
    if (chk.n > 0) return res.status(400).json({ error: 'No se puede eliminar: hay ítems de inventario usando esta categoría.' })
    await db.query('UPDATE inventario_categorias SET activo=0 WHERE id=?', [req.params.id])
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: e.message }) }
}

// ── INVENTARIO ITEMS ──────────────────────────────────────────
const CLASIFICACIONES_COCINA = new Set(['perecederos','abarroteria'])
async function validarClasificacionCocina(almacenId, clasificacion) {
  if (clasificacion == null || clasificacion === '') return null
  if (!CLASIFICACIONES_COCINA.has(clasificacion)) {
    const error = new Error('Clasificación de Cocina no válida'); error.status = 400; throw error
  }
  const [[store]] = await db.query('SELECT nombre FROM inventario_almacenes WHERE id=? AND activo=1',[almacenId])
  if (!store || !/cocina/i.test(store.nombre)) {
    const error = new Error('Esta clasificación solo corresponde al inventario de Cocina'); error.status = 400; throw error
  }
  return clasificacion
}

exports.listarItems = async (req, res) => {
  const { almacen_id, sin_movimiento_mes, clasificacion_cocina } = req.query
  if (sin_movimiento_mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(sin_movimiento_mes)) return res.status(400).json({error:'Período inválido'})
  if (clasificacion_cocina && !CLASIFICACIONES_COCINA.has(clasificacion_cocina) && clasificacion_cocina !== 'pendiente') return res.status(400).json({error:'Clasificación no válida'})
  try {
    let sql = `
      SELECT i.*, c.nombre AS categoria_nombre, c.tipo AS categoria_tipo,
             a.nombre AS almacen_nombre,
             CASE WHEN i.stock_actual <= i.stock_minimo THEN 1 ELSE 0 END AS stock_bajo
       FROM inventario_items i
       JOIN inventario_categorias c ON c.id = i.categoria_id
       JOIN inventario_almacenes a ON a.id = i.almacen_id
       WHERE i.activo = TRUE`
    const params = []
    if (almacen_id) { sql += ' AND i.almacen_id=?'; params.push(almacen_id) }
    if (clasificacion_cocina) { sql += clasificacion_cocina==='pendiente' ? ' AND i.clasificacion_cocina IS NULL' : ' AND i.clasificacion_cocina=?'; if (clasificacion_cocina!=='pendiente') params.push(clasificacion_cocina) }
    if (sin_movimiento_mes) {
      const [yy,mm] = sin_movimiento_mes.split('-').map(Number)
      const fin = `${mm===12?yy+1:yy}-${String(mm===12?1:mm+1).padStart(2,'0')}-01`
      sql += ` AND NOT EXISTS (SELECT 1 FROM inventario_movimientos m WHERE m.item_id=i.id
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=? AND COALESCE(m.fecha_tramite,DATE(m.fecha))<?)`
      params.push(`${sin_movimiento_mes}-01`,fin)
    }
    sql += ' ORDER BY a.id, c.tipo, c.nombre, i.nombre'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.crearItem = async (req, res) => {
  const { almacen_id, categoria_id, nombre, descripcion, unidad, stock_actual, stock_minimo, clasificacion_cocina } = req.body
  if (!almacen_id || !categoria_id || !String(nombre||'').trim()) return res.status(400).json({ error: 'Almacén, categoría y nombre son obligatorios' })
  if (![stock_actual,stock_minimo].every(v=>v==null || (v!==''&&Number.isFinite(Number(v))&&Number(v)>=0))) return res.status(400).json({error:'Existencias y mínimo deben ser números iguales o mayores a cero'})
  try {
    const [[cat]]=await db.query('SELECT id FROM inventario_categorias WHERE id=? AND almacen_id=? AND activo=1',[categoria_id,almacen_id])
    if(!cat)return res.status(400).json({error:'La categoría no pertenece al almacén seleccionado'})
    const clase = await validarClasificacionCocina(almacen_id, clasificacion_cocina)
    const [r] = await db.query(
      'INSERT INTO inventario_items (almacen_id,categoria_id,nombre,descripcion,unidad,stock_actual,stock_minimo,clasificacion_cocina) VALUES (?,?,?,?,?,?,?,?)',
      [almacen_id, categoria_id, nombre.trim(), descripcion||null, unidad||'unidad', stock_actual??0, stock_minimo??5, clase]
    )
    res.status(201).json({ id: r.insertId, nombre })
  } catch (e) { res.status(e.status||500).json({ error: e.message }) }
}

exports.editarItem = async (req, res) => {
  const { nombre, descripcion, unidad, stock_minimo, categoria_id, almacen_id, clasificacion_cocina } = req.body
  if (!String(nombre||'').trim() || !almacen_id || !categoria_id || (stock_minimo!=null && (stock_minimo==='' || !Number.isFinite(Number(stock_minimo)) || Number(stock_minimo)<0)))
    return res.status(400).json({error:'Nombre, categoría, almacén y mínimo válido son obligatorios'})
  try {
    const [[cat]]=await db.query('SELECT id FROM inventario_categorias WHERE id=? AND almacen_id=? AND activo=1',[categoria_id,almacen_id])
    if(!cat)return res.status(400).json({error:'La categoría no pertenece al almacén seleccionado'})
    const [[old]] = await db.query('SELECT i.almacen_id FROM inventario_items i WHERE i.id=? AND i.activo=1',[req.params.id])
    if (!old) return res.status(404).json({error:'Artículo no encontrado'})
    const clase = await validarClasificacionCocina(almacen_id, clasificacion_cocina)
    await db.query(
      'UPDATE inventario_items SET nombre=?,descripcion=?,unidad=?,stock_minimo=?,categoria_id=?,almacen_id=?,clasificacion_cocina=? WHERE id=?',
      [nombre.trim(), descripcion||null, unidad||'unidad', stock_minimo??5, categoria_id, almacen_id, clase, req.params.id]
    )
    res.json({ ok: true })
  } catch (e) { res.status(e.status||500).json({ error: e.message }) }
}

// Clasificación masiva supervisada de artículos existentes: no toca existencias ni costos.
exports.clasificarCocina = async (req,res) => {
  const { ids, clasificacion } = req.body||{}
  if (!Array.isArray(ids) || !ids.length || ids.length>250 || !ids.every(x=>Number.isSafeInteger(x) && x>0) || new Set(ids).size!==ids.length)
    return res.status(400).json({error:'Seleccioná entre 1 y 250 artículos válidos, sin duplicados'})
  if (!CLASIFICACIONES_COCINA.has(clasificacion)) return res.status(400).json({error:'Elegí Perecederos o Abarrotería'})
  try {
    const placeholders=ids.map(()=>'?').join(',')
    const [validos]=await db.query(`SELECT i.id FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.id IN (${placeholders}) AND i.activo=1 AND a.activo=1 AND LOWER(a.nombre) LIKE '%cocina%'`, ids)
    if (validos.length!==ids.length) return res.status(400).json({error:'La selección contiene artículos inexistentes o que no son de Cocina'})
    const [resultado]=await db.query(`UPDATE inventario_items SET clasificacion_cocina=? WHERE id IN (${placeholders})`,[clasificacion,...ids])
    await registrarAuditoria({usuario_id:req.user?.id,usuario_nombre:req.user?.nombre||'Usuario',
      accion:'CLASIFICAR_COCINA',modulo:'Inventario',
      detalle:`Asignación de ${ids.length} artículo(s) a ${clasificacion}: IDs ${ids.join(',')}`,ip:req.ip||null})
    res.json({ok:true,actualizados:resultado.affectedRows})
  } catch(e){res.status(500).json({error:'No fue posible clasificar los artículos'})}
}

exports.eliminarItem = async (req, res) => {
  try {
    await db.query('UPDATE inventario_items SET activo=FALSE WHERE id=?', [req.params.id])
    res.json({ ok: true })
  } catch (e) { res.status(500).json({ error: e.message }) }
}

// ── MOVIMIENTOS ───────────────────────────────────────────────
exports.listarMovimientos = async (req, res) => {
  const { item_id } = req.params
  try {
    const [rows] = await db.query(
      `SELECT m.*, u.nombre AS usuario_nombre
       FROM inventario_movimientos m
       JOIN usuarios u ON u.id = m.usuario_id
       WHERE m.item_id = ?
       ORDER BY m.fecha DESC LIMIT 50`,
      [item_id]
    )
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.listarTodosMovimientos = async (req, res) => {
  try {
    const {buildMovementQuery}=require('../utils/movementQuery')
    const q=buildMovementQuery(req.query)
    if(q.paginated){
      const [counts]=await db.query(`SELECT COUNT(*) total, COALESCE(SUM(m.tipo='entrada'),0) entradas, COALESCE(SUM(m.tipo='salida'),0) salidas ${q.from}`,q.params)
      const [rows]=await db.query(q.select+q.from+q.order+' LIMIT ? OFFSET ?',[...q.params,q.size,q.offset])
      return res.json({registros:rows,total:Number(counts[0].total),entradas:Number(counts[0].entradas),salidas:Number(counts[0].salidas),pagina:q.page,tamano:q.size})
    }
    const [rows]=await db.query(q.select+q.from+q.order+' LIMIT 200',q.params)
    res.json(rows)
  } catch(e){res.status(e.status||500).json({error:e.status?e.message:'No se pudieron consultar los movimientos.'})}
}

exports.registrarMovimiento = async (req, res) => {
  const { item_id, tipo, cantidad, motivo, fecha_tramite, fecha_factura, num_requisicion, proveedor, num_factura, referencia_recepcion, departamento_destino } = req.body
  const qty=Number(cantidad)
  if (!Number.isSafeInteger(Number(item_id)) || Number(item_id)<=0 || !['entrada','salida'].includes(tipo) || !Number.isFinite(qty) || qty<=0 || qty>999999 || Math.abs(Math.round(qty*100)-qty*100)>1e-6)
    return res.status(400).json({error:'Datos de movimiento inválidos'})
  if (!fechaValida(fecha_tramite)) return res.status(400).json({error:'Fecha del trámite inválida'})
  if (tipo==='salida' && (!String(num_requisicion||'').trim() || !/^[\p{L}\p{N}][\p{L}\p{N} ._\/-]{0,49}$/u.test(String(num_requisicion||'').trim())))return res.status(400).json({error:'Número de requisición obligatorio y válido'})
  if (tipo==='entrada') { const errorEntrada=validarEntrada({proveedor,num_factura,referencia_recepcion,fecha_factura}); if(errorEntrada) return res.status(400).json({error:errorEntrada}) }
  let cx
  try {
    cx=await db.getConnection()
    await cx.beginTransaction()
    const [[item]]=await cx.query('SELECT id,almacen_id,stock_actual FROM inventario_items WHERE id=? AND activo=1 FOR UPDATE',[item_id])
    if(!item)throw Error('Artículo no encontrado')
    if(item.almacen_id===2&&tipo==='entrada')throw Error('En Cocina las entradas deben registrarse desde una solicitud autorizada')
    if(item.almacen_id===1 && tipo==='salida' && String(departamento_destino||'').trim().length<2)
      throw Error('Indicá el departamento que recibe los artículos de Limpieza')
    if(String(departamento_destino||'').length>140)throw Error('Nombre de departamento demasiado largo')
    if(tipo==='salida'&&Number(item.stock_actual)<qty)throw Error('Stock insuficiente')
    const [r]=await cx.query('INSERT INTO inventario_movimientos(item_id,usuario_id,tipo,cantidad,motivo,fecha_tramite,num_requisicion,proveedor,num_factura,referencia_recepcion,fecha_factura,departamento_destino) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      [item_id,req.user.id,tipo,qty,motivo||null,fecha_tramite,tipo==='salida'?num_requisicion.trim():null,tipo==='entrada'?proveedor.trim():null,tipo==='entrada'?String(num_factura||'').trim()||null:null,tipo==='entrada'?String(referencia_recepcion||'').trim()||null:null,tipo==='entrada'&&num_factura?fecha_factura:null, tipo==='salida' ? String(departamento_destino||'').trim()||null : null])
    if(item.almacen_id===2&&tipo==='salida')await require('../services/cocinaFIFO').descontarCapas(cx,item.id,qty,r.insertId)
    const nuevo=Number(item.stock_actual)+(tipo==='entrada'?qty:-qty)
    await cx.query('UPDATE inventario_items SET stock_actual=? WHERE id=?',[nuevo,item_id])
    await cx.query('INSERT INTO auditoria (usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',
      [req.user.id,req.user.nombre,'REGISTRAR_MOVIMIENTO','Inventario',`${tipo} ${qty}; movimiento ${r.insertId}; inventario ${nuevo}`,req.ip||null])
    await cx.commit();res.json({ok:true,stock_actual:nuevo})
  }catch(e){if(cx)await cx.rollback();res.status(e.status||(e.code?500:400)).json({error:e.message})}
  finally{cx?.release()}
}

// Pendientes de conciliación: las existencias ya fueron actualizadas al recibir.
exports.recepcionesPendientes = async(req,res) => {
  try {
    const [rows]=await db.query(`SELECT m.id,m.item_id,m.fecha_tramite,m.cantidad,m.proveedor,
      m.referencia_recepcion,i.nombre AS articulo,i.unidad,a.nombre AS almacen,a.id AS almacen_id
      FROM inventario_movimientos m
      JOIN inventario_items i ON i.id=m.item_id JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE m.tipo='entrada' AND m.num_factura IS NULL AND m.cocina_recepcion_id IS NULL
      ORDER BY m.fecha_tramite DESC,m.id DESC LIMIT 500`)
    res.json(rows)
  } catch(e) { res.status(500).json({error:'No se pudieron consultar las recepciones pendientes'}) }
}
// Una factura puede corresponder a varias recepciones del MISMO proveedor.
// Conciliar no crea movimientos ni modifica stock. Solo afecta recepciones pendientes.
exports.vincularFactura = async(req,res) => {
  const {movimiento_ids,proveedor,num_factura,fecha_factura}=req.body||{}
  const ids=movimiento_ids
  if (!Array.isArray(ids)||ids.length<1||ids.length>100||!ids.every(id=>Number.isSafeInteger(id)&&id>0)||new Set(ids).size!==ids.length)
    return res.status(400).json({error:'Seleccione entre 1 y 100 recepciones válidas, sin duplicados'})
  if (!proveedorValido(proveedor)||!facturaValida(num_factura)||!fechaValida(fecha_factura))
    return res.status(400).json({error:'Proveedor, factura o fecha de factura inválidos'})
  let cx
  try {
    cx=await db.getConnection();await cx.beginTransaction()
    const qs=ids.map(()=>'?').join(',')
    const [rows]=await cx.query(`SELECT m.id,m.proveedor,m.tipo,m.num_factura,m.cocina_recepcion_id
      FROM inventario_movimientos m WHERE m.id IN (${qs}) FOR UPDATE`,ids)
    const canon=s=>String(s||'').normalize('NFC').trim().toLocaleLowerCase('es')
    if(rows.length!==ids.length||rows.some(r=>r.tipo!=='entrada'||r.num_factura!=null||r.cocina_recepcion_id!=null||canon(r.proveedor)!==canon(proveedor))) {
      await cx.rollback();return res.status(409).json({error:'Las recepciones deben pertenecer al mismo proveedor y estar pendientes de factura'})
    }
    await cx.query(`UPDATE inventario_movimientos SET num_factura=?,fecha_factura=? WHERE id IN (${qs})`,[num_factura.trim(),fecha_factura,...ids])
    await cx.query('INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',
      [req.user.id,req.user.nombre,'VINCULAR_FACTURA','Inventario',`Factura ${num_factura.trim()}; recepciones ${ids.join(',')}`,req.ip||null])
    await cx.commit();res.json({ok:true,recepciones:ids.length})
  }catch(e){if(cx)await cx.rollback();res.status(500).json({error:'No se pudo vincular la factura'})}
  finally{cx?.release()}
}

exports.itemsStockBajo = async (req, res) => {
  const { almacen_id, sin_movimiento_mes } = req.query
  if (sin_movimiento_mes && !/^\d{4}-(0[1-9]|1[0-2])$/.test(sin_movimiento_mes)) return res.status(400).json({error:'Período inválido'})
  try {
    let sql = `
      SELECT i.*, c.nombre AS categoria_nombre, c.tipo AS categoria_tipo, a.nombre AS almacen_nombre
       FROM inventario_items i
       JOIN inventario_categorias c ON c.id = i.categoria_id
       JOIN inventario_almacenes a ON a.id = i.almacen_id
       WHERE i.activo=TRUE AND i.stock_actual <= i.stock_minimo`
    const params = []
    if (almacen_id) { sql += ' AND i.almacen_id=?'; params.push(almacen_id) }
    sql += ' ORDER BY i.stock_actual ASC'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

// ── ARCHIVOS ──────────────────────────────────────────────────
const UPLOADS_DIR = path.resolve(__dirname, '..', '..', 'uploads')

const SERVICIOS_ARCHIVOS = new Set(['general','cocina','limpieza','lavanderia','sastreria'])
const CATEGORIAS_ARCHIVOS = new Set(['administrativo','fotografia','informes','otro'])
const tieneSedeGlobal = user => ['admin','jefe_hosteria'].includes(user.rol)
const sedePermitida = (user, sede) => tieneSedeGlobal(user) || (sede != null && Number(user.sede_id) === Number(sede))

exports.listarArchivos = async (req, res) => {
  const { tipo, personal_id, servicio, categoria_documental } = req.query
  try {
    let sql = `SELECT a.*, u.nombre AS usuario_nombre, p.nombre AS personal_nombre
      FROM archivos a LEFT JOIN usuarios u ON u.id=a.usuario_id
      LEFT JOIN personal p ON p.id=a.personal_id WHERE a.eliminado_en IS NULL`
    const params = []
    if (!tieneSedeGlobal(req.user)) { sql += ' AND a.sede_id=?'; params.push(req.user.sede_id) }
    else if (req.query.sede_id) { sql += ' AND a.sede_id=?'; params.push(req.query.sede_id) }
    if (tipo) { sql += ' AND a.tipo=?'; params.push(tipo) }
    if (personal_id) { sql += ' AND a.personal_id=?'; params.push(personal_id) }
    if (servicio) { sql += " AND COALESCE(a.servicio,'general')=?"; params.push(servicio) }
    if (categoria_documental) { sql += ' AND a.categoria_documental=?'; params.push(categoria_documental) }
    sql += ' ORDER BY a.fecha DESC, a.id DESC LIMIT 500'
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { console.error('listarArchivos', e.message); res.status(500).json({ error: 'No fue posible consultar los archivos.' }) }
}

// Los archivos se sirven únicamente tras autenticación y verificación de sede.
exports.descargarArchivo = async (req, res) => {
  try {
    if (!/^\d+$/.test(String(req.params.id))) return res.status(400).json({ error: 'ID inválido' })
    const [[a]] = await db.query('SELECT nombre,nombre_orig,mimetype,sede_id FROM archivos WHERE id=? AND eliminado_en IS NULL', [req.params.id])
    if (!a || !sedePermitida(req.user,a.sede_id)) return res.status(404).json({ error: 'Archivo no encontrado' })
    if (!/^[A-Za-z0-9._-]+$/.test(a.nombre) || path.basename(a.nombre) !== a.nombre) {
      return res.status(400).json({ error: 'Nombre de archivo inválido' })
    }
    const filePath = path.join(UPLOADS_DIR, a.nombre)
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Archivo no disponible' })
    res.set('Cache-Control', 'no-store')
    res.set('X-Content-Type-Options', 'nosniff')
    res.type(a.mimetype || 'application/octet-stream')
    const descargar = req.query.descargar === '1'
    res.set('Content-Disposition', `${descargar ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(a.nombre_orig || 'documento')}`)
    return res.sendFile(filePath)
  } catch (e) {
    console.error('Error leyendo archivo:', e.message)
    return res.status(500).json({ error: 'No se pudo recuperar el archivo' })
  }
}

exports.subirArchivo = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Seleccioná un archivo para continuar.' })
  const borrarArchivoTemporal = () => { try { if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path) } catch {} }
  const { descripcion, personal_id, asignacion_id } = req.body
  const servicio = String(req.body.servicio||'general').trim().toLowerCase()
  const categoria = String(req.body.categoria_documental||'otro').trim().toLowerCase()
  if (!SERVICIOS_ARCHIVOS.has(servicio) || !CATEGORIAS_ARCHIVOS.has(categoria)) {
    borrarArchivoTemporal();return res.status(400).json({error:'Servicio o categoría documental no válida.'})
  }
  if (String(descripcion||'').length>300) { borrarArchivoTemporal(); return res.status(400).json({error:'La descripción supera los 300 caracteres.'}) }
  let sede = tieneSedeGlobal(req.user) ? (req.body.sede_id || req.user.sede_id) : req.user.sede_id
  try {
    if (!sede && tieneSedeGlobal(req.user)) {
      const [[primera]] = await db.query('SELECT id FROM sedes ORDER BY id LIMIT 1')
      sede = primera?.id
    }
    if (!sede) { borrarArchivoTemporal(); return res.status(400).json({error:'No hay sede configurada para guardar el archivo.'}) }
    // Comprobación de la firma para evitar archivos ejecutables con extensión simulada.
    const fd=fs.openSync(req.file.path,'r'); const bytes=Buffer.alloc(12); const n=fs.readSync(fd,bytes,0,12,0); fs.closeSync(fd)
    const b=bytes.subarray(0,n), mim=req.file.mimetype
    const firmas={
      'image/jpeg':b[0]===0xff&&b[1]===0xd8&&b[2]===0xff,
      'image/png':b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])),
      'image/gif':b.toString('ascii',0,4)==='GIF8',
      'image/webp':b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP',
      'application/pdf':b.toString('ascii',0,5)==='%PDF-',
      'application/msword':b.subarray(0,8).equals(Buffer.from([208,207,17,224,161,177,26,225])),
      'application/vnd.ms-excel':b.subarray(0,8).equals(Buffer.from([208,207,17,224,161,177,26,225])),
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document':b.toString('ascii',0,2)==='PK',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':b.toString('ascii',0,2)==='PK'
    }
    if(!firmas[mim]) { borrarArchivoTemporal();return res.status(400).json({error:'El contenido del archivo no coincide con un formato permitido.'}) }
    if (personal_id) {
      const [[p]] = await db.query('SELECT sede_id FROM personal WHERE id=?',[personal_id])
      if (!p||!sedePermitida(req.user,p.sede_id)||Number(p.sede_id)!==Number(sede)) {
        borrarArchivoTemporal();return res.status(400).json({error:'El trabajador seleccionado no corresponde a la sede.'})
      }
    }
    const tipo=mim.startsWith('image/')?'foto':'documento'
    const [r] = await db.query(`INSERT INTO archivos
      (usuario_id,sede_id,personal_id,asignacion_id,tipo,nombre,nombre_orig,mimetype,tamano,descripcion,servicio,categoria_documental)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      [req.user.id,sede,personal_id||null,asignacion_id||null,tipo,req.file.filename,req.file.originalname,mim,req.file.size,descripcion||null,servicio,categoria]
    )
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'CREAR_ARCHIVO',modulo:'archivos',detalle:`Archivo ${r.insertId} (${servicio})`,ip:req.ip})
    res.status(201).json({id:r.insertId,tipo,nombre_orig:req.file.originalname,servicio})
  } catch (e) {
    borrarArchivoTemporal()
    console.error('ERROR subirArchivo:', e.message)
    res.status(500).json({error:'No fue posible guardar el archivo. Revisá el almacenamiento y volvé a intentar.'})
  }
}

// Conservación documental: ocultamos el archivo, pero no borramos el registro físico ni vínculos.
exports.eliminarArchivo = async (req, res) => {
  try {
    const [[arch]] = await db.query('SELECT sede_id FROM archivos WHERE id=? AND eliminado_en IS NULL', [req.params.id])
    if (!arch || !sedePermitida(req.user,arch.sede_id)) return res.status(404).json({ error: 'Archivo no encontrado' })
    await db.query('UPDATE archivos SET eliminado_en=NOW(), eliminado_por=? WHERE id=? AND eliminado_en IS NULL', [req.user.id,req.params.id])
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'ARCHIVAR_DOCUMENTO',modulo:'archivos',detalle:`Documento ${req.params.id} ocultado de la biblioteca sin eliminar el respaldo`,ip:req.ip})
    res.json({ok:true})
  } catch(e) {console.error('ERROR eliminarArchivo:',e.message);res.status(500).json({error:'No fue posible archivar el documento.'})}
}

// ── REPORTE INVENTARIO EXCEL ──────────────────────────────────
// ── REPORTE EXCEL PROFESIONAL ─────────────────────────────────
exports.reporteExcel = async (req, res) => {
  const { periodo } = req.query
  try {
    const ExcelJS = require('exceljs')
    const wb = new ExcelJS.Workbook()
    wb.creator  = 'Sistema de Limpieza Hospitalaria'
    wb.created  = new Date()
    wb.modified = new Date()

    const AZUL      = 'FF1E3A5F'
    const AZUL_MED  = 'FF2563EB'
    const AZUL_SUAV = 'FFdbeafe'
    const VERDE     = 'FF059669'
    const ROJO      = 'FFDC2626'
    const GRIS_CLAR = 'FFF1F5F9'
    const BLANCO    = 'FFFFFFFF'
    const NEGRO     = 'FF0F172A'
    const GRIS_TXT  = 'FF64748B'

    const hdrFont   = { bold: true, color: { argb: BLANCO }, size: 10, name: 'Calibri' }
    const titleFont = { bold: true, color: { argb: AZUL },   size: 14, name: 'Calibri' }
    const subFont   = { bold: false, color: { argb: GRIS_TXT }, size: 9, name: 'Calibri' }
    const boldFont  = { bold: true,  color: { argb: NEGRO },  size: 9,  name: 'Calibri' }
    const normFont  = { bold: false, color: { argb: NEGRO },  size: 9,  name: 'Calibri' }

    const borderThin = {
      top:    { style: 'thin', color: { argb: 'FFcbd5e1' } },
      left:   { style: 'thin', color: { argb: 'FFcbd5e1' } },
      bottom: { style: 'thin', color: { argb: 'FFcbd5e1' } },
      right:  { style: 'thin', color: { argb: 'FFcbd5e1' } },
    }

    const fechaHoy = new Date().toLocaleDateString('es-HN', { timeZone:'America/Tegucigalpa', day:'2-digit', month:'long', year:'numeric' })
    const periodoTxt = periodo === 'mensual' ? 'Último mes' : periodo === 'trimestral' ? 'Último trimestre' : 'Stock actual'

    // Cargar almacenes
    const [almacenes] = await db.query('SELECT * FROM inventario_almacenes WHERE activo=1 ORDER BY id')

    // Fecha de corte para movimientos
    let fechaDesde = new Date('2000-01-01')
    if (periodo === 'mensual')     { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 1) }
    if (periodo === 'trimestral')  { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 3) }

    // ── Hoja por almacén ──────────────────────────────────────
    for (const alm of almacenes) {
      const ws = wb.addWorksheet(alm.nombre, {
        pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
        headerFooter: {
          oddHeader: `&C&"Calibri,Bold"&14Sistema de Limpieza Hospitalaria — ${alm.nombre}`,
          oddFooter: `&LGenerado: ${fechaHoy}&R&P de &N`
        }
      })

      // Título principal
      ws.mergeCells('A1:H1')
      ws.getCell('A1').value = 'SISTEMA DE LIMPIEZA HOSPITALARIA'
      ws.getCell('A1').font  = { ...titleFont, size: 16 }
      ws.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
      ws.getRow(1).height = 28

      ws.mergeCells('A2:H2')
      ws.getCell('A2').value = `Inventario — ${alm.nombre} · ${periodoTxt} · ${fechaHoy}`
      ws.getCell('A2').font  = subFont
      ws.getCell('A2').alignment = { horizontal: 'center', vertical: 'middle' }
      ws.getRow(2).height = 18

      // Línea separadora
      ws.mergeCells('A3:H3')
      ws.getCell('A3').fill = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL_MED } }
      ws.getRow(3).height = 3

      ws.addRow([]) // espacio

      // ── SECCIÓN STOCK ─────────────────────────────────────
      ws.mergeCells(`A5:H5`)
      ws.getCell('A5').value = `📦 STOCK ACTUAL — ${alm.nombre.toUpperCase()}`
      ws.getCell('A5').font  = { bold: true, color: { argb: AZUL }, size: 11, name: 'Calibri' }
      ws.getCell('A5').fill  = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL_SUAV } }
      ws.getCell('A5').alignment = { horizontal: 'left', vertical: 'middle', indent: 1 }
      ws.getRow(5).height = 22

      // Cabecera stock
      const hdrStock = ws.addRow(['Categoría', 'Tipo', 'Ítem', 'Unidad', 'Stock Actual', 'Stock Mínimo', 'Estado', 'Observación'])
      hdrStock.eachCell(cell => {
        cell.font      = hdrFont
        cell.fill      = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL } }
        cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: false }
        cell.border    = borderThin
      })
      hdrStock.height = 20

      const [items] = await db.query(
        `SELECT i.*, c.nombre AS cat, c.tipo AS ctipo
         FROM inventario_items i
         JOIN inventario_categorias c ON c.id=i.categoria_id
         WHERE i.activo=1 AND i.almacen_id=?
         ORDER BY c.tipo, c.nombre, i.nombre`,
        [alm.id]
      )

      let stockBajo = 0, stockOk = 0
      items.forEach((item, idx) => {
        const bajo = parseFloat(item.stock_actual) <= parseFloat(item.stock_minimo)
        if (bajo) stockBajo++; else stockOk++
        const row = ws.addRow([
          item.cat,
          item.ctipo === 'producto' ? 'Producto' : 'Equipo',
          item.nombre,
          item.unidad,
          parseFloat(item.stock_actual),
          parseFloat(item.stock_minimo),
          bajo ? '⚠ STOCK BAJO' : '✓ OK',
          bajo ? 'Requiere reposición' : ''
        ])
        const bg = idx % 2 === 0 ? GRIS_CLAR : BLANCO
        row.eachCell((cell, col) => {
          cell.fill   = { type:'pattern', pattern:'solid', fgColor:{ argb: bg } }
          cell.font   = bajo && col >= 5 ? { ...boldFont, color:{ argb: ROJO } } : normFont
          cell.border = borderThin
          cell.alignment = { vertical: 'middle', horizontal: col >= 5 ? 'center' : 'left', indent: col < 5 ? 1 : 0 }
        })
        if (bajo) {
          row.getCell(7).font = { bold: true, color: { argb: ROJO }, size: 9, name: 'Calibri' }
          row.getCell(7).fill = { type:'pattern', pattern:'solid', fgColor:{ argb: 'FFFEE2E2' } }
        } else {
          row.getCell(7).font = { bold: true, color: { argb: VERDE }, size: 9, name: 'Calibri' }
          row.getCell(7).fill = { type:'pattern', pattern:'solid', fgColor:{ argb: 'FFd1fae5' } }
        }
        row.height = 18
      })

      // Fila resumen stock
      const resRow = ws.addRow(['', '', '', `Total: ${items.length} ítems`, '', '', `✓ ${stockOk} OK`, `⚠ ${stockBajo} bajo mínimo`])
      resRow.eachCell((cell, col) => {
        cell.font   = { bold: true, size: 9, color: { argb: AZUL }, name: 'Calibri' }
        cell.fill   = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL_SUAV } }
        cell.border = borderThin
        cell.alignment = { vertical: 'middle', horizontal: col >= 5 ? 'center' : 'right' }
      })
      resRow.height = 20

      // ── SECCIÓN MOVIMIENTOS ───────────────────────────────
      ws.addRow([])
      ws.addRow([])

      const movRow = ws.addRow([`📋 MOVIMIENTOS — ${periodoTxt.toUpperCase()}`])
      ws.mergeCells(`A${movRow.number}:H${movRow.number}`)
      movRow.getCell(1).font  = { bold: true, color: { argb: AZUL }, size: 11, name: 'Calibri' }
      movRow.getCell(1).fill  = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL_SUAV } }
      movRow.getCell(1).alignment = { horizontal: 'left', vertical: 'middle', indent: 1 }
      movRow.height = 22

      const hdrMov = ws.addRow(['Fecha trámite', 'Ítem', 'Tipo', 'Cantidad', 'Requisición / Factura', 'Proveedor', 'Motivo', 'Registrado por'])
      hdrMov.eachCell(cell => {
        cell.font      = hdrFont
        cell.fill      = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL } }
        cell.alignment = { horizontal: 'center', vertical: 'middle' }
        cell.border    = borderThin
      })
      hdrMov.height = 20

      const [movs] = await db.query(
        `SELECT m.*, i.nombre AS item, i.unidad, u.nombre AS usuario
         FROM inventario_movimientos m
         JOIN inventario_items i ON i.id=m.item_id
         JOIN inventario_almacenes a ON a.id=i.almacen_id
         JOIN usuarios u ON u.id=m.usuario_id
         WHERE m.fecha >= ? AND i.almacen_id=?
         ORDER BY m.fecha DESC`,
        [fechaDesde, alm.id]
      )

      if (!movs.length) {
        const noMov = ws.addRow(['Sin movimientos en el período seleccionado'])
        ws.mergeCells(`A${noMov.number}:H${noMov.number}`)
        noMov.getCell(1).font      = { italic: true, color: { argb: GRIS_TXT }, size: 9 }
        noMov.getCell(1).alignment = { horizontal: 'center' }
      }

      movs.forEach((m, idx) => {
        const entrada = m.tipo === 'entrada'
        const refCol  = [m.num_requisicion, m.num_factura|| (m.tipo==='entrada'?'Factura pendiente':null), m.referencia_recepcion].filter(Boolean).join(' / ') || '—'
        const row = ws.addRow([
          m.fecha_tramite ? new Date(m.fecha_tramite).toLocaleDateString('es-HN') : '—',
          m.item,
          entrada ? '↑ Entrada' : '↓ Salida',
          `${m.cantidad} ${m.unidad}`,
          refCol,
          m.proveedor || '—',
          m.motivo || '—',
          m.usuario
        ])
        const bg = idx % 2 === 0 ? GRIS_CLAR : BLANCO
        row.eachCell((cell, col) => {
          cell.fill   = { type:'pattern', pattern:'solid', fgColor:{ argb: bg } }
          cell.font   = normFont
          cell.border = borderThin
          cell.alignment = { vertical: 'middle', horizontal: col === 3 || col === 4 ? 'center' : 'left', indent: 1 }
        })
        row.getCell(3).font = { bold: true, color: { argb: entrada ? VERDE : ROJO }, size: 9, name: 'Calibri' }
        row.getCell(3).fill = { type:'pattern', pattern:'solid', fgColor:{ argb: entrada ? 'FFd1fae5' : 'FFFEE2E2' } }
        row.height = 18
      })

      // Anchos de columna
      ws.columns = [
        { width: 18 }, // Categoría / Fecha
        { width: 30 }, // Ítem
        { width: 14 }, // Tipo
        { width: 14 }, // Unidad / Cantidad
        { width: 22 }, // Stock / Ref
        { width: 22 }, // Mínimo / Proveedor
        { width: 18 }, // Estado / Motivo
        { width: 20 }, // Observación / Usuario
      ]

      // Congelar primera fila de datos
      ws.views = [{ state: 'frozen', ySplit: 6 }]
    }

    // ── Hoja resumen general ──────────────────────────────────
    const wsRes = wb.addWorksheet('Resumen General', {
      pageSetup: { paperSize: 9, orientation: 'portrait' }
    })
    wsRes.mergeCells('A1:E1')
    wsRes.getCell('A1').value = 'RESUMEN GENERAL DE INVENTARIO'
    wsRes.getCell('A1').font  = titleFont
    wsRes.getCell('A1').alignment = { horizontal: 'center', vertical: 'middle' }
    wsRes.getRow(1).height = 28

    wsRes.mergeCells('A2:E2')
    wsRes.getCell('A2').value = `${periodoTxt} · Generado el ${fechaHoy}`
    wsRes.getCell('A2').font  = subFont
    wsRes.getCell('A2').alignment = { horizontal: 'center' }

    wsRes.addRow([])
    const hdrRes = wsRes.addRow(['Almacén', 'Total Ítems', 'Stock OK', 'Stock Bajo', '% Cumplimiento'])
    hdrRes.eachCell(cell => {
      cell.font      = hdrFont
      cell.fill      = { type:'pattern', pattern:'solid', fgColor:{ argb: AZUL } }
      cell.alignment = { horizontal: 'center', vertical: 'middle' }
      cell.border    = borderThin
    })
    hdrRes.height = 20

    for (const alm of almacenes) {
      const [its] = await db.query('SELECT stock_actual, stock_minimo FROM inventario_items WHERE activo=1 AND almacen_id=?', [alm.id])
      const total = its.length
      const bajo  = its.filter(i => parseFloat(i.stock_actual) <= parseFloat(i.stock_minimo)).length
      const ok    = total - bajo
      const pct   = total ? Math.round(ok / total * 100) : 100
      const row   = wsRes.addRow([alm.nombre, total, ok, bajo, `${pct}%`])
      row.eachCell((cell, col) => {
        cell.border = borderThin
        cell.alignment = { horizontal: col === 1 ? 'left' : 'center', vertical: 'middle', indent: col === 1 ? 1 : 0 }
        cell.font   = col === 4 && bajo > 0 ? { bold: true, color: { argb: ROJO }, size: 9 } : normFont
      })
      row.getCell(5).font = { bold: true, color: { argb: pct === 100 ? VERDE : pct >= 80 ? AZUL_MED : ROJO }, size: 9, name: 'Calibri' }
      row.height = 18
    }

    wsRes.columns = [{ width: 22 }, { width: 14 }, { width: 12 }, { width: 12 }, { width: 16 }]

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition', `attachment; filename="inventario_completo_${hoyLocal()}.xlsx"`)
    for(const sheet of wb.worksheets) excelPrint(sheet,{orientation:sheet===wsRes?'portrait':'landscape'})
    await wb.xlsx.write(res)
    res.end()
  } catch(e) {
    console.error('ERROR reporteExcel:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// ── REPORTE PDF PROFESIONAL ───────────────────────────────────
exports.reportePDF = async (req, res) => {
  const { periodo } = req.query
  try {
    const PDFDocument = require('pdfkit')
    const doc = new PDFDocument({
      margin: 45, size: 'LETTER', layout: 'landscape',
      info: { Title: 'Reporte de Inventario', Author: 'Sistema de Limpieza Hospitalaria' },
      bufferPages: true
    })

    res.setHeader('Content-Type', 'application/pdf')
    res.setHeader('Content-Disposition', `attachment; filename="inventario_${periodo||'stock'}_${hoyLocal()}.pdf"`)
    doc.pipe(res)

    const fechaHoy   = new Date().toLocaleDateString('es-HN', { timeZone:'America/Tegucigalpa', day:'2-digit', month:'long', year:'numeric' })
    const periodoTxt = periodo === 'mensual' ? 'Último mes' : periodo === 'trimestral' ? 'Último trimestre' : 'Stock actual'
    const generadoPor = req.user?.nombre || 'Sistema'

    const AZUL  = '#1E3A5F'
    const AZUL2 = '#2563EB'
    const VERDE = '#059669'
    const ROJO  = '#DC2626'
    const GRIS  = '#64748B'
    const CLAR  = '#F1F5F9'

    const W  = doc.page.width  - 90   // ancho útil
    const ML = 45                      // margen izquierdo

    // ── Header reutilizable ───────────────────────────────────
    const drawPageHeader = (almNombre) => {
      // Barra superior azul oscura
      doc.rect(0, 0, doc.page.width, 52).fill(AZUL)

      // Título
      doc.fillColor('white').fontSize(16).font('Helvetica-Bold')
        .text('SISTEMA DE LIMPIEZA HOSPITALARIA', ML, 10, { width: W * 0.65 })
      doc.fillColor('#93C5FD').fontSize(9).font('Helvetica')
        .text(`Reporte de Inventario — ${almNombre}`, ML, 30, { width: W * 0.65 })

      // Info derecha
      doc.fillColor('white').fontSize(8).font('Helvetica-Bold')
        .text(`${periodoTxt}`, ML + W * 0.65, 12, { width: W * 0.35, align: 'right' })
      doc.fillColor('#93C5FD').fontSize(7.5).font('Helvetica')
        .text(`Fecha: ${fechaHoy}`, ML, 22, { width: W, align: 'right' })
      doc.fillColor('#93C5FD').fontSize(7.5).font('Helvetica')
        .text(`Generado por: ${generadoPor}`, ML, 32, { width: W, align: 'right' })

      // Línea decorativa
      doc.rect(ML, 57, W, 2).fill(AZUL2)
      doc.y = 68
    }

    // ── Footer reutilizable ───────────────────────────────────
    const drawFooter = () => footer(doc,()=>{
      const y = doc.page.height - 30
      doc.rect(0, y - 5, doc.page.width, 35).fill(AZUL)
      doc.fillColor('#93C5FD').fontSize(7).font('Helvetica')
        .text('Sistema de Limpieza Hospitalaria — Documento confidencial', ML, y + 2, { width: W * 0.6 })
        
    })

    // ── Tabla helpers ─────────────────────────────────────────
    const drawTableHeader = (cols, labels) => {
      const rowH = 18
      doc.rect(ML, doc.y, W, rowH).fill(AZUL2)
      doc.fillColor('white').fontSize(7.5).font('Helvetica-Bold')
      const y=doc.y; cols=cols.map(c=>c*W/cols.reduce((a,b)=>a+b,0)); let x = ML
      labels.forEach((lbl, i) => {
        doc.text(lbl, x + 3, y + 5, { width: cols[i] - 4, align: i >= 3 ? 'center' : 'left', lineBreak: false })
        x += cols[i]
      })
      doc.y = y+rowH
    }

    const drawTableRow = (cols, values, idx, opts = {}) => {
      const rowH = 16
      const bg   = idx % 2 === 0 ? CLAR : 'white'
      doc.rect(ML, doc.y, W, rowH).fill(bg)
      doc.fontSize(7.5).font('Helvetica')
      const y=doc.y; cols=cols.map(c=>c*W/cols.reduce((a,b)=>a+b,0)); let x = ML
      values.forEach((val, i) => {
        const color = opts.colors?.[i] || '#0F172A'
        const bold  = opts.bolds?.[i]
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fillColor(color)
        doc.text(String(val ?? '—'), x + 3, y + 4, {
          width: cols[i] - 6, align: i >= 3 ? 'center' : 'left', lineBreak: false, ellipsis: true
        })
        x += cols[i]
      })
      // Borde bottom
      doc.rect(ML, y+rowH, W, 1).fill('#E2E8F0')
      doc.y = y+rowH
    }

    const checkNewPage = (almNombre, needed = 30) => {
      if (doc.y + needed > doc.page.height - 65) {
        drawFooter()
        doc.addPage()
        drawPageHeader(almNombre)
      }
    }

    drawPageHeader('General')

    // ── Contenido por almacén ─────────────────────────────────
    const [almacenes] = await db.query('SELECT * FROM inventario_almacenes WHERE activo=1 ORDER BY id')
    let fechaDesde = new Date('2000-01-01')
    if (periodo === 'mensual')    { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 1) }
    if (periodo === 'trimestral') { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 3) }

    for (const alm of almacenes) {
      checkNewPage(alm.nombre,110)

      // Título sección almacén
      doc.rect(ML, doc.y, W, 24).fill(AZUL)
      doc.fillColor('white').fontSize(12).font('Helvetica-Bold')
        .text(`ALMACÉN: ${alm.nombre.toUpperCase()}`, ML + 8, doc.y - 17, { width: W - 16 })
      doc.y += 10

      // Stock actual
      doc.fillColor(AZUL).fontSize(10).font('Helvetica-Bold').text('Stock Actual', ML, doc.y + 2)
      doc.rect(ML, doc.y + 14, W, 2).fill(AZUL2)
      doc.y += 20

      const colsStock = [130, 65, 160, 65, 70, 70, 90]
      drawTableHeader(colsStock, ['Categoría', 'Tipo', 'Ítem', 'Unidad', 'Stock Actual', 'Stock Mínimo', 'Estado'])

      const [items] = await db.query(
        `SELECT i.*, c.nombre AS cat, c.tipo AS ctipo
         FROM inventario_items i JOIN inventario_categorias c ON c.id=i.categoria_id
         WHERE i.activo=1 AND i.almacen_id=? ORDER BY c.tipo, c.nombre, i.nombre`,
        [alm.id]
      )

      if (!items.length) {
        doc.fillColor(GRIS).fontSize(8).font('Helvetica')
          .text('Sin ítems registrados en este almacén.', ML, doc.y + 5)
        doc.y += 18
      }

      items.forEach((item, idx) => {
        checkNewPage(alm.nombre)
        const bajo = parseFloat(item.stock_actual) <= parseFloat(item.stock_minimo)
        drawTableRow(
          colsStock,
          [item.cat, item.ctipo === 'producto' ? 'Producto' : 'Equipo', item.nombre, item.unidad,
           item.stock_actual, item.stock_minimo, bajo ? '⚠ BAJO' : '✓ OK'],
          idx,
          {
            colors: [null, null, null, null,
              bajo ? ROJO : null,
              bajo ? ROJO : null,
              bajo ? ROJO : VERDE],
            bolds: [false, false, false, false, bajo, bajo, true]
          }
        )
      })

      // Resumen stock
      const bajo = items.filter(i => parseFloat(i.stock_actual) <= parseFloat(i.stock_minimo)).length
      doc.rect(ML, doc.y + 2, W, 18).fill('#EFF6FF')
      doc.fillColor(AZUL).fontSize(8).font('Helvetica-Bold')
        .text(`Total: ${items.length} ítems  |  ✓ OK: ${items.length - bajo}  |  ⚠ Bajo mínimo: ${bajo}`,
          ML + 6, doc.y + 7, { width: W })
      doc.y += 24

      // Movimientos
      checkNewPage(alm.nombre, 60)
      doc.y += 10
      doc.fillColor(AZUL).fontSize(10).font('Helvetica-Bold').text('Movimientos del período', ML, doc.y)
      doc.rect(ML, doc.y + 14, W, 2).fill(AZUL2)
      doc.y += 20

      const colsMov = [85, 140, 60, 65, 110, 100, 90]
      drawTableHeader(colsMov, ['Fecha', 'Ítem', 'Tipo', 'Cantidad', 'Ref. / Factura', 'Proveedor', 'Usuario'])

      const [movs] = await db.query(
        `SELECT m.*, i.nombre AS item, i.unidad, u.nombre AS usuario
         FROM inventario_movimientos m
         JOIN inventario_items i ON i.id=m.item_id
         JOIN usuarios u ON u.id=m.usuario_id
         WHERE m.fecha >= ? AND i.almacen_id=? ORDER BY m.fecha DESC LIMIT 150`,
        [fechaDesde, alm.id]
      )

      if (!movs.length) {
        doc.fillColor(GRIS).fontSize(8).font('Helvetica').text('Sin movimientos en el período.', ML, doc.y + 5)
        doc.y += 18
      }

      movs.forEach((m, idx) => {
        checkNewPage(alm.nombre)
        const entrada = m.tipo === 'entrada'
        const ref = [m.num_requisicion, m.num_factura|| (m.tipo==='entrada'?'Factura pendiente':null), m.referencia_recepcion].filter(Boolean).join(' / ') || '—'
        drawTableRow(
          colsMov,
          [m.fecha_tramite ? new Date(m.fecha_tramite).toLocaleDateString('es-HN') : '—',
           m.item, entrada ? '↑ Entrada' : '↓ Salida',
           `${m.cantidad} ${m.unidad}`, ref, m.proveedor || '—', m.usuario],
          idx,
          { colors: [null, null, entrada ? VERDE : ROJO, null, null, null, null], bolds: [false, false, true] }
        )
      })

    }
    drawFooter()

    // Numerar páginas
    const pages = doc.bufferedPageRange()
    for (let i = 0; i < pages.count; i++) {
      doc.switchToPage(i)
      if (i >= 0) {
        footer(doc,()=>doc.fillColor('#93C5FD').fontSize(7).text(`Página ${i + 1} de ${pages.count}`, ML, doc.page.height - 20, { width: W, align: 'right',lineBreak:false }))
      }
    }

    doc.end()
  } catch(e) {
    console.error('ERROR reportePDF:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// ── AUDITORÍA ENDPOINTS ───────────────────────────────────────
exports.listarAuditoria = async (req, res) => {
  const { modulo, accion, desde, hasta, search, limit = 200, usuario_nombre } = req.query
  try {
    let sql = `SELECT id, usuario_id, usuario_nombre, accion, modulo, detalle, ip,
      DATE_FORMAT(fecha, '%Y-%m-%d %H:%i:%s') AS fecha
      FROM auditoria WHERE 1=1`
    const params = []
    if (modulo)          { sql += ' AND modulo=?'; params.push(modulo) }
    if (accion)          { sql += ' AND accion=?'; params.push(accion) }
    if (desde)           { sql += ' AND DATE(fecha) >= ?'; params.push(desde) }
    if (hasta)           { sql += ' AND DATE(fecha) <= ?'; params.push(hasta) }
    if (usuario_nombre)  { sql += ' AND usuario_nombre=?'; params.push(usuario_nombre) }
    if (search) {
      sql += ' AND (usuario_nombre LIKE ? OR accion LIKE ? OR detalle LIKE ? OR modulo LIKE ?)'
      const m = `%${search}%`
      params.push(m, m, m, m)
    }
    sql += ` ORDER BY fecha DESC LIMIT ${parseInt(limit)}`
    const [rows] = await db.query(sql, params)
    res.json(rows)
  } catch (e) { res.status(500).json({ error: e.message }) }
}

exports.estadisticasAuditoria = async (req, res) => {
  try {
    const [porModulo]  = await db.query('SELECT modulo, COUNT(*) AS total FROM auditoria GROUP BY modulo ORDER BY total DESC')
    const [porUsuario] = await db.query('SELECT usuario_nombre, COUNT(*) AS total FROM auditoria GROUP BY usuario_nombre ORDER BY total DESC LIMIT 10')
    const [porDia]     = await db.query('SELECT DATE(fecha) AS dia, COUNT(*) AS total FROM auditoria WHERE fecha >= DATE_SUB(NOW(), INTERVAL 30 DAY) GROUP BY dia ORDER BY dia DESC')
    const [total]      = await db.query('SELECT COUNT(*) AS total FROM auditoria')
    res.json({ total: total[0].total, porModulo, porUsuario, porDia })
  } catch (e) { res.status(500).json({ error: e.message }) }
}

// ── BACKUP ────────────────────────────────────────────────────
exports.generarBackup = async (req, res) => {
  try {
    // Lista de tablas siempre actualizada (antes era una lista fija que
    // quedó desactualizada y dejaba fuera la mitad del esquema real).
    const [filas] = await db.query(
      `SELECT TABLE_NAME FROM information_schema.TABLES
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'
       ORDER BY TABLE_NAME`
    )
    const tablas = filas.map(f => f.TABLE_NAME)

    const backup = {
      meta: {
        version: '2.25',
        sistema: 'Sistema de Limpieza Hospitalaria',
        generado: new Date().toISOString(),
        generado_por: req.user.nombre,
        tablas: tablas.length
      },
      datos: {}
    }

    for (const tabla of tablas) {
      try {
        const [rows] = await db.query(`SELECT * FROM \`${tabla}\``)
        backup.datos[tabla] = rows
      } catch (e) {
        backup.datos[tabla] = { error: e.message }
      }
    }

    // Registrar en auditoría
    await registrarAuditoria({
      usuario_id: req.user.id,
      usuario_nombre: req.user.nombre,
      accion: 'BACKUP_GENERADO',
      modulo: 'Sistema',
      detalle: `Backup completo generado con ${tablas.length} tablas`,
      ip: req.ip
    })

    const fecha = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Content-Disposition', `attachment; filename="backup_hospital_${fecha}.json"`)
    res.json(backup)
  } catch (e) {
    console.error('ERROR backup:', e.message)
    res.status(500).json({ error: e.message })
  }
}

// POST /backup/restaurar — restaura un backup JSON de forma transaccional.
// Se valida el esquema real y se normalizan tipos (especialmente DATE/DATETIME),
// porque al serializar el backup los Date de mysql2 se convierten a ISO 8601.
exports.restaurarBackup = async (req, res) => {
  const backup = req.body
  if (!backup || typeof backup !== 'object' || !backup.datos || typeof backup.datos !== 'object') {
    return res.status(400).json({ error: 'El archivo no tiene el formato de backup esperado (falta "datos")' })
  }

  const conn = await db.getConnection()
  let foreignKeysDesactivadas = false

  // Convierte valores JSON a formatos que MySQL acepta de forma fiable.
  const normalizarValor = (valor, tipo) => {
    if (valor === null || valor === undefined) return null
    const t = String(tipo || '').toLowerCase()

    if (['datetime', 'timestamp'].includes(t) && typeof valor === 'string') {
      // ISO: 2026-09-03T05:37:22.000Z -> 2026-09-03 05:37:22
      const m = valor.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2}:\d{2})/)
      if (m) return `${m[1]} ${m[2]}`
    }
    if (t === 'date' && typeof valor === 'string') {
      const m = valor.match(/^(\d{4}-\d{2}-\d{2})/)
      if (m) return m[1]
    }
    if (t === 'time' && typeof valor === 'string') {
      const m = valor.match(/(\d{2}:\d{2}:\d{2})/)
      if (m) return m[1]
    }
    // JSON.stringify(Buffer) produce { type: 'Buffer', data: [...] }
    if (valor && typeof valor === 'object' && valor.type === 'Buffer' && Array.isArray(valor.data)) {
      return Buffer.from(valor.data)
    }
    return valor
  }

  try {
    // Obtener tablas y columnas del esquema actual. Esto permite restaurar
    // backups de versiones cercanas sin fallar por columnas eliminadas.
    const [columnasSchema] = await conn.query(
      `SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
       FROM information_schema.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE()
       ORDER BY TABLE_NAME, ORDINAL_POSITION`
    )

    const esquema = new Map()
    for (const c of columnasSchema) {
      if (!esquema.has(c.TABLE_NAME)) esquema.set(c.TABLE_NAME, new Map())
      esquema.get(c.TABLE_NAME).set(c.COLUMN_NAME, c.DATA_TYPE)
    }

    const tablasARestaurar = Object.keys(backup.datos).filter(t =>
      esquema.has(t) && Array.isArray(backup.datos[t])
    )
    const tablasOmitidas = Object.keys(backup.datos).filter(t => !tablasARestaurar.includes(t))

    if (!tablasARestaurar.length) {
      return res.status(400).json({ error: 'El archivo no contiene ninguna tabla reconocible para restaurar' })
    }

    await conn.beginTransaction()
    await conn.query('SET FOREIGN_KEY_CHECKS = 0')
    foreignKeysDesactivadas = true

    let filasRestauradas = 0
    const columnasOmitidas = new Set()

    // Primero vaciar todas las tablas; luego insertar. Esto evita mezclar datos
    // nuevos con antiguos y hace más predecible la restauración completa.
    for (const tabla of tablasARestaurar) {
      await conn.query(`DELETE FROM \`${tabla}\``)
    }

    for (const tabla of tablasARestaurar) {
      const filas = backup.datos[tabla]
      const columnasTabla = esquema.get(tabla)

      for (const fila of filas) {
        if (!fila || typeof fila !== 'object' || Array.isArray(fila)) continue

        const columnas = Object.keys(fila).filter(c => columnasTabla.has(c))
        for (const c of Object.keys(fila)) {
          if (!columnasTabla.has(c)) columnasOmitidas.add(`${tabla}.${c}`)
        }
        if (!columnas.length) continue

        const placeholders = columnas.map(() => '?').join(',')
        const valores = columnas.map(c => normalizarValor(fila[c], columnasTabla.get(c)))
        await conn.query(
          `INSERT INTO \`${tabla}\` (${columnas.map(c => `\`${c}\``).join(',')}) VALUES (${placeholders})`,
          valores
        )
        filasRestauradas++
      }
    }

    // No reactivar autorizaciones personales antiguas tras restaurar (incluye respaldos anteriores a MWG15.6).
    if(esquema.has('reporte_firma_personal_versiones')){
      await conn.query(`INSERT INTO reporte_firma_personal_versiones (usuario_id,nombre,png)
       SELECT f.usuario_id,f.nombre,NULL FROM reporte_firma_personal_versiones f
       JOIN (SELECT usuario_id,MAX(id) id FROM reporte_firma_personal_versiones GROUP BY usuario_id) ult ON ult.id=f.id
       WHERE f.png IS NOT NULL`)
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1')
    foreignKeysDesactivadas = false
    await conn.commit()

    // La auditoría se registra después del commit. Si el usuario que ejecutó
    // la restauración no existe en el backup, usuario_id se deja NULL para no
    // convertir una restauración correcta en un falso error.
    await registrarAuditoria({
      usuario_id: null,
      usuario_nombre: req.user?.nombre || 'Administrador',
      accion: 'BACKUP_RESTAURADO', modulo: 'Sistema',
      detalle: `Backup restaurado: ${tablasARestaurar.length} tablas, ${filasRestauradas} filas (generado originalmente el ${backup.meta?.generado || 'desconocido'})`,
      ip: req.ip
    }).catch(e => console.warn('No se pudo registrar auditoría post-restauración:', e.message))

    res.json({
      ok: true,
      tablas_restauradas: tablasARestaurar.length,
      filas_restauradas: filasRestauradas,
      tablas_omitidas: tablasOmitidas,
      columnas_omitidas: [...columnasOmitidas]
    })
  } catch (e) {
    try { await conn.rollback() } catch (_) {}
    if (foreignKeysDesactivadas) {
      try { await conn.query('SET FOREIGN_KEY_CHECKS = 1') } catch (_) {}
    }
    console.error('ERROR al restaurar backup:', e)
    res.status(500).json({
      error: `No se pudo restaurar: ${e.message}. La transacción fue revertida y no se dejó la base a medio restaurar.`
    })
  } finally {
    conn.release()
  }
}


// ── DASHBOARD GENERAL Y POR SERVICIO ────────────────────────────
// Solo se muestran valores monetarios para Cocina, donde las capas históricas
// tienen un costo unitario verificado. Nunca se suman unidades incompatibles.
exports.dashboard = async (req,res) => {
  try {
    const almacenId = req.query.almacen_id ? Number(req.query.almacen_id) : null
    if (almacenId != null && (!Number.isInteger(almacenId) || almacenId <= 0))
      return res.status(400).json({error:'Inventario inválido'})
    const month = req.query.mes || new Date().toISOString().slice(0,7)
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return res.status(400).json({error:'Mes inválido'})
    const start = `${month}-01`
    const [year,mm] = month.split('-').map(Number)
    const end = `${mm===12?year+1:year}-${String(mm===12?1:mm+1).padStart(2,'0')}-01`
    const [[perm]] = await db.query('SELECT COUNT(*) AS n FROM inventario_almacenes WHERE id=? AND activo=1',[almacenId||0])
    if (almacenId && !perm.n) return res.status(404).json({error:'Inventario no encontrado'})
    const warehouseFilter = almacenId ? ' AND a.id=?' : ''
    const [warehouses] = await db.query(`
      SELECT a.id,a.nombre, COUNT(i.id) productos,
        COALESCE(SUM(CASE WHEN i.id IS NOT NULL AND i.stock_actual>0 AND i.stock_actual<=i.stock_minimo THEN 1 ELSE 0 END),0) bajos,
        COALESCE(SUM(CASE WHEN i.id IS NOT NULL AND i.stock_actual=0 THEN 1 ELSE 0 END),0) agotados
      FROM inventario_almacenes a
      LEFT JOIN inventario_items i ON i.almacen_id=a.id AND i.activo=1
      WHERE a.activo=1 ${warehouseFilter}
      GROUP BY a.id,a.nombre ORDER BY a.id`,almacenId?[almacenId]:[])
    const [movementRows] = await db.query(`
      SELECT a.id almacen_id,m.tipo,COUNT(*) operaciones,
        COUNT(DISTINCT m.item_id) articulos
      FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id
      JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND a.activo=1
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=?
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))<? ${warehouseFilter}
      GROUP BY a.id,m.tipo`,[start,end,...(almacenId?[almacenId]:[])])
    const [topCategories] = await db.query(`
      SELECT c.nombre categoria,a.nombre almacen,COUNT(i.id) productos
      FROM inventario_categorias c JOIN inventario_almacenes a ON a.id=c.almacen_id
      JOIN inventario_items i ON i.categoria_id=c.id AND i.activo=1
      WHERE a.activo=1 AND c.activo=1 ${warehouseFilter}
      GROUP BY c.id,c.nombre,a.nombre ORDER BY productos DESC,c.nombre LIMIT 12`,almacenId?[almacenId]:[])
    const [stockAlert] = await db.query(`
      SELECT i.id,i.nombre,i.stock_actual,i.stock_minimo,i.unidad,a.nombre almacen,a.id almacen_id
      FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND a.activo=1 AND i.stock_actual<=i.stock_minimo ${warehouseFilter}
      ORDER BY (i.stock_actual=0) DESC,(i.stock_minimo-i.stock_actual) DESC,i.nombre LIMIT 20`,almacenId?[almacenId]:[])
    const [unused] = await db.query(`
      SELECT COUNT(*) AS cantidad FROM inventario_items i
      JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND a.activo=1 ${warehouseFilter}
      AND NOT EXISTS (SELECT 1 FROM inventario_movimientos m WHERE m.item_id=i.id
       AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=?
       AND COALESCE(m.fecha_tramite,DATE(m.fecha))<?)`,[...(almacenId?[almacenId]:[]),start,end])
    const [cocina] = await db.query(`
      SELECT COALESCE(SUM(cc.cantidad_restante*cc.precio_unitario),0) AS costo_historico
      FROM cocina_capas_costo cc JOIN inventario_items i ON i.id=cc.item_id
      JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND LOWER(a.nombre) LIKE '%cocina%' AND cc.cantidad_restante>0 ${warehouseFilter}`,
      almacenId?[almacenId]:[])
    const [[sinCapa]] = await db.query(`
      SELECT COUNT(*) AS n FROM (
        SELECT i.id FROM inventario_items i
        JOIN inventario_almacenes a ON a.id=i.almacen_id
        LEFT JOIN cocina_capas_costo cc ON cc.item_id=i.id AND cc.cantidad_restante>0
        WHERE i.activo=1 AND a.activo=1 AND LOWER(a.nombre) LIKE '%cocina%'
          AND i.stock_actual>0 ${warehouseFilter}
        GROUP BY i.id,i.stock_actual
        HAVING COALESCE(SUM(cc.cantidad_restante),0) + 0.001 < i.stock_actual
      ) AS pendientes`, almacenId?[almacenId]:[])
    // Tendencia mensual: operaciones registradas, nunca suma de libras, cajas y unidades.
    const trendMonths=Array.from({length:6},(_,i)=>{
      const d=new Date(Date.UTC(year,mm-1-(5-i),1))
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth()+1).padStart(2,'0')}`
    })
    const trendStart=`${trendMonths[0]}-01`
    const [trendRows] = await db.query(`
      SELECT DATE_FORMAT(COALESCE(m.fecha_tramite,DATE(m.fecha)),'%Y-%m') periodo,
        m.tipo,COUNT(*) operaciones
      FROM inventario_movimientos m
      JOIN inventario_items i ON i.id=m.item_id
      JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND a.activo=1 AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=?
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))<? ${warehouseFilter}
      GROUP BY periodo,m.tipo ORDER BY periodo`,[trendStart,end,...(almacenId?[almacenId]:[])])
    const trendMap=Object.fromEntries(trendMonths.map(x=>[x,{mes:x,entradas:0,salidas:0}]))
    for (const r of trendRows) if(trendMap[r.periodo])
      trendMap[r.periodo][r.tipo==='entrada'?'entradas':'salidas']+=Number(r.operaciones)
    const [consumoRows] = await db.query(`
      SELECT i.id,i.nombre AS producto,a.nombre AS almacen,i.unidad,
        COUNT(*) operaciones,COALESCE(SUM(m.cantidad),0) cantidad
      FROM inventario_movimientos m
      JOIN inventario_items i ON i.id=m.item_id
      JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE m.tipo='salida' AND i.activo=1 AND a.activo=1
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=?
        AND COALESCE(m.fecha_tramite,DATE(m.fecha))<? ${warehouseFilter}
      GROUP BY i.id,i.nombre,a.nombre,i.unidad
      ORDER BY operaciones DESC,cantidad DESC LIMIT 10`,[start,end,...(almacenId?[almacenId]:[])])
    // El estado del producto es excluyente: agotado, bajo y normal.
    const estados={agotados:warehouses.reduce((n,r)=>n+Number(r.agotados),0),
      bajos:warehouses.reduce((n,r)=>n+Number(r.bajos),0),
      normales:warehouses.reduce((n,r)=>n+Number(r.productos)-Number(r.bajos)-Number(r.agotados),0)}
    const movimientos = movementRows.reduce((acc,row)=>{
      const key=String(row.almacen_id)
      if(!acc[key])acc[key]={entrada:0,salida:0}
      acc[key][row.tipo]=Number(row.operaciones)
      return acc
    },{})
    const [clasificacionesCocina] = await db.query(`
      SELECT COALESCE(i.clasificacion_cocina,'pendiente') AS clasificacion,
        COUNT(*) AS articulos
      FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id
      WHERE i.activo=1 AND a.activo=1 AND LOWER(a.nombre) LIKE '%cocina%' ${warehouseFilter}
      GROUP BY clasificacion`,almacenId?[almacenId]:[])
    const [[pedidos]]=warehouses.some(a=>/cocina/i.test(a.nombre))?await db.query("SELECT COUNT(*) n FROM cocina_solicitudes WHERE estado IN ('autorizada','parcial')"):[[{n:0}]]
    res.json({mes:month,pedidos_por_recibir:Number(pedidos.n),clasificaciones_cocina:clasificacionesCocina,almacenes:warehouses.map(x=>({...x,productos:Number(x.productos),bajos:Number(x.bajos),agotados:Number(x.agotados),
      entradas:movimientos[String(x.id)]?.entrada||0,salidas:movimientos[String(x.id)]?.salida||0})),
      categorias:topCategories,alertas:stockAlert,sin_movimiento:Number(unused[0]?.cantidad||0),
      estados,tendencia:Object.values(trendMap),top_consumo:consumoRows,
      valor_cocina: Number(cocina[0]?.costo_historico||0), pendientes_valoracion_cocina:Number(sinCapa?.n||0),
      valor_nota:'Valor histórico PEPS disponible solo para Cocina; no se atribuye valoración a otros inventarios.'})
  } catch(e){res.status(500).json({error:'No fue posible generar el dashboard'})}
}

// Listado filtrado vinculado a las tarjetas del dashboard (todas las áreas o una).
exports.detallesDashboard = async (req,res) => {
  const tipo=String(req.query.tipo||'')
  const permitidos=['activos','bajo','agotado','sin_movimiento','entrada','salida']
  if(!permitidos.includes(tipo)) return res.status(400).json({error:'Indicador inválido'})
  const mes=String(req.query.mes||new Date().toISOString().slice(0,7))
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes))return res.status(400).json({error:'Mes inválido'})
  const id=req.query.almacen_id?Number(req.query.almacen_id):null
  if(id!==null&&(!Number.isInteger(id)||id<1))return res.status(400).json({error:'Inventario inválido'})
  const page=Math.min(1000,Math.max(1,Number.parseInt(req.query.pagina,10)||1))
  const limit=50, offset=(page-1)*limit
  const [y,m]=mes.split('-').map(Number)
  const start=mes+'-01',end=`${m===12?y+1:y}-${String(m===12?1:m+1).padStart(2,'0')}-01`
  try{
    const filtros=['i.activo=1','a.activo=1'],params=[]
    if(id){filtros.push('a.id=?');params.push(id)}
    if(tipo==='bajo')filtros.push('i.stock_actual>0 AND i.stock_actual<=i.stock_minimo')
    if(tipo==='agotado')filtros.push('i.stock_actual=0')
    if(tipo==='sin_movimiento'){
      filtros.push(`NOT EXISTS(SELECT 1 FROM inventario_movimientos m2 WHERE m2.item_id=i.id
        AND COALESCE(m2.fecha_tramite,DATE(m2.fecha))>=? AND COALESCE(m2.fecha_tramite,DATE(m2.fecha))<?)`)
      params.push(start,end)
    }
    const base='FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id'
    if(tipo==='entrada'||tipo==='salida'){
      const w=[...filtros,'m.tipo=?','COALESCE(m.fecha_tramite,DATE(m.fecha))>=?',
        'COALESCE(m.fecha_tramite,DATE(m.fecha))<?'].join(' AND ')
      const ps=[...params,tipo,start,end]
      const join=`${base} JOIN inventario_movimientos m ON m.item_id=i.id`
      const [[cnt]]=await db.query(`SELECT COUNT(*) total ${join} WHERE ${w}`,ps)
      const [rows]=await db.query(`SELECT m.id,i.id item_id,a.id almacen_id,a.nombre almacen,
        i.nombre producto,i.unidad,m.cantidad,m.tipo,COALESCE(m.fecha_tramite,DATE(m.fecha)) fecha,
        m.num_requisicion,m.num_factura FROM inventario_items i
        JOIN inventario_almacenes a ON a.id=i.almacen_id
        JOIN inventario_movimientos m ON m.item_id=i.id WHERE ${w}
        ORDER BY fecha DESC,m.id DESC LIMIT ? OFFSET ?`,[...ps,limit,offset])
      return res.json({tipo,pagina:page,limite:limit,total:Number(cnt.total),registros:rows})
    }
    const where=filtros.join(' AND ')
    const [[cnt]]=await db.query(`SELECT COUNT(*) total ${base} WHERE ${where}`,params)
    const [rows]=await db.query(`SELECT i.id item_id,a.id almacen_id,a.nombre almacen,i.nombre producto,
      i.unidad,i.stock_actual,i.stock_minimo ${base} WHERE ${where}
      ORDER BY a.nombre,i.nombre LIMIT ? OFFSET ?`,[...params,limit,offset])
    res.json({tipo,pagina:page,limite:limit,total:Number(cnt.total),registros:rows})
  }catch(e){console.error('detallesDashboard',e);res.status(500).json({error:'No se pudieron consultar los detalles'})}
}
