const db = require('../config/db')
const { pdfSolicitud, excelSolicitud } = require('../services/solicitudExports')
const { normalizarTratamiento, nombreConTratamiento } = require('../utils/tratamientos')
const { validarEntrada, fechaValida, facturaValida, referenciaValida, proveedorValido } = require('../utils/validacionInventario')
const validoProveedor = proveedorValido
const bad = (res, msg, status=400) => res.status(status).json({error:msg})
const money = n => Number(n)
const anioHonduras = () => Number(new Intl.DateTimeFormat('en-US', {timeZone:'America/Tegucigalpa',year:'numeric'}).format(new Date()))
async function numerar(cx) {
  const anio=anioHonduras()
  await cx.query('INSERT IGNORE INTO cocina_solicitud_consecutivos (anio,ultimo) VALUES (?,0)',[anio])
  const [[counter]]=await cx.query('SELECT ultimo FROM cocina_solicitud_consecutivos WHERE anio=? FOR UPDATE',[anio])
  // Compatibilidad con solicitudes de versiones anteriores, cuyos números usaban el ID global.
  const [[anterior]]=await cx.query(`SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(SUBSTRING_INDEX(numero,'-',2),'-',-1) AS UNSIGNED)),0) AS maximo
    FROM cocina_solicitudes WHERE numero REGEXP ?`,[`^HSL-[0-9]+-${anio}$`])
  const siguiente=Math.max(Number(counter.ultimo),Number(anterior.maximo))+1
  await cx.query('UPDATE cocina_solicitud_consecutivos SET ultimo=? WHERE anio=?',[siguiente,anio])
  return `HSL-${String(siguiente).padStart(4,'0')}-${anio}`
}
async function guardarRevision(cx,req,s,accion,motivo,despues=null){
  const antes={numero:s.numero,estado:s.estado,justificacion:s.justificacion,objeto_gasto:s.objeto_gasto,
    detalles:s.detalles.map(d=>({item_id:d.item_id,descripcion:d.descripcion,unidad:d.unidad,cantidad:d.cantidad,precio_estimado:d.precio_estimado,recibida:d.recibida}))}
  await cx.query(`INSERT INTO cocina_solicitud_revisiones(solicitud_id,usuario_id,accion,motivo,antes_json,despues_json)
    VALUES (?,?,?,?,?,?)`,[s.id,req.user.id,accion,motivo||null,JSON.stringify(antes),despues?JSON.stringify(despues):null])
}
const solicitarMotivo = (value) => { const m=String(value||'').trim();exigir(m.length>=8&&m.length<=500,'Escribí un motivo de al menos 8 caracteres');return m }

