const db = require('../config/db')
const servTipos={
 lavanderia:{ropa_recibida:'piezas',ropa_entregada:'piezas',ropa_faltante:'piezas',ropa_baja:'piezas',procesado_libras:'libras'},
 sastreria:{confeccion:'piezas',reparacion:'piezas',entrega_trabajo:'piezas',desperdicio:'unidades'}
}
const validarMes = m => /^\d{4}-(0[1-9]|1[0-2])$/.test(String(m||''))
function verificarServicio(servicio){return Object.hasOwn(servTipos,servicio)}
exports.listar = async(req,res)=>{
 const {servicio}=req.params
 if(!verificarServicio(servicio))return res.status(400).json({error:'Servicio no válido'})
 const mes=String(req.query.mes||'')
 if(mes && !validarMes(mes))return res.status(400).json({error:'Período inválido: AAAA-MM'})
 try{
  const filtros=[servicio],condiciones=['o.servicio=?']
  if(mes){condiciones.push("o.fecha>=? AND o.fecha<DATE_ADD(?,INTERVAL 1 MONTH)");filtros.push(`${mes}-01`,`${mes}-01`)}
  const [rows]=await db.query(`SELECT o.*,u.nombre AS responsable FROM hosteria_operaciones o
    JOIN usuarios u ON u.id=o.usuario_id WHERE ${condiciones.join(' AND ')}
    ORDER BY o.fecha DESC,o.id DESC LIMIT 300`,filtros)
  const [resumen]=await db.query(`SELECT o.tipo,o.unidad,COUNT(*) AS registros,SUM(o.cantidad) AS cantidad
    FROM hosteria_operaciones o WHERE ${condiciones.join(' AND ')} GROUP BY o.tipo,o.unidad ORDER BY o.tipo,o.unidad`,filtros)
  res.json({servicio,mes,registros:rows,resumen})
 }catch(e){console.error('operaciones servicio',e);res.status(500).json({error:'No se pudieron cargar los registros operativos'})}
}
exports.crear=async(req,res)=>{
 const {servicio}=req.params
 if(!verificarServicio(servicio))return res.status(400).json({error:'Servicio no válido'})
 const tipo=String(req.body.tipo||''),fecha=String(req.body.fecha||''),
  departamento=String(req.body.departamento||'').trim(),descripcion=String(req.body.descripcion||'').trim(),
  referencia=String(req.body.referencia||'').trim(),observaciones=String(req.body.observaciones||'').trim(),
  cantidad=Number(req.body.cantidad)
 if(!Object.hasOwn(servTipos[servicio],tipo))return res.status(400).json({error:'Tipo de registro inválido para el servicio'})
 if(!/^\d{4}-\d{2}-\d{2}$/.test(fecha)||!Number.isFinite(Date.parse(`${fecha}T12:00:00Z`)) || new Date(`${fecha}T12:00:00Z`).toISOString().slice(0,10)!==fecha)return res.status(400).json({error:'Fecha inválida'})
 if(departamento.length<2||departamento.length>140||descripcion.length<2||descripcion.length>200||referencia.length>80||observaciones.length>500)
  return res.status(400).json({error:'Revisá departamento, descripción y longitudes de campos'})
 if(!Number.isFinite(cantidad)||cantidad<=0||cantidad>999999||Math.abs(cantidad-Math.round(cantidad*100)/100)>1e-8)return res.status(400).json({error:'Cantidad fuera de rango'})
 const unidad=servTipos[servicio][tipo]
 const cx=await db.getConnection()
 try{
  await cx.beginTransaction()
  const [r]=await cx.query(`INSERT INTO hosteria_operaciones
   (servicio,tipo,fecha,departamento,descripcion,cantidad,unidad,referencia,observaciones,usuario_id)
   VALUES (?,?,?,?,?,?,?,?,?,?)`,[servicio,tipo,fecha,departamento,descripcion,cantidad,unidad,referencia||null,observaciones||null,req.user.id])
  await cx.query(`INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip)
    VALUES (?,?,?,?,?,?)`,[req.user.id,req.user.nombre,'CREAR_OPERACION','Hostería',`${servicio} · ${tipo} · ${descripcion} · ${cantidad} ${unidad}, #${r.insertId}`,req.ip||null])
  await cx.commit()
  res.status(201).json({ok:true,id:r.insertId})
 }catch(e){await cx.rollback();console.error('crear operación',e);res.status(500).json({error:'No se pudo registrar la operación'})}
 finally{cx.release()}
}
exports.consumoLimpieza=async(req,res)=>{
 const mes=String(req.query.mes||'')
 if(!validarMes(mes))return res.status(400).json({error:'Indicá un mes AAAA-MM'})
 try{
  const [rows]=await db.query(`SELECT COALESCE(NULLIF(m.departamento_destino,''),'Sin departamento') AS departamento,
    i.nombre AS producto,i.unidad,COUNT(*) AS operaciones,SUM(m.cantidad) AS cantidad
    FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id
    WHERE i.almacen_id=1 AND m.tipo='salida' AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=?
    AND COALESCE(m.fecha_tramite,DATE(m.fecha))<DATE_ADD(?,INTERVAL 1 MONTH)
    GROUP BY departamento,i.id,i.nombre,i.unidad ORDER BY departamento,producto LIMIT 300`,[`${mes}-01`,`${mes}-01`])
  res.json({mes,registros:rows})
 }catch(e){console.error('consumo limpieza',e);res.status(500).json({error:'No se pudo consultar el consumo de Limpieza'})}
}
