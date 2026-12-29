const ExcelJS=require('exceljs')
const db=require('../config/db')
const limpiar=v=>String(v??'').trim().replace(/\s+/g,' ')
const texto=v=>typeof v==='object'&&v!==null?(v.text??v.result??''):v
async function obtenerLineas(bytes){
  const libro=new ExcelJS.Workbook()
  await libro.xlsx.load(bytes)
  const sheet=libro.worksheets[0]
  if(!sheet)throw Error('Excel sin hojas')
  let header=0,desc=0,precio=0,unidad=0
  sheet.eachRow({includeEmpty:false},(row,n)=>{
    if(header)return
    row.eachCell({includeEmpty:false},(cell,col)=>{
      const value=limpiar(texto(cell.value)).toLowerCase()
      if(value.includes('descripci')&&value.includes('art'))desc=col
      if(value.includes('precio'))precio=col
      if(value.includes('unidad de medida'))unidad=col
    })
    if(desc&&precio&&unidad)header=n
  })
  if(!header)throw Error('No se encontraron las columnas descripción, precio y unidad de medida')
  const result=[]
  for(let n=header+1;n<=sheet.rowCount;n++){
    const row=sheet.getRow(n)
    const nombre=limpiar(texto(row.getCell(desc).value))
    const uni=limpiar(texto(row.getCell(unidad).value))
    const p=Number(texto(row.getCell(precio).value))
    if(!nombre||!uni||!Number.isFinite(p)||p<0)continue
    if(nombre.length>150||uni.length>50)throw Error(`Fila ${n}: descripción o unidad demasiado larga`)
    result.push({nombre,unidad:uni,precio:p})
  }
  if(!result.length)throw Error('La plantilla no contiene productos válidos')
  if(result.length>1500)throw Error('Se permiten máximo 1500 productos')
  return result
}
exports.importar=async(req,res)=>{
  if(!req.file)return res.status(400).json({error:'Adjunte el Excel de inventario'})
  let items
  try{items=await obtenerLineas(req.file.buffer)}catch(e){return res.status(400).json({error:e.message})}
  if(req.body.confirmar!=='si')return res.json({vista_previa:items.slice(0,20),total:items.length,requiere_confirmacion:true})
  const cx=await db.getConnection()
  try{
    await cx.beginTransaction()
    const [[cat]]=await cx.query("SELECT id FROM inventario_categorias WHERE almacen_id=2 AND tipo='producto' AND activo=1 ORDER BY (nombre='Alimentos y víveres') DESC,id LIMIT 1")
    if(!cat)throw Error('Primero debe existir una categoría activa de alimentos de Cocina')
    let creados=0,omitidos=0
    for(const p of items){
      const [[prev]]=await cx.query('SELECT id FROM inventario_items WHERE almacen_id=2 AND LOWER(TRIM(nombre))=LOWER(?) AND LOWER(TRIM(unidad))=LOWER(?) LIMIT 1',[p.nombre,p.unidad])
      if(prev){omitidos++;continue}
      await cx.query('INSERT INTO inventario_items(almacen_id,categoria_id,nombre,unidad,precio_actual,stock_actual,stock_minimo) VALUES (2,?,?,?,?,0,0)',[cat.id,p.nombre,p.unidad,p.precio])
      creados++
    }
    await cx.query('INSERT INTO auditoria(usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',[req.user.id,req.user.nombre,'IMPORTAR_CATALOGO_COCINA','Inventario',`Creados ${creados}; duplicados omitidos ${omitidos}`,req.ip||null])
    await cx.commit();res.json({ok:true,creados,omitidos})
  }catch(e){await cx.rollback();res.status(400).json({error:e.message})}finally{cx.release()}
}