async function auditar(cx,req,accion,tabla,id,detalle) {
  await cx.query('INSERT INTO auditoria (usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',
    [req.user.id,req.user.nombre,accion,'Solicitudes Cocina',`${tabla} #${id??'-'}: ${String(detalle||'')}`,req.ip||null])
}
async function transaccion(req,res,fn) {
  const cx=await db.getConnection()
  try { await cx.beginTransaction(); const result=await fn(cx); await cx.commit(); res.json(result) }
  catch(e) { await cx.rollback(); bad(res,e.message, e.status||400) }
  finally { cx.release() }
}
function exigir(c,msg) {if(!c) throw Error(msg)}
exports.items = async(req,res)=>{
  try { const [r]=await db.query("SELECT i.id,i.nombre,i.unidad,i.stock_actual,i.precio_actual FROM inventario_items i WHERE i.activo=1 AND i.almacen_id=2 ORDER BY i.nombre");res.json(r) }
  catch(e){bad(res,e.message,500)}
}
exports.precios = async(req,res)=>{
  try {const [r]=await db.query('SELECT p.*,u.nombre AS usuario FROM cocina_precios p JOIN usuarios u ON u.id=p.usuario_id WHERE p.item_id=? ORDER BY p.id DESC',[req.params.id]);res.json(r)}
  catch(e){bad(res,e.message,500)}
}
exports.actualizarPrecio = (req,res)=>transaccion(req,res,async cx=>{
  exigir(req.user.rol==='admin','Solo el responsable autorizado puede cambiar precios')
  const nuevo=Number(req.body.precio),motivo=String(req.body.motivo||'').trim()
  exigir(Number.isFinite(nuevo)&&nuevo>=0,'Precio inválido'); exigir(motivo.length>=4,'Indique el motivo del cambio')
  const [[it]]=await cx.query('SELECT id,precio_actual FROM inventario_items WHERE id=? AND almacen_id=2 AND activo=1 FOR UPDATE',[req.params.id]); exigir(it,'Producto de Cocina no encontrado')
  await cx.query('UPDATE inventario_items SET precio_actual=? WHERE id=?',[nuevo,it.id])
  await cx.query('INSERT INTO cocina_precios (item_id,anterior,nuevo,motivo,usuario_id) VALUES (?,?,?,?,?)',[it.id,it.precio_actual,nuevo,motivo,req.user.id])
  await auditar(cx,req,'CAMBIO_PRECIO','inventario_items',it.id,`${it.precio_actual} -> ${nuevo}: ${motivo}`)
  return {ok:true,precio_actual:nuevo}
})
exports.regularizarApertura = (req,res)=>transaccion(req,res,async cx=>{
 exigir(req.user.rol==='admin','Solo administradores')
 const precio=Number(req.body.precio),motivo=String(req.body.motivo||'').trim()
 exigir(Number.isFinite(precio)&&precio>=0,'Costo inicial inválido')
 exigir(motivo.length>=8,'Indique el soporte de la valoración inicial')
 const [[it]]=await cx.query('SELECT id,stock_actual FROM inventario_items WHERE id=? AND almacen_id=2 AND activo=1 FOR UPDATE',[req.params.id]);exigir(it,'Artículo no encontrado')
 const [[r]]=await cx.query('SELECT COALESCE(SUM(cantidad_restante),0) registrado FROM cocina_capas_costo WHERE item_id=?',[it.id])
 const qty=Math.round((Number(it.stock_actual)-Number(r.registrado))*100)/100
 exigir(qty>0,'No existen unidades anteriores sin capa de costo')
 await cx.query('INSERT INTO cocina_capas_costo(item_id,cantidad_inicial,cantidad_restante,precio_unitario) VALUES (?,?,?,?)',[it.id,qty,qty,precio])
 await auditar(cx,req,'REGULARIZAR_COSTO_INICIAL','inventario_items',it.id,`Unidades ${qty}, precio declarado ${precio}; soporte: ${motivo}`)
 return {ok:true,cantidad_regularizada:qty,costo_unitario:precio}
})
exports.firmas = async(req,res)=>{
  try {
    const [rows] = await db.query(`SELECT f.id,f.nombre,f.identidad,f.cargo,f.tratamiento,f.documento,f.posicion,f.activo,
      IF(i.png IS NULL,0,1) AS tiene_imagen FROM firmas_config f
      LEFT JOIN firmas_imagenes i ON i.documento=f.documento AND i.posicion=f.posicion
      ORDER BY f.documento,f.posicion`)
    res.json(rows)
  } catch(e){bad(res,e.message,500)}
}
// PNG privado, limitado a 512 KB y dimensiones reducidas. Nunca se publica en /uploads.
exports.subirImagenFirma = async(req,res) => {
  try {
    if (!['izquierda','derecha'].includes(req.params.posicion)) return bad(res,'Posición inválida')
    const b=req.file?.buffer
    if (!b || b.length < 33 || b.length>512*1024 || !b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))
      || b.toString('ascii',12,16)!=='IHDR') return bad(res,'Adjuntá una firma PNG válida (máximo 512 KB)')
    const width=b.readUInt32BE(16), height=b.readUInt32BE(20)
    if (width<1||height<1||width>1800||height>800) return bad(res,'Imagen demasiado grande: máximo 1800 × 800 píxeles')
    const [[f]]=await db.query(`SELECT id FROM firmas_config WHERE documento='solicitud' AND posicion=?`,[req.params.posicion])
    if(!f)return bad(res,'Configurá primero el nombre y cargo del firmante')
    await db.query(`INSERT INTO firmas_imagenes (documento,posicion,png) VALUES ('solicitud',?,?)
      ON DUPLICATE KEY UPDATE png=VALUES(png)`,[req.params.posicion,b])
    await auditar(db,req,'IMPORTAR_FIRMA','firmas_imagenes',null,`Posición ${req.params.posicion}; imagen PNG privada`)
    res.json({ok:true})
  } catch(e){bad(res,'No se pudo guardar la imagen de firma',500)}
}
exports.verImagenFirma = async(req,res) => {
  try {
    if(!['izquierda','derecha'].includes(req.params.posicion))return bad(res,'Posición inválida')
    const [[img]]=await db.query(`SELECT png FROM firmas_imagenes WHERE documento='solicitud' AND posicion=?`,[req.params.posicion])
    if(!img)return bad(res,'No existe una firma importada',404)
    res.set('Cache-Control','no-store').type('png').send(img.png)
  } catch(e){bad(res,'No se pudo obtener la firma',500)}
}
exports.eliminarImagenFirma = async(req,res) => {
  try {
    if(!['izquierda','derecha'].includes(req.params.posicion))return bad(res,'Posición inválida')
    await db.query(`DELETE FROM firmas_imagenes WHERE documento='solicitud' AND posicion=?`,[req.params.posicion])
    await auditar(db,req,'ELIMINAR_FIRMA','firmas_imagenes',null,`Posición ${req.params.posicion}`)
    res.json({ok:true})
  } catch(e){bad(res,'No se pudo eliminar la firma',500)}
}
exports.guardarFirma = (req,res)=>transaccion(req,res,async cx=>{
  exigir(req.user.rol==='admin','Solo administradores')
  const {nombre,identidad,cargo,posicion,tratamiento}=req.body
  const titulo=normalizarTratamiento(tratamiento)
  exigir(String(nombre||'').trim().length>3 && String(cargo||'').trim().length>2,'Nombre y cargo obligatorios')
  exigir(/^[\p{L}]+(?: [\p{L}]+)*$/u.test(String(nombre||'').trim()),'El nombre debe contener solo letras y espacios')
  exigir(/^[\p{L}]+(?: [\p{L}]+)*$/u.test(String(cargo||'').trim()),'El cargo debe contener solo letras y espacios')
  const identidadNormalizada=String(identidad||'').replace(/-/g,'')
  exigir(!identidadNormalizada || /^\d{13}$/.test(identidadNormalizada),'La identidad debe contener 13 dígitos; se permiten guiones')
  exigir(['izquierda','derecha'].includes(posicion),'Posición inválida')
  const documento='solicitud'
  const [[anterior]]=await cx.query('SELECT nombre,identidad FROM firmas_config WHERE documento=? AND posicion=? FOR UPDATE',[documento,posicion])
  const cambioTitular=Boolean(anterior && (anterior.nombre!==nombre.trim() || String(anterior.identidad||'')!==identidadNormalizada))
  if(cambioTitular) await cx.query('DELETE FROM firmas_imagenes WHERE documento=? AND posicion=?',[documento,posicion])
  await cx.query(`INSERT INTO firmas_config (nombre,identidad,cargo,documento,posicion,tratamiento,activo) VALUES (?,?,?,?,?,?,1)
    ON DUPLICATE KEY UPDATE nombre=VALUES(nombre),identidad=VALUES(identidad),cargo=VALUES(cargo),tratamiento=VALUES(tratamiento),activo=1`,
  [nombre.trim(),identidadNormalizada,cargo.trim(),documento,posicion,titulo])
  await auditar(cx,req,'CONFIGURAR_FIRMA','firmas_config',null,`${posicion}: ${nombre}`)
  return {ok:true,firma_requiere_importar:cambioTitular}
})
exports.listar = async(req,res)=>{
  try {
    const anio=String(req.query.anio||''),buscar=String(req.query.buscar||'').trim()
    exigir(!anio||/^20\d{2}$/.test(anio),'Año inválido')
    exigir(buscar.length<=80,'Búsqueda demasiado larga')
    const filtros=[],params=[]
    if(anio){filtros.push('s.numero LIKE ?');params.push(`%-${anio}`)}
    if(buscar){filtros.push('(s.numero LIKE ? OR s.justificacion LIKE ?)');params.push(`%${buscar}%`,`%${buscar}%`)}
    const [r]=await db.query(`SELECT s.*,u.nombre creador,
      (SELECT COUNT(*) FROM cocina_solicitud_detalles d WHERE d.solicitud_id=s.id) productos,
      (SELECT COALESCE(SUM(d.cantidad*d.precio_estimado),0) FROM cocina_solicitud_detalles d WHERE d.solicitud_id=s.id) total
      FROM cocina_solicitudes s JOIN usuarios u ON u.id=s.usuario_id
      ${filtros.length?'WHERE '+filtros.join(' AND '):''}
      ORDER BY s.id DESC LIMIT 500`,params)
    res.json(r)
  }catch(e){bad(res,e.message,e.status||400)}
}
async function cargar(cx,id,lock=false){
 const [[s]]=await cx.query(`SELECT * FROM cocina_solicitudes WHERE id=? ${lock?'FOR UPDATE':''}`,[id]);exigir(s,'Solicitud no encontrada')
 const [detalles]=await cx.query(`SELECT * FROM cocina_solicitud_detalles WHERE solicitud_id=? ORDER BY id ${lock?'FOR UPDATE':''}`,[id]);
 const [recepciones]=await cx.query('SELECT id, proveedor, factura, fecha, fecha_factura, referencia_recepcion, creado FROM cocina_recepciones WHERE solicitud_id=? ORDER BY id DESC',[id]);
 return {...s,detalles,recepciones,total:detalles.reduce((n,d)=>n+money(d.cantidad)*money(d.precio_estimado),0)}
}
exports.ver=async(req,res)=>{try{res.json(await cargar(db,req.params.id))}catch(e){bad(res,e.message,404)}}
exports.crear = (req,res)=>transaccion(req,res,async cx=>{
 const justificacion=String(req.body.justificacion||'').trim()
 exigir(justificacion.length>=10,'Se requiere justificación de compra')
 const productos=req.body.productos
 exigir(Array.isArray(productos)&&productos.length>0,'Agregue productos')
 exigir(productos.length<=250,'Máximo 250 productos por solicitud')
 exigir(new Set(productos.map(x=>String(x.item_id))).size===productos.length,'No repita un producto')
 const [r]=await cx.query('INSERT INTO cocina_solicitudes(usuario_id,justificacion,objeto_gasto) VALUES (?,?,?)',[req.user.id,justificacion,String(req.body.objeto_gasto||'31110').trim()])
 const numero=await numerar(cx)
 await cx.query('UPDATE cocina_solicitudes SET numero=? WHERE id=?',[numero,r.insertId])
 for(const p of productos){
  const [[it]]=await cx.query('SELECT id,nombre,unidad,precio_actual FROM inventario_items WHERE id=? AND almacen_id=2 AND activo=1',[p.item_id])
  exigir(it,`Producto inválido: ${p.item_id}`)
  const cantidad=Number(p.cantidad)
  exigir(Number.isFinite(cantidad)&&cantidad>0&&cantidad<=999999,'Cantidad inválida')
  await cx.query('INSERT INTO cocina_solicitud_detalles (solicitud_id,item_id,descripcion,unidad,cantidad,precio_estimado) VALUES (?,?,?,?,?,?)',[r.insertId,it.id,it.nombre,it.unidad,cantidad,it.precio_actual])
 }
 await auditar(cx,req,'CREAR_SOLICITUD','cocina_solicitudes',r.insertId,numero)
 return {ok:true,id:r.insertId,numero}
})
exports.editar = (req,res)=>transaccion(req,res,async cx=>{
 const s=await cargar(cx,req.params.id,true)
 exigir(s.estado==='borrador','Solo puede editar solicitudes en borrador')
 exigir(req.user.rol==='admin'||String(s.usuario_id)===String(req.user.id),'No autorizado para modificar esta solicitud')
 const justificacion=String(req.body.justificacion||'').trim(),productos=req.body.productos
 exigir(justificacion.length>=10,'Justificación obligatoria')
 exigir(Array.isArray(productos)&&productos.length>0&&productos.length<=250,'Productos inválidos')
 exigir(new Set(productos.map(x=>String(x.item_id))).size===productos.length,'No repita un producto')
 await guardarRevision(cx,req,s,'EDITAR_BORRADOR','Cambio de productos o cantidades',{justificacion,productos})
 await cx.query('DELETE FROM cocina_solicitud_detalles WHERE solicitud_id=?',[s.id])
 for(const p of productos){
  const [[it]]=await cx.query('SELECT id,nombre,unidad,precio_actual FROM inventario_items WHERE id=? AND almacen_id=2 AND activo=1',[p.item_id])
  exigir(it,'Artículo de Cocina inválido')
  const cantidad=Number(p.cantidad)
  exigir(Number.isFinite(cantidad)&&cantidad>0&&cantidad<=999999,'Cantidad inválida')
  await cx.query('INSERT INTO cocina_solicitud_detalles(solicitud_id,item_id,descripcion,unidad,cantidad,precio_estimado) VALUES (?,?,?,?,?,?)',[s.id,it.id,it.nombre,it.unidad,cantidad,it.precio_actual])
 }
 await cx.query('UPDATE cocina_solicitudes SET justificacion=?,objeto_gasto=? WHERE id=?',[justificacion,String(req.body.objeto_gasto||'31110').trim(),s.id])
 await auditar(cx,req,'EDITAR_SOLICITUD','cocina_solicitudes',s.id,'Edición de borrador')
 return {ok:true,id:s.id}
})
exports.estado = (req,res)=>transaccion(req,res,async cx=>{
 const s=await cargar(cx,req.params.id,true)
 const accion=req.body.accion
 const admin=req.user.rol==='admin'
 const aprobadorId=Number(process.env.SOLICITUD_APROBADOR_USUARIO_ID||1)
 const aprobador=admin && Number(req.user.id)===aprobadorId
 const mapa={enviar:['borrador','pendiente'],devolver:['pendiente','borrador'],aprobar:['pendiente','firma_pendiente'],rechazar:['pendiente','rechazada']}
 const puedeCancelar=['borrador','pendiente','rechazada','firma_pendiente','autorizada'].includes(s.estado)
 const correccionAprobada=accion==='devolver_aprobada' && ['firma_pendiente','autorizada'].includes(s.estado)
 const cancelacion=accion==='cancelar' && puedeCancelar
 exigir((mapa[accion] && mapa[accion][0]===s.estado)||correccionAprobada||cancelacion,'La acción no es válida para el estado actual')
 exigir(accion==='enviar'||(cancelacion && s.estado==='borrador' && (admin||String(s.usuario_id)===String(req.user.id)))||admin,
   'No tenés permisos para modificar el estado de esta solicitud')
 if(correccionAprobada || (cancelacion && ['firma_pendiente','autorizada'].includes(s.estado)))
   exigir(aprobador,'Solo el aprobador designado puede corregir o cancelar una solicitud autorizada')
 const motivo=(correccionAprobada||cancelacion)?solicitarMotivo(req.body.motivo):String(req.body.observacion||'').trim()
 if(correccionAprobada||cancelacion){
   const [[conteo]]=await cx.query('SELECT COUNT(*) AS total FROM cocina_recepciones WHERE solicitud_id=?',[s.id])
   exigir(Number(conteo.total)===0,'La solicitud ya tiene recepciones; no se puede modificar ni cancelar. Cerrá los pendientes mediante el procedimiento documentado.')
 }
 await guardarRevision(cx,req,s,accion,motivo)
 if(accion==='aprobar') exigir(aprobador,'La aprobación está reservada al responsable designado de Hostería')
 let estado=cancelacion?'cancelada':correccionAprobada?'borrador':mapa[accion][1]
 if(accion==='aprobar'){
  const [firmas]=await cx.query("SELECT * FROM firmas_config WHERE documento='solicitud' AND activo=1")
  exigir(firmas.some(f=>f.posicion==='izquierda')&&firmas.some(f=>f.posicion==='derecha'),'Configure las dos firmas antes de aprobar')
  const izq=firmas.find(f=>f.posicion==='izquierda'),der=firmas.find(f=>f.posicion==='derecha')
  await cx.query(`UPDATE cocina_solicitudes SET aprobador_id=?,autorizado=NOW(),firma_izq_nombre=?,firma_izq_identidad=?,firma_izq_cargo=?,firma_der_nombre=?,firma_der_identidad=?,firma_der_cargo=? WHERE id=?`,
   [req.user.id,nombreConTratamiento(izq.tratamiento,izq.nombre),izq.identidad,izq.cargo,nombreConTratamiento(der.tratamiento,der.nombre),der.identidad,der.cargo,s.id])
 }
 if(correccionAprobada){
   await cx.query('DELETE FROM cocina_solicitud_firmas WHERE solicitud_id=?',[s.id])
   await cx.query(`UPDATE cocina_solicitudes SET aprobador_id=NULL,autorizado=NULL,fecha_firma=NULL,firma_registrada_por=NULL,
     firma_izq_nombre=NULL,firma_izq_identidad=NULL,firma_izq_cargo=NULL,
     firma_der_nombre=NULL,firma_der_identidad=NULL,firma_der_cargo=NULL WHERE id=?`,[s.id])
 }
 await cx.query('UPDATE cocina_solicitudes SET estado=?,observacion=? WHERE id=?',[estado,motivo||null,s.id])
 await auditar(cx,req,`SOLICITUD_${accion.toUpperCase()}`,'cocina_solicitudes',s.id,estado)
 return {ok:true,estado}
})
exports.revisiones=async(req,res)=>{
 try {
   const [rows]=await db.query(`SELECT r.id,r.accion,r.motivo,r.creado,u.nombre AS usuario
     FROM cocina_solicitud_revisiones r JOIN usuarios u ON u.id=r.usuario_id
     WHERE r.solicitud_id=? ORDER BY r.id DESC LIMIT 100`,[req.params.id])
   res.json(rows)
 } catch(e){bad(res,'No se pudo obtener el historial de revisiones',500)}
}
exports.duplicar=(req,res)=>transaccion(req,res,async cx=>{
 const s=await cargar(cx,req.params.id,true)
 exigir(s.detalles.length>0,'La solicitud original no contiene productos')
 const numero=await numerar(cx)
 const [r]=await cx.query('INSERT INTO cocina_solicitudes(numero,usuario_id,justificacion,objeto_gasto) VALUES (?,?,?,?)',
   [numero,req.user.id,s.justificacion,s.objeto_gasto])
 for(const d of s.detalles){
   const [[it]]=await cx.query('SELECT id,nombre,unidad,precio_actual FROM inventario_items WHERE id=? AND almacen_id=2 AND activo=1',[d.item_id])
   exigir(it,`El producto ${d.descripcion} ya no está activo; no se puede duplicar automáticamente`)
   await cx.query('INSERT INTO cocina_solicitud_detalles(solicitud_id,item_id,descripcion,unidad,cantidad,precio_estimado) VALUES (?,?,?,?,?,?)',
     [r.insertId,it.id,it.nombre,it.unidad,d.cantidad,it.precio_actual])
 }
 await auditar(cx,req,'DUPLICAR_SOLICITUD','cocina_solicitudes',r.insertId,`Origen ${s.numero}; nueva ${numero}`)
 return {ok:true,id:r.insertId,numero}
})
exports.firmaFisica=(req,res)=>transaccion(req,res,async cx=>{
 exigir(req.user.rol==='admin' && Number(req.user.id)===Number(process.env.SOLICITUD_APROBADOR_USUARIO_ID||1),'Solo el responsable designado puede confirmar la firma física')
 const s=await cargar(cx,req.params.id,true); exigir(s.estado==='firma_pendiente','Solicitud no pendiente de firma')
 exigir(req.body.confirmada===true,'Debe confirmar la autorización del documento')
 const usarFirmas=req.body.usar_firmas_guardadas===true
 if (usarFirmas) {
   // Consentimiento explícito para cada solicitud, con instantánea histórica inmutable.
   const [imgs]=await cx.query(`SELECT posicion,png FROM firmas_imagenes WHERE documento='solicitud' FOR UPDATE`)
   exigir(imgs.length>0,'Primero importá una imagen de firma autorizada')
   for(const img of imgs) await cx.query(`INSERT INTO cocina_solicitud_firmas(solicitud_id,posicion,png)
     VALUES (?,?,?)`,[s.id,img.posicion,img.png])
 }
 await cx.query("UPDATE cocina_solicitudes SET estado='autorizada', fecha_firma=CURDATE(),firma_registrada_por=? WHERE id=?",[req.user.id,s.id])
 await auditar(cx,req,'CONFIRMAR_FIRMA_FISICA','cocina_solicitudes',s.id,
   usarFirmas?'Firmas importadas aplicadas mediante confirmación expresa':'Se confirmó la firma física del documento')
 return {ok:true}
})
exports.recepcionar=(req,res)=>transaccion(req,res,async cx=>{
 const s=await cargar(cx,req.params.id,true)
 exigir(['autorizada','parcial'].includes(s.estado),'La solicitud debe estar autorizada y tener la firma física confirmada')
 const {proveedor,factura,fecha,fecha_factura,referencia_recepcion}=req.body
 exigir(validoProveedor(proveedor),'Nombre del proveedor inválido')
 const documentoErr=validarEntrada({proveedor,num_factura:factura,referencia_recepcion,fecha_factura})
 exigir(!documentoErr,documentoErr)
 exigir(fechaValida(fecha),'Fecha de recepción inválida')
 const lineas=req.body.productos
 exigir(Array.isArray(lineas)&&lineas.length>0,'Indique las cantidades recibidas')
 exigir(new Set(lineas.map(x=>String(x.detalle_id))).size===lineas.length,'Producto duplicado')
 const [r]=await cx.query('INSERT INTO cocina_recepciones(solicitud_id,proveedor,factura,fecha,fecha_factura,referencia_recepcion,usuario_id) VALUES (?,?,?,?,?,?,?)',
  [s.id,proveedor.trim(),factura?.trim()||null,fecha,fecha_factura||null,referencia_recepcion?.trim()||null,req.user.id])
 for(const l of lineas){
  const d=s.detalles.find(x=>String(x.id)===String(l.detalle_id));exigir(d,'Producto fuera de la solicitud')
  const qty=Number(l.cantidad)
  exigir(Number.isFinite(qty)&&qty>0&&qty<=Number(d.cantidad)-Number(d.recibida)+0.00001,'Cantidad supera el pendiente')
  const [[it]]=await cx.query('SELECT precio_actual FROM inventario_items WHERE id=? FOR UPDATE',[d.item_id]);exigir(it,'Producto no encontrado')
  const [dr]=await cx.query('INSERT INTO cocina_recepcion_detalles(recepcion_id,detalle_id,cantidad,precio_unitario) VALUES (?,?,?,?)',[r.insertId,d.id,qty,it.precio_actual])
  await cx.query('INSERT INTO cocina_capas_costo(item_id,recepcion_detalle_id,cantidad_inicial,cantidad_restante,precio_unitario) VALUES (?,?,?,?,?)',[d.item_id,dr.insertId,qty,qty,it.precio_actual])
  await cx.query('UPDATE cocina_solicitud_detalles SET recibida=recibida+? WHERE id=?',[qty,d.id])
  await cx.query('UPDATE inventario_items SET stock_actual=stock_actual+? WHERE id=?',[qty,d.item_id])
  await cx.query('INSERT INTO inventario_movimientos(item_id,usuario_id,tipo,cantidad,motivo,fecha_tramite,proveedor,num_factura,referencia_recepcion,fecha_factura,cocina_recepcion_id) VALUES (?,? ,\'entrada\',?,?,?,?,?,?,?,?)',
    [d.item_id,req.user.id,qty,`Solicitud ${s.numero}`,fecha,proveedor.trim(),factura?.trim()||null,referencia_recepcion?.trim()||null,fecha_factura||null,r.insertId])
 }
 const [[pending]]=await cx.query('SELECT COUNT(*) pendiente FROM cocina_solicitud_detalles WHERE solicitud_id=? AND recibida<cantidad',[s.id])
 const estado=pending.pendiente?'parcial':'completada'
 await cx.query('UPDATE cocina_solicitudes SET estado=? WHERE id=?',[estado,s.id])
 await auditar(cx,req,'RECEPCION_SOLICITUD','cocina_recepciones',r.insertId,`${s.numero}: ${factura||'factura pendiente'}`)
 return {ok:true,id:r.insertId,estado}
})
exports.vincularFacturaRecepcion=(req,res)=>transaccion(req,res,async cx=>{
 const {factura,fecha_factura}=req.body||{}
 exigir(facturaValida(factura),'Número de factura: solo números y guiones')
 exigir(fechaValida(fecha_factura),'Fecha de factura inválida')
 const [[r]]=await cx.query('SELECT id,factura,proveedor FROM cocina_recepciones WHERE id=? FOR UPDATE',[req.params.id])
 exigir(r,'Recepción no encontrada')
 exigir(!r.factura,'Esta recepción ya tiene factura vinculada')
 const [result]=await cx.query('UPDATE cocina_recepciones SET factura=?,fecha_factura=? WHERE id=? AND factura IS NULL',[factura.trim(),fecha_factura,r.id])
 exigir(result.affectedRows===1,'La recepción ya fue conciliada')
 await cx.query('UPDATE inventario_movimientos SET num_factura=?,fecha_factura=? WHERE cocina_recepcion_id=? AND num_factura IS NULL',
   [factura.trim(),fecha_factura,r.id])
 await auditar(cx,req,'VINCULAR_FACTURA_COCINA','cocina_recepciones',r.id,`Factura ${factura.trim()}; proveedor ${r.proveedor}`)
 return {ok:true}
})
exports.exportar=async(req,res)=>{
 try {
  const s=await cargar(db,req.params.id)
  if(['autorizada','parcial','completada'].includes(s.estado)) {
    const [firmas]=await db.query('SELECT posicion,png FROM cocina_solicitud_firmas WHERE solicitud_id=?',[s.id])
    s.imagenes_firma=Object.fromEntries(firmas.map(f=>[f.posicion,f.png]))
  }
  if(req.params.formato==='pdf') return pdfSolicitud(s,res)
  if(req.params.formato==='xlsx') return excelSolicitud(s,res)
  return bad(res,'Formato no disponible')
 }catch(e){if(!res.headersSent)bad(res,e.message,500)}
}
