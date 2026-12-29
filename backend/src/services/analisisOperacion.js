const db=require('../config/db')
async function kardex(req,res){
  try{
    const id=Number(req.params.id)
    if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Artículo inválido'})
    const [[item]]=await db.query('SELECT id,nombre,unidad,stock_actual,stock_minimo,almacen_id FROM inventario_items WHERE id=? AND activo=1',[id])
    if(!item)return res.status(404).json({error:'Artículo no encontrado'})
    if(Number(item.almacen_id)!==2)return res.status(403).json({error:'El Kardex está disponible solamente para Cocina. Utilizá el Historial General de Inventario para los otros servicios.'})
    const [movs]=await db.query('SELECT m.id,m.fecha_tramite,m.fecha,m.tipo,m.cantidad,m.motivo,m.num_factura,m.proveedor,u.nombre usuario FROM inventario_movimientos m LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE m.item_id=? ORDER BY COALESCE(m.fecha_tramite,DATE(m.fecha)) ASC,m.id ASC',[id])
    const delta=movs.reduce((n,m)=>n+(m.tipo==='entrada'?1:-1)*Number(m.cantidad),0)
    let saldo=Number(item.stock_actual)-delta
    const entries=movs.map(m=>{const anterior=saldo;saldo+=Number(m.cantidad)*(m.tipo==='entrada'?1:-1);return {...m,anterior,saldo}})
    res.json({item,saldo_apertura:Number(item.stock_actual)-delta,movimientos:entries.reverse()})
  }catch(e){console.error('kardex',e);res.status(500).json({error:'No se pudo consultar el Kardex'})}
}
async function alertas(req,res){
  try{const [rows]=await db.query(`SELECT i.id,i.almacen_id,i.nombre,i.unidad,i.stock_actual,i.stock_minimo,a.nombre servicio FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id WHERE i.activo=1 AND a.activo=1 AND i.stock_actual<=i.stock_minimo ORDER BY i.stock_actual ASC,i.nombre LIMIT 150`);res.json({total:rows.length,articulos:rows.map(x=>({...x,estado:Number(x.stock_actual)<=0?'agotado':'bajo'}))})}catch(e){console.error(e);res.status(500).json({error:'No se pudieron cargar las alertas'})}
}
async function solicitudes(req,res){
  try{
    const mes=/^\d{4}-(0[1-9]|1[0-2])$/.test(req.query.mes||'')?req.query.mes:new Date().toISOString().slice(0,7)
    const [rows]=await db.query(`SELECT estado,COUNT(*) n FROM cocina_solicitudes WHERE DATE_FORMAT(creado,'%Y-%m')=? GROUP BY estado`,[mes])
    const [recientes]=await db.query(`SELECT s.id,s.numero,s.estado,s.creado,COUNT(d.id) productos,COALESCE(SUM(d.cantidad*d.precio_estimado),0) monto FROM cocina_solicitudes s LEFT JOIN cocina_solicitud_detalles d ON d.solicitud_id=s.id WHERE DATE_FORMAT(s.creado,'%Y-%m')=? GROUP BY s.id ORDER BY s.creado DESC LIMIT 25`,[mes])
    const conteos=Object.fromEntries(rows.map(x=>[x.estado,Number(x.n)]))
    res.json({mes,conteos,total:rows.reduce((n,x)=>n+Number(x.n),0),recientes})
  }catch(e){console.error('dashboard solicitudes',e);res.status(500).json({error:'No se pudo consultar el dashboard de solicitudes'})}
}
module.exports={kardex,alertas,solicitudes}
