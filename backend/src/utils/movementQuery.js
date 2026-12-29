function buildMovementQuery(q={}){
 const bad=msg=>{const e=new Error(msg);e.status=400;throw e};
 const integer=(v,min,max)=>typeof v!=='object'&&/^\d+$/.test(String(v))&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
 const {desde,hasta,tipo,almacen_id,item_id,search}=q;
 if((desde&&!date(desde))||(hasta&&!date(hasta))||(desde&&hasta&&desde>hasta))bad('Rango de fechas inválido');
 if(tipo&&!['todos','entrada','salida'].includes(tipo))bad('Tipo de movimiento inválido');
 const params=[],where=[];const add=(clause,v)=>{where.push(clause);params.push(v)};
 for(const [v,col] of [[almacen_id,'i.almacen_id'],[item_id,'m.item_id']])if(v){if(!integer(v,1,2147483647))bad('Identificador inválido');add(col+' = ?',Number(v))}
 if(desde)add('COALESCE(m.fecha_tramite,DATE(m.fecha)) >= ?',desde);
 if(hasta)add('COALESCE(m.fecha_tramite,DATE(m.fecha)) <= ?',hasta);
 if(tipo&&tipo!=='todos')add('m.tipo = ?',tipo);
 if(search){if(typeof search!=='string'||search.length>200)bad('Búsqueda inválida');const columns=['i.nombre','u.nombre','m.motivo','c.nombre','m.num_requisicion','m.proveedor','m.num_factura','m.departamento_destino','m.referencia_recepcion'];where.push('('+columns.map(c=>c+' LIKE ?').join(' OR ')+')');params.push(...columns.map(()=>'%'+search.trim()+'%'))}
 const paginated=q.pagina!==undefined;
 if(paginated&&!integer(q.pagina,1,10000000))bad('Página inválida');
 if(q.tamano!==undefined&&!integer(q.tamano,1,100))bad('Tamaño de página inválido');
 const page=paginated?Number(q.pagina):1,size=Number(q.tamano||50);
 return {paginated,page,size,offset:(page-1)*size,params,select:"SELECT m.*, DATE_FORMAT(COALESCE(m.fecha_tramite,DATE(m.fecha)), '%Y-%m-%d') AS fecha_operacion, u.nombre AS usuario_nombre, i.nombre AS item_nombre, i.unidad AS item_unidad, c.nombre AS categoria_nombre, a.nombre AS almacen_nombre ",from:'FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id LEFT JOIN usuarios u ON u.id=m.usuario_id LEFT JOIN inventario_categorias c ON c.id=i.categoria_id JOIN inventario_almacenes a ON a.id=i.almacen_id WHERE '+(where.length?where.join(' AND '):'1=1'),order:' ORDER BY COALESCE(m.fecha_tramite,DATE(m.fecha)) DESC,m.fecha DESC,m.id DESC'};
}
module.exports={buildMovementQuery};
