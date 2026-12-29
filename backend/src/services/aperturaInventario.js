const db=require('../config/db')
const columnas=['categoria','producto','unidad','cantidad','minimo','precio']
const {unidades,norm,clave,validar}=require('../utils/aperturaUnidades')
async function consultar(cx,almacen,bloquear=false){
 const [[a]]=await cx.query('SELECT id,nombre FROM inventario_almacenes WHERE id=? AND activo=1'+(bloquear?' FOR UPDATE':''),[almacen])
 if(!a)return {disponible:false,motivo:'Servicio no encontrado',status:404,catalogo:[]}
 const [catalogo]=await cx.query('SELECT id,nombre,unidad,stock_actual FROM inventario_items WHERE almacen_id=?'+(bloquear?' FOR UPDATE':''),[almacen])
 const [[historico]]=await cx.query('SELECT COUNT(*) total FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id WHERE i.almacen_id=?',[almacen])
 const motivo=Number(historico.total)?'El inventario ya registra movimientos.':catalogo.some(i=>Number(i.stock_actual)!==0)?'El inventario ya registra existencias.':''
 return {a,disponible:!motivo,motivo,catalogo}
}
async function estado(req,res){
 const id=Number(req.query.almacen_id)
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Seleccione el servicio'})
 try{const v=await consultar(db,id);res.status(v.status||200).json({disponible:v.disponible,motivo:v.motivo,unidades,catalogo:v.catalogo.map(({nombre,unidad})=>({nombre,unidad}))})}catch(e){console.error(e);res.status(500).json({error:'No se pudo comprobar la apertura'})}
}
async function revisar(req,res){
 const id=Number(req.body?.almacen_id)
 if(!Number.isSafeInteger(id)||id<1)return res.status(400).json({error:'Seleccione el servicio'})
 try{const v=await consultar(db,id);if(!v.disponible)return res.status(v.status||409).json({error:v.motivo});const check=validar(req.body.rows,v.catalogo);res.status(check.error?400:200).json(check)}catch(e){console.error(e);res.status(500).json({error:'No se pudo validar la apertura'})}
}
async function plantilla(req,res){
  try{
    const Excel=require('exceljs'),wb=new Excel.Workbook(),ws=wb.addWorksheet('Apertura de inventario')
    ws.columns=[{header:'Categoria',key:'categoria',width:24},{header:'Producto',key:'producto',width:38},{header:'Unidad',key:'unidad',width:16},{header:'Cantidad',key:'cantidad',width:15},{header:'Minimo',key:'minimo',width:13},{header:'Precio',key:'precio',width:17}]
    ws.addRow({categoria:'General',producto:'',unidad:'unidad',cantidad:0,minimo:5,precio:0})
    ws.getRow(1).font={bold:true,color:{argb:'FFFFFFFF'}};ws.getRow(1).fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF17366B'}}
    ws.views=[{state:'frozen',ySplit:1}]
    res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    res.setHeader('Content-Disposition','attachment; filename="Plantilla_Apertura_HSL.xlsx"')
    await wb.xlsx.write(res);res.end()
  }catch(e){console.error(e);if(!res.headersSent)res.status(500).json({error:'No se pudo generar la plantilla'})}
}
async function analizar(req,res){
  if(!req.file)return res.status(400).json({error:'Seleccioná un archivo Excel .xlsx'})
  try{
    const Excel=require('exceljs');const wb=new Excel.Workbook();await wb.xlsx.load(req.file.buffer);const ws=wb.worksheets[0]
    if(!ws)return res.status(400).json({error:'El libro no contiene hojas'})
    const raw=[];ws.eachRow((row,idx)=>{if(idx===1)return;const val=(j)=>{let v=row.getCell(j).value;return typeof v==='object'&&v!==null?(v.result??v.text??''):v};if(!norm(val(2)))return;raw.push({categoria:val(1),producto:val(2),unidad:val(3),cantidad:val(4),minimo:val(5),precio:val(6)})})
    const check=validar(raw,[],{importar:true});if(check.error)return res.status(400).json(check)
    res.json({rows:check.rows,total:check.rows.length,observaciones:['La apertura no modifica el inventario hasta confirmar.','Si ya existe en el catálogo y tiene stock cero, se actualizará sin duplicarlo.']})
  }catch(e){console.error('Excel apertura',e);res.status(400).json({error:'No se pudo leer el archivo Excel. Utilizá la plantilla de apertura.'})}
}
async function confirmar(req,res){
  const almacen=Number(req.body?.almacen_id)
  if(!Number.isSafeInteger(almacen)||almacen<1)return res.status(400).json({error:'Seleccione el servicio'})
  const cx=await db.getConnection()
  try{
    await cx.beginTransaction()
    const apertura=await consultar(cx,almacen,true)
    if(!apertura.disponible){const e=new Error(apertura.motivo);e.status=apertura.status||409;throw e}
    const {a,catalogo:existentes}=apertura
    const v=validar(req.body?.rows,existentes)
    if(v.error){const e=new Error(v.error);e.status=400;throw e}
    const categorias=new Map()
    let total=0
    for(const r of v.rows){
      let cid=categorias.get(r.categoria.toLocaleLowerCase('es'))
      if(!cid){const [[found]]=await cx.query('SELECT id FROM inventario_categorias WHERE almacen_id=? AND nombre=? AND activo=1 LIMIT 1',[almacen,r.categoria]);if(found)cid=found.id;else{const [c]=await cx.query("INSERT INTO inventario_categorias(almacen_id,nombre,tipo) VALUES(?,?,'producto')",[almacen,r.categoria]);cid=c.insertId}categorias.set(r.categoria.toLocaleLowerCase('es'),cid)}
      const previo=existentes.find(i=>clave(i.nombre)===clave(r.producto))
      let itemId
      if(previo){
        if(previo.unidad.toLocaleLowerCase('es')!==r.unidad.toLocaleLowerCase('es')){const e=new Error(`Unidad de medida diferente para ${r.producto}: ${previo.unidad} frente a ${r.unidad}`);e.status=409;throw e}
        itemId=previo.id
        await cx.query('UPDATE inventario_items SET categoria_id=?,stock_actual=?,stock_minimo=?,precio_actual=?,activo=1 WHERE id=?',[cid,r.cantidad,r.minimo,r.precio,itemId])
      }else{
        const [item]=await cx.query('INSERT INTO inventario_items(almacen_id,categoria_id,nombre,unidad,stock_actual,stock_minimo,precio_actual) VALUES(?,?,?,?,?,?,?)',[almacen,cid,r.producto,r.unidad,r.cantidad,r.minimo,r.precio]);itemId=item.insertId
      }
      if(r.cantidad>0){await cx.query("INSERT INTO inventario_movimientos(item_id,usuario_id,tipo,cantidad,motivo,fecha_tramite) VALUES(?,?,'entrada',?,'APERTURA DE INVENTARIO',CURDATE())",[itemId,req.user.id,r.cantidad]);if(/cocina/i.test(a.nombre)){await cx.query('INSERT INTO cocina_capas_costo(item_id,cantidad_inicial,cantidad_restante,precio_unitario) VALUES(?,?,?,?)',[itemId,r.cantidad,r.cantidad,r.precio])}}
      total++
    }
    await cx.query('INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES(?,?,?,?,?,?)',[req.user.id,req.user.nombre,'CARGA_INICIAL','Inventario',`Apertura de ${a.nombre}: ${total} artículos`,req.ip||null])
    await cx.commit();res.json({ok:true,articulos:total,servicio:a.nombre})
  }catch(e){await cx.rollback();console.error('Apertura inventario',e);res.status(e.status||500).json({error:e.status?e.message:'No se pudo confirmar la apertura'})}finally{cx.release()}
}
module.exports={analizar,confirmar,validar,columnas,plantilla,estado,revisar,consultar}
