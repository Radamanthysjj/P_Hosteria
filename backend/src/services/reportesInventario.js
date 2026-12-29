const {excelPrint,footer}=require('./reportLayout')
const {MIN_GAP,signatureRows,signaturePosition,signatureGapExcel}=require('./signatureLayout')
// Centro de reportes de inventario: una fuente de datos, dos formatos.
// Todos los gráficos reflejan conteos de operaciones; no se suman unidades incompatibles.
const path = require('path')
const zlib = require('zlib')
const db = {query:(...args)=>require('../config/db').query(...args)}
const {leer:leerFirmas}=require('./firmasReportes')
const LOGO = path.resolve(__dirname, '../../assets/logo-hospital.png')
const SESAL=path.resolve(__dirname,'../../assets/secretaria.png')
const NAVY = '#17366B', BLUE = '#2864C5', GOLD = '#B98D28', LIGHT = '#ECF3FD', TEXT = '#1A2942'
const fmt = n => new Intl.NumberFormat('es-HN').format(Number(n || 0))
const clean = x => String(x ?? '').replace(/[\x00-\x1F]/g,' ')
const monthRe = /^\d{4}-(0[1-9]|1[0-2])$/
function periodoSolicitado(q) {
  const periodo = ['stock','mensual','trimestral'].includes(q.periodo) ? q.periodo : 'mensual'
  const mes = q.mes || new Date().toISOString().slice(0,7)
  if (!monthRe.test(mes)) { const e=new Error('Mes inválido'); e.status=400;throw e }
  const [year,m]=mes.split('-').map(Number)
  const end = new Date(Date.UTC(year,m,1))
  const start = periodo === 'trimestral' ? new Date(Date.UTC(year,m-3,1)) : new Date(Date.UTC(year,m-1,1))
  const iso = d => d.toISOString().slice(0,10)
  return {periodo,mes,desde:iso(start),hasta:iso(end),hastaInclusive:iso(new Date(end.getTime()-86400000)),periodoTexto:periodo==='stock'?'Existencias actuales':periodo==='trimestral'?'Últimos tres meses':'Mes seleccionado'}
}
function seleccionAlmacenes(q){
 const raw=q.almacen_ids??q.almacen_id;
 if(raw===undefined||raw===''&&q.almacen_ids===undefined)return [];
 if(typeof raw!=='string'&&typeof raw!=='number'){const e=new Error('Inventarios inválidos');e.status=400;throw e}
 const parts=String(raw).split(',');const ids=[...new Set(parts.map(Number))];
 if(parts.some(x=>!/^\d+$/.test(x))||ids.some(x=>!Number.isSafeInteger(x)||x<1)||ids.length>50){const e=new Error('Inventarios inválidos');e.status=400;throw e}
 return ids;
}
function tipoReporte(q,periodo){
 const valid=periodo==='stock'?['existencias','bajo','agotados']:['integral','movimientos','entradas','salidas'];
 const tipo=q.tipo||valid[0];if(!valid.includes(tipo)){const e=new Error('Tipo de reporte incompatible con el período');e.status=400;throw e}return tipo;
}
const TITULOS={existencias:'Existencias actuales',bajo:'Stock bajo',agotados:'Productos agotados',integral:'Reporte integral de inventario',movimientos:'Movimientos del período',entradas:'Entradas del período',salidas:'Salidas del período'};
async function obtenerHistorial(q){
 const {buildMovementQuery}=require('../utils/movementQuery');
 const query=buildMovementQuery(q);const [rows]=await db.query(query.select+query.from+query.order,query.params);
 const [almacenes]=await db.query('SELECT id,nombre FROM inventario_almacenes'+(q.almacen_id?' WHERE id=?':'')+' ORDER BY nombre',q.almacen_id?[Number(q.almacen_id)]:[]);
 const movimientos=rows.map(m=>({...m,articulo:m.item_nombre,unidad:m.item_unidad,almacen:m.almacen_nombre,usuario:m.usuario_nombre,fecha_tramite:m.fecha_operacion}));
 const resumen=almacenes.map(a=>({nombre:a.nombre,total:0,bajos:0,agotados:0,entradas:movimientos.filter(m=>m.almacen===a.nombre&&m.tipo==='entrada').length,salidas:movimientos.filter(m=>m.almacen===a.nombre&&m.tipo==='salida').length}));
 const tipo=q.tipo==='entrada'?'entradas':q.tipo==='salida'?'salidas':'movimientos';
 const generado=new Date().toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'});
 return {historial:true,periodo:'mensual',mes:(q.hasta||q.desde||new Date().toISOString()).slice(0,7),desde:q.desde||'Inicio',hastaInclusive:q.hasta||'Actualidad',periodoTexto:'Historial de operaciones',tipo,soloMov:true,tituloReporte:TITULOS[tipo],almacenes,resumen,articulos:[],movimientos,trend:[],estado:{normales:0,bajos:0,agotados:0},top:[],valorCocina:0,faltantes:0,generado,titulo:(q.almacen_id?almacenes.map(a=>a.nombre).join(' · '):'Todos los servicios')+(q.search?' · Búsqueda: '+q.search:'')+(q.item_id?' · Artículo '+q.item_id:'')};
}
async function obtenerDatos(q) {
  if(q.historial==='1')return obtenerHistorial(q);
  const range=periodoSolicitado(q),seleccion=seleccionAlmacenes(q),almacenId=seleccion.length===1?seleccion[0]:null;
  const tipo=tipoReporte(q,range.periodo),soloMov=['movimientos','entradas','salidas'].includes(tipo);
  const clase=q.clasificacion_cocina||'';
  if(clase&&!['perecederos','abarroteria','pendiente'].includes(clase)){const e=new Error('Clasificación inválida');e.status=400;throw e}
  if(clase&&!almacenId){const e=new Error('Selecciona Cocina para filtrar por clasificación');e.status=400;throw e}
  const ids=seleccion.length?' AND a.id IN ('+seleccion.map(()=>'?').join(',')+')':'';
  const ap=seleccion;
  const classWhere=clase==='pendiente'?' AND i.clasificacion_cocina IS NULL':clase?' AND i.clasificacion_cocina=?':''
  const classArgs=clase && clase!=='pendiente'?[clase]:[]
  const [almacenes] = await db.query(`SELECT a.id,a.nombre FROM inventario_almacenes a WHERE a.activo=1 ${ids} ORDER BY a.nombre`,ap)
  if (seleccion.length && almacenes.length!==seleccion.length) {const e=new Error('Inventario no encontrado');e.status=404;throw e}
  if (clase && !/cocina/i.test(almacenes[0].nombre)) {const e=new Error('La clasificación solo corresponde a Cocina');e.status=400;throw e}
  let [articulos] = await db.query(`SELECT i.id,i.nombre,i.unidad,i.stock_actual,i.stock_minimo,i.clasificacion_cocina,c.nombre categoria,a.nombre almacen,a.id almacen_id FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id JOIN inventario_categorias c ON c.id=i.categoria_id WHERE i.activo=1 AND a.activo=1 ${ids} ${classWhere} ORDER BY a.nombre,c.nombre,i.nombre`,[...ap,...classArgs])
  let [movimientos] = range.periodo==='stock'?[[]]:await db.query(`SELECT m.id,m.tipo,m.cantidad,DATE_FORMAT(COALESCE(m.fecha_tramite,DATE(m.fecha)),'%Y-%m-%d') fecha_tramite,m.fecha,m.num_requisicion,m.num_factura,m.referencia_recepcion,m.proveedor,m.departamento_destino,m.motivo,i.nombre articulo,i.unidad,i.clasificacion_cocina,a.nombre almacen,a.id almacen_id,u.nombre usuario FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id JOIN inventario_almacenes a ON a.id=i.almacen_id LEFT JOIN usuarios u ON u.id=m.usuario_id WHERE a.activo=1 AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=? AND COALESCE(m.fecha_tramite,DATE(m.fecha))<? ${ids} ${classWhere} ORDER BY m.fecha DESC,m.id DESC`,[range.desde,range.hasta,...ap,...classArgs])
  const meses = Array.from({length:6},(_,i)=>{
    const [y,m] = range.mes.split('-').map(Number)
    const d=new Date(Date.UTC(y,m-1-(5-i),1))
    return d.toISOString().slice(0,7)
  })
  const [tend] = range.periodo==='stock'?[[]]:await db.query(`SELECT DATE_FORMAT(COALESCE(m.fecha_tramite,DATE(m.fecha)),'%Y-%m') mes,m.tipo,COUNT(*) operaciones FROM inventario_movimientos m JOIN inventario_items i ON i.id=m.item_id JOIN inventario_almacenes a ON a.id=i.almacen_id WHERE a.activo=1 AND COALESCE(m.fecha_tramite,DATE(m.fecha))>=? AND COALESCE(m.fecha_tramite,DATE(m.fecha))<? ${ids} ${classWhere} GROUP BY mes,m.tipo`,[`${meses[0]}-01`,range.hasta,...ap,...classArgs])
  if(tipo==='bajo')articulos=articulos.filter(i=>Number(i.stock_actual)>0&&Number(i.stock_actual)<=Number(i.stock_minimo));
  if(tipo==='agotados')articulos=articulos.filter(i=>Number(i.stock_actual)<=0);
  if(tipo==='entradas'||tipo==='salidas')movimientos=movimientos.filter(m=>m.tipo===(tipo==='entradas'?'entrada':'salida'));
  const trend=meses.map(mes=>({mes,entradas:Number(tend.find(t=>t.mes===mes&&t.tipo==='entrada')?.operaciones||0),salidas:Number(tend.find(t=>t.mes===mes&&t.tipo==='salida')?.operaciones||0)}))
  const resumen=almacenes.map(a=>{
    const arr=articulos.filter(i=>i.almacen_id===a.id)
    const mov=movimientos.filter(m=>m.almacen_id===a.id)
    return {nombre:a.nombre,total:arr.length,agotados:arr.filter(i=>Number(i.stock_actual)<=0).length,bajos:arr.filter(i=>Number(i.stock_actual)>0&&Number(i.stock_actual)<=Number(i.stock_minimo)).length,entradas:mov.filter(m=>m.tipo==='entrada').length,salidas:mov.filter(m=>m.tipo==='salida').length}
  })
  const estado={agotados:resumen.reduce((n,r)=>n+r.agotados,0),bajos:resumen.reduce((n,r)=>n+r.bajos,0)}
  estado.normales=articulos.length-estado.agotados-estado.bajos
  const [costo] = soloMov||['bajo','agotados'].includes(tipo)||!almacenes.some(a=>/cocina/i.test(a.nombre))?[[]]:await db.query(`SELECT COALESCE(SUM(cc.cantidad_restante*cc.precio_unitario),0) valor FROM cocina_capas_costo cc JOIN inventario_items i ON i.id=cc.item_id JOIN inventario_almacenes a ON a.id=i.almacen_id WHERE i.activo=1 AND a.activo=1 AND LOWER(a.nombre) LIKE '%cocina%' ${ids} ${classWhere}`,[...ap,...classArgs])
  const [faltantes] = soloMov||['bajo','agotados'].includes(tipo)||!almacenes.some(a=>/cocina/i.test(a.nombre))?[[]]:await db.query(`SELECT COUNT(*) n FROM (SELECT i.id FROM inventario_items i JOIN inventario_almacenes a ON a.id=i.almacen_id LEFT JOIN cocina_capas_costo c ON c.item_id=i.id AND c.cantidad_restante>0 WHERE i.activo=1 AND a.activo=1 AND LOWER(a.nombre) LIKE '%cocina%' AND i.stock_actual>0 ${ids} ${classWhere} GROUP BY i.id,i.stock_actual HAVING COALESCE(SUM(c.cantidad_restante),0)+0.001<i.stock_actual) t`,[...ap,...classArgs])
  const top = []
  for(const m of movimientos.filter(m=>m.tipo==='salida')) {
    const k=`${m.almacen} / ${m.articulo}`
    const ex=top.find(x=>x.key===k)
    if(ex) ex.operaciones++
    else top.push({key:k,articulo:m.articulo,almacen:m.almacen,unidad:m.unidad,operaciones:1})
  }
  top.sort((a,b)=>b.operaciones-a.operaciones)
  return {...range,tipo,soloMov,tituloReporte:TITULOS[tipo],almacenes,resumen,articulos,movimientos,trend,estado,top:top.slice(0,10),valorCocina:Number(costo[0]?.valor||0),faltantes:Number(faltantes[0]?.n||0),generado:new Date().toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'}),titulo:(seleccion.length?almacenes.map(a=>a.nombre).join(' · '):'Todos los servicios')+(clase?' · '+(clase==='perecederos'?'Perecederos':clase==='abarroteria'?'Abarrotería':'Pendiente de clasificar'):'')}
}
const color=(h)=>h.replace('#','')
function crc32(buf){let c=-1;for(const v of buf){c^=v;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xEDB88320:0)}return (c^-1)>>>0}
function chunk(type,data){const t=Buffer.from(type);const n=Buffer.alloc(4);n.writeUInt32BE(data.length);const crc=Buffer.alloc(4);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([n,t,data,crc])}
const chartRows=g=>g.chart?.values||g.rows;
const hasChartData=g=>!!g.chart&&chartRows(g).some(r=>r.slice(1).some(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
function rasterChart(groups,colors=['#2864C5','#DCA342'],width=740,height=220){
  const pixels=Buffer.alloc(width*height*4,255)
  const paint=(x,y,w,h,co)=>{const rgb=color(co);const [r,g,b]=[0,2,4].map(j=>parseInt(rgb.slice(j,j+2),16));for(let yy=Math.max(0,Math.round(y));yy<Math.min(height,Math.round(y+h));yy++)for(let xx=Math.max(0,Math.round(x));xx<Math.min(width,Math.round(x+w));xx++){let o=(yy*width+xx)*4;pixels[o]=r;pixels[o+1]=g;pixels[o+2]=b;pixels[o+3]=255}}
  const max=Math.max(1,...groups.flatMap(g=>g.values));const ybase=height-22, chartHeight=height-38
  for(let t=0;t<=4;t++)paint(0,Math.round(ybase-chartHeight*t/4),width,1,'#E2E8F0')
  const spacing=width/groups.length
  groups.forEach((g,i)=>{const band=spacing*.73, bw=Math.max(5,band/g.values.length-4);g.values.forEach((v,j)=>{if(typeof v!=='number'||!Number.isFinite(v))return;const h=chartHeight*v/max;paint(spacing*i+spacing*.15+j*(bw+4),ybase-h,bw,h,colors[j%colors.length])})})
  const raw=Buffer.alloc((width*4+1)*height);for(let y=0;y<height;y++){pixels.copy(raw,y*(width*4+1)+1,y*width*4,(y+1)*width*4)}
  const hdr=Buffer.alloc(13);hdr.writeUInt32BE(width,0);hdr.writeUInt32BE(height,4);hdr[8]=8;hdr[9]=6
  return Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',hdr),chunk('IDAT',zlib.deflateSync(raw)),chunk('IEND',Buffer.alloc(0))])
}
function columnAlignment(header){const h=String(header||'').toLowerCase();if(/^(\d{4}|año|meses con datos|subtotal observado|tasa|diferencia|variación|resultado)/.test(h))return 'center';if(/valor registrado|importe|costo|precio|total \(l\)/.test(h))return 'right';if(/^(fecha|mes|tipo|cantidad|unidad|stock|mínimo|estado|artículos|normal|bajo|agotado|entradas|salidas|operaciones|artículos sin|turno|cumplimiento|total|completados|pendientes|en proceso|no realizados|programados|promedio)/.test(h))return 'center';return 'left'}
function excelStyle(cell,bg,fg='FF18345A',bold=false){cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:bg}};cell.font={name:'Aptos',size:10,bold,color:{argb:fg}};cell.alignment={vertical:'middle',wrapText:true};cell.border={bottom:{style:'hair',color:{argb:'FFD9E2F0'}}}}
// Las tres variantes comparten fuentes de datos, estilos y firmas.
function contenido(q){return ['resumen','detalle','ambos'].includes(q.contenido)?q.contenido:'ambos'}
function grupos(data){
 if(Array.isArray(data.documentGroups))return data.documentGroups.filter(g=>g.rows.length);
 const out=[],individual=data.almacenes.length===1,stock=data.periodo==='stock',soloMov=!!data.soloMov;
 const movCols=data.tipo==='entradas'?[['Entradas','entradas','#2864C5']]:data.tipo==='salidas'?[['Salidas','salidas','#B98D28']]:[['Entradas','entradas','#2864C5'],['Salidas','salidas','#B98D28']];
 const summary={title:'Resumen por servicio',head:['Servicio','Artículos','Normal','Bajo','Agotado',...(!stock?['Entradas','Salidas']:[])],widths:stock?[36,16,16,16,16]:[28,12,12,12,12,12,12],rows:data.resumen.map(x=>[x.nombre,x.total,x.total-x.bajos-x.agotados,x.bajos,x.agotados,...(!stock?[x.entradas,x.salidas]:[])])};
 if(data.contenido!=='detalle')out.push(soloMov?{title:'Resumen por servicio',head:['Servicio',...movCols.map(c=>c[0])],widths:[50,...movCols.map(()=>25)],rows:data.resumen.map(x=>[x.nombre,...movCols.map(c=>x[c[1]])])}:summary);
 if(data.graficas!==false){
  const st={title:'Disponibilidad actual · artículos',head:['Servicio','Normal','Bajo','Agotado'],widths:[40,20,20,20],rows:data.resumen.map(x=>[x.nombre,x.total-x.bajos-x.agotados,x.bajos,x.agotados]),chart:{labels:['Normal','Bajo','Agotado'],colors:['#267653','#A76C11','#BA3737']}};
  if(!soloMov&&st.rows.some(r=>r.slice(1).some(v=>v>0)))out.push({...st,chartOnly:data.contenido!=='detalle'});
  if(!stock){const mov={title:'Operaciones del período',head:['Servicio',...movCols.map(c=>c[0])],widths:[40,...movCols.map(()=>30)],rows:data.resumen.map(x=>[x.nombre,...movCols.map(c=>x[c[1]])]),chart:{labels:movCols.map(c=>c[0]),colors:movCols.map(c=>c[2])}};if(mov.rows.some(r=>r.slice(1).some(v=>v>0)))out.push({...mov,chartOnly:data.contenido!=='detalle'})}
 }
 if(data.contenido!=='detalle'&&!stock&&!data.historial)out.push({title:'Tendencia · operaciones (6 meses)',head:['Mes',...movCols.map(c=>c[0])],widths:[40,...movCols.map(()=>30)],rows:data.trend.map(x=>[x.mes,...movCols.map(c=>x[c[1]])]),chart:{labels:movCols.map(c=>c[0]),colors:movCols.map(c=>c[2])}});
 if(data.contenido!=='detalle'&&!soloMov&&!['bajo','agotados'].includes(data.tipo)&&data.almacenes.some(a=>/cocina/i.test(a.nombre)))out.push({title:'Valoración PEPS actual · Cocina',head:['Valor registrado (L)','Artículos sin cobertura completa'],widths:[50,50],rows:[[data.valorCocina.toFixed(2),data.faltantes]]});
 if(data.contenido!=='resumen'){
 for(const a of data.almacenes){const items=data.articulos.filter(x=>x.almacen===a.nombre),movs=data.movimientos.filter(x=>x.almacen===a.nombre&&(!['entradas','salidas'].includes(data.tipo)||x.tipo===(data.tipo==='entradas'?'entrada':'salida'))),cocina=/cocina/i.test(a.nombre);
 const suffix=individual?'':' · '+a.nombre;
 if(!soloMov)out.push({title:(['bajo','agotados'].includes(data.tipo)?TITULOS[data.tipo]:'Existencias actuales')+suffix,detail:true,head:['Artículo','Categoría',...(cocina?['Clasificación']:[]),'Unidad','Stock','Mínimo','Estado'],widths:[28,20,...(cocina?[15]:[]),10,10,10,12],rows:items.map(x=>[x.nombre,x.categoria,...(cocina?[x.clasificacion_cocina||'Pendiente']:[]),x.unidad,Number(x.stock_actual),Number(x.stock_minimo),Number(x.stock_actual)<=0?'Agotado':Number(x.stock_actual)<=Number(x.stock_minimo)?'Bajo':'Normal'])});
 if(!stock)out.push({title:((['entradas','salidas'].includes(data.tipo)?TITULOS[data.tipo]:'Movimientos del período'))+suffix,detail:true,head:['Fecha','Artículo','Tipo','Cantidad','Unidad','Factura / ref.','Proveedor / destino','Registró'],widths:[13,22,10,9,9,12,17,15],rows:movs.map(x=>[String(x.fecha_tramite||x.fecha||'').slice(0,10),x.articulo,x.tipo,Number(x.cantidad),x.unidad,x.num_factura||x.referencia_recepcion||x.num_requisicion||'',x.tipo==='salida'?(x.departamento_destino||''):(x.proveedor||''),x.usuario||''])});
 }}
 return out.filter(g=>g.rows.length)
}
function excelFirmas(sh,firmas,wb){
 if(!firmas.length)return;
 const n=sh.columnCount, groups=[];
 // Two per row on narrower worksheets; leave a clear central gutter when possible.
 for(let i=0;i<firmas.length;i+=2)groups.push(firmas.slice(i,i+2));
 const widths=sh.columns.map(c=>c.width||10);
 const layout=groups.map(row=>row.map((f,j)=>{
  const mid=Math.floor(n/2),lo=row.length===1?Math.max(1,Math.floor(n/4)+1):j?mid+1:1;
  const hi=row.length===1?Math.min(n,n-Math.floor(n/4)):j?n:Math.max(1,mid-(n>=5?1:0));
  const width=widths.slice(lo-1,hi).reduce((a,b)=>a+b,0);
  const lines=[f.nombre,f.tipo,f.cargo].filter(Boolean).reduce((sum,t)=>sum+Math.max(1,Math.ceil(t.length/Math.max(10,width-3))),0);
  return {f,lo,hi,height:Math.max(44,lines*14+10)};
 }));
 const heights=layout.map(row=>Math.max(...row.map(x=>x.height)));
 const blockHeight=heights.reduce((a,h,i)=>a+h+(layout[i].some(x=>x.f.png)?51:33),0);
 const contentHeight=Array.from({length:sh.rowCount},(_,i)=>sh.getRow(i+1).height||15).reduce((a,b)=>a+b,0);
 // Letter print area, conservative unscaled estimate. Excel's actual printer scaling may vary.
 const pageHeight=(n>5?612:792)-100;
 const gap=signatureGapExcel(contentHeight,blockHeight,pageHeight);
 let r=sh.rowCount+1;
 // Excel row heights have a finite upper bound; split spacer if needed.
 let remaining=gap;while(remaining>0){const h=Math.min(remaining,180);sh.getRow(r++).height=h;remaining-=h;}
 layout.forEach((row,i)=>{
  sh.getRow(r++).height=row.some(x=>x.f.png)?48:30; // handwriting area
  row.forEach(({f,lo,hi})=>{if(f.png){const buf=Buffer.from(f.png,'base64'),image=wb.addImage({buffer:buf,extension:'png'});const pixels=widths.slice(lo-1,hi).reduce((a,b)=>a+b*7,0),scale=Math.min(1,(pixels-12)/buf.readUInt32BE(16),54/buf.readUInt32BE(20));const iw=buf.readUInt32BE(16)*scale,ih=buf.readUInt32BE(20)*scale;let left=(pixels-iw)/2,col=lo-1;while(col<hi-1&&left>widths[col]*7){left-=widths[col]*7;col++}sh.addImage(image,{tl:{col:col+left/(widths[col]*7),row:r-2+(64-ih)/128},ext:{width:iw,height:ih},editAs:'oneCell'})}});
  row.forEach(({f,lo,hi})=>{
   if(lo!==hi)sh.mergeCells(r,lo,r,hi);
   const cell=sh.getCell(r,lo);cell.value=[f.nombre,f.tipo,f.cargo].filter(Boolean).join('\n');
   cell.font={name:'Aptos',size:10,color:{argb:'FF243B53'}};cell.alignment={horizontal:'center',vertical:'top',wrapText:true};
   cell.border={top:{style:'thin',color:{argb:'FF64748B'}}};
  });
  sh.getRow(r++).height=heights[i];if(i<layout.length-1)sh.getRow(r++).height=3;
 });
}
async function excel(data,res){
 const ExcelJS=require('exceljs'),wb=new ExcelJS.Workbook(),nativeCharts=[];wb.creator='Hospital San Lorenzo';const logo=wb.addImage({filename:LOGO,extension:'png'});const sesal=wb.addImage({filename:SESAL,extension:'png'});const all=grupos(data);let last;
 const groups=all.length?all:[{title:'Sin registros',head:['Estado','Detalle','Referencia'],widths:[25,50,25],rows:[['Sin registros','No hay información para los filtros seleccionados',data.mes]]}];
 // Una hoja de resumen, hojas de detalle solo cuando aportan registros.
 const blocks=[];const compacto=!data.documentGroups&&data.almacenes.length===1&&data.periodo==='stock'&&data.articulos.length<=10;if(compacto)blocks.push(groups);else for(const g of groups){const detail=g.detail;if(detail||!blocks.length)blocks.push([g]);else if(!blocks[0][0].detail)blocks[0].push(g);else blocks.push([g])}
 for(const block of blocks){let name=block[0].title==='Resumen por servicio'?'Resumen':block[0].title.replace('Existencias actuales','Stock').replace('Movimientos del período','Movimientos').replace(/[\\/?*:\[\]]/g,'-').slice(0,31);let baseName=name,seq=2;while(wb.getWorksheet(name))name=baseName.slice(0,27)+' '+seq++;const sh=wb.addWorksheet(name);last=sh;const n=Math.max(5,...block.map(g=>g.head.length));sh.columns=Array.from({length:n},(_,i)=>({width:n>7?(i===1?27:i===0?15:13):(i===1?24:i===0?25:15)}));sh.views=[{showGridLines:false,state:'frozen',ySplit:6}];sh.addImage(logo,{tl:{col:.12,row:.15},ext:{width:43,height:46}});if(n>=5){sh.addImage(sesal,{tl:{col:n-1+.04,row:.15},ext:{width:90,height:36}})}sh.mergeCells(1,2,2,n>=5?n-1:n);let t=sh.getCell(1,2);t.value='HOSPITAL SAN LORENZO · SECRETARÍA DE SALUD\nDEPARTAMENTO DE HOSTERÍA';t.font={name:'Aptos',bold:true,size:14,color:{argb:'FF243B53'}};t.alignment={horizontal:'center',vertical:'middle',wrapText:true};sh.getRow(1).height=23;sh.getRow(2).height=24;sh.mergeCells(3,1,3,n);sh.getCell(3,1).value=(data.tituloReporte||name).toUpperCase();excelStyle(sh.getCell(3,1),'FFFFFFFF','FF243B53',true);sh.getCell(3,1).font={name:'Aptos',size:14,bold:true,color:{argb:'FF243B53'}};sh.getCell(3,1).alignment={horizontal:'center',vertical:'middle',wrapText:true};for(let col=1;col<=n;col++)sh.getCell(2,col).border={bottom:{style:'medium',color:{argb:'FFB49A60'}}};sh.getRow(3).height=30;sh.mergeCells(4,1,4,n);sh.getCell(4,1).value=(data.subtituloDocumento||`${data.titulo} · ${data.periodoTexto}${data.periodo==='stock'?' · '+data.generado:' · '+data.desde+' a '+data.hastaInclusive}`);excelStyle(sh.getCell(4,1),'FFF1F5F9');sh.getCell(4,1).alignment={horizontal:'center',vertical:'middle',wrapText:true};sh.getRow(4).height=30;
 let r=5;for(const g of block){sh.mergeCells(r,1,r,n);sh.getCell(r,1).value=g.title;excelStyle(sh.getCell(r,1),'FFE9EDF2','FF243B53',true);sh.getRow(r++).height=22;sh.getRow(r).values=g.head;sh.getRow(r).eachCell((c,i)=>{excelStyle(c,'FF243B53','FFFFFFFF',true);c.alignment={horizontal:columnAlignment(g.head[i-1]),vertical:'middle',wrapText:true}});sh.getRow(r++).height=26;const firstDataRow=r;for(const row of g.rows){sh.getRow(r).values=row;let lines=1;sh.getRow(r).eachCell((c,i)=>{excelStyle(c,r%2?'FFF1F5F9':'FFFFFFFF');if(typeof c.value==='number'){c.numFmt='#,##0.##;[Red](#,##0.##)';c.alignment={horizontal:columnAlignment(g.head[i-1]),vertical:'middle'}}else {c.alignment={horizontal:columnAlignment(g.head[i-1]),vertical:'middle',wrapText:true};lines=Math.max(lines,Math.ceil(String(c.value||'').length/Math.max(9,sh.getColumn(i).width-3)))}});sh.getRow(r++).height=Math.min(160,Math.max(19,lines*15+5))}if(data.graficas&&hasChartData(g)){const values=chartRows(g),same=values.length===g.rows.length&&values.every((row,i)=>String(row[0])===String(g.rows[i][0])&&row.length===g.chart.labels.length+1);if(!same)throw Error('Los datos de la gráfica no coinciden con su tabla');for(let i=0;i<values.length;i++)for(let j=1;j<values[i].length;j++){const v=values[i][j];if(typeof v==='number'&&Number.isFinite(v))sh.getCell(firstDataRow+i,j+1).value=v;else sh.getCell(firstDataRow+i,j+1).value=null;}const width=Math.min(560,sh.columns.reduce((a,c)=>a+(c.width||10)*7,0)-22),height=g.chart.kind==='horizontal'?Math.min(360,120+values.length*22):g.chart.labels.length>5?255:215;nativeCharts.push({sheet:sh.name,sheetIndex:wb.worksheets.length,title:g.title,kind:g.chart.kind||'bars',ratio:g.chart.ratio,labels:g.chart.labels,colors:g.chart.colors,rows:values,first:firstDataRow,anchor:r,width,height});const reserveRows=Math.ceil(height/21.33)+1;for(let k=0;k<reserveRows;k++)sh.getRow(r+k).height=16;r+=reserveRows;sh.mergeCells(r,1,r,n);const key=sh.getCell(r++,1);key.value='Gráfica editable vinculada a esta tabla · Celdas vacías: sin datos';key.font={name:'Aptos',size:9,color:{argb:'FF334155'}};key.alignment={wrapText:true};sh.getRow(r-1).height=24}r++}
 if(block.length===1&&block[0].detail)sh.autoFilter={from:{row:6,column:1},to:{row:6,column:block[0].head.length}};
 }
 excelFirmas(last,data.firmas,wb);for(const sh of wb.worksheets)excelPrint(sh,{headerRow:sh.autoFilter?6:undefined,orientation:sh.columnCount>5?'landscape':'portrait'});
 res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');res.setHeader('Content-Disposition',`attachment; filename="HSL_${data.nombreArchivo||(data.documentGroups?'cumplimiento_limpieza':'reporte_inventario')}_${data.mes}.xlsx"`);if(nativeCharts.length){const bytes=await require('./nativeExcelChart').attachCharts(await wb.xlsx.writeBuffer(),nativeCharts);res.end(bytes)}else{await wb.xlsx.write(res);res.end()}
}
function pdf(data,res){
 const PDF=require('pdfkit');const all=grupos(data);const wide=all.some(g=>g.head.length>6);const doc=new PDF({size:'LETTER',layout:wide?'landscape':'portrait',margin:38,bufferPages:true});const W=doc.page.width,H=doc.page.height,M=38,full=W-2*M,limit=H-48;
 res.setHeader('Content-Type','application/pdf');res.setHeader('Content-Disposition',`attachment; filename="HSL_${data.nombreArchivo||(data.documentGroups?'cumplimiento_limpieza':'reporte_inventario')}_${data.mes}.pdf"`);doc.on('error',e=>res.destroy(e));doc.pipe(res);
 function head(){doc.image(LOGO,M,22,{fit:[54,45]});doc.image(SESAL,W-M-112,23,{fit:[112,44],align:'right'});doc.font('Helvetica-Bold').fontSize(13).fillColor('#243B53').text('HOSPITAL SAN LORENZO',M+70,24,{width:full-190});doc.font('Helvetica').fontSize(9).text('Secretaría de Salud · Departamento de Hostería',M+70,41,{width:full-190});doc.moveTo(M,78).lineTo(W-M,78).strokeColor('#B49A60').stroke();doc.font('Helvetica-Bold').fontSize(14).fillColor('#243B53').text(data.tituloReporte||'Reporte de inventario',M,90,{width:full,align:'center'});doc.font('Helvetica').fontSize(9.5).fillColor(TEXT).text((data.subtituloDocumento||`${data.titulo} · ${data.periodoTexto}${data.periodo==='stock'?' · '+data.generado:' · '+data.desde+' a '+data.hastaInclusive}`),M,doc.y+5,{width:full,align:'center'});doc.y=Math.max(130,doc.y+10)}
 let bodyTop=130;const ensure=h=>{if(doc.y+h>limit){doc.addPage();head()}};
 const sigRows=signatureRows(data.firmas);
 const sigWidth=row=>row.length===1?full*.55:full/row.length;
 const sigHeight=row=>Math.max(70,...row.map(f=>doc.font('Helvetica').fontSize(9).heightOfString([f.nombre,f.tipo,f.cargo].filter(Boolean).join('\n'),{width:sigWidth(row)-36})+43));
 const sigTotal=sigRows.reduce((n,row)=>n+sigHeight(row),0);
 const reserve=sigTotal?MIN_GAP+sigTotal:0;
 function line(s){doc.font('Helvetica').fontSize(9).fillColor(TEXT).text(s,M,doc.y,{width:full});doc.y+=5}
 head();bodyTop=doc.y;if(!all.length)line('No hay registros para los filtros seleccionados.');
 for(const [gi,g] of all.entries()){const final=gi===all.length-1;const hasChart=data.graficas&&hasChartData(g);const cols=g.widths.map(x=>full*x/g.widths.reduce((a,b)=>a+b,0));const fsize=g.head.length>7?8.3:9.3;
 const height=(row,bold=false)=>{doc.font(bold?'Helvetica-Bold':'Helvetica').fontSize(fsize);return Math.max(21,...row.map((v,i)=>doc.heightOfString(clean(v),{width:cols[i]-8})+8))};
 const draw=(row,y,h,heading=false,shade=false)=>{doc.rect(M,y,full,h).fill(heading?'#243B53':shade?'#F5F7FA':'#FFFFFF');let x=M;row.forEach((v,i)=>{doc.font(heading?'Helvetica-Bold':'Helvetica').fontSize(fsize).fillColor(heading?'#FFFFFF':TEXT).text(clean(v),x+4,y+4,{width:cols[i]-8,align:columnAlignment(g.head[i]),height:h-6});x+=cols[i]});doc.y=y+h};
 const hh=height(g.head,true);const start=()=>{doc.font('Helvetica-Bold').fontSize(11).fillColor('#243B53').text(g.title,M,doc.y,{width:full});doc.y+=5;draw(g.head,doc.y,hh,true)};
 if(g.chartOnly&&data.graficas){ensure(final&&hasChart&&bodyTop+140+reserve<=limit?140+reserve:140);doc.font('Helvetica-Bold').fontSize(11).fillColor('#243B53').text(g.title,M,doc.y,{width:full});doc.y+=5}else{const first=24+hh+height(g.rows[0]);const firstTail=final&&!hasChart&&g.rows.length===1?reserve+8:0;ensure(first+((bodyTop+first+firstTail<=limit)?firstTail:0));start();g.rows.forEach((row,i)=>{const h=height(row);const tail=final&&!hasChart&&i===g.rows.length-1?reserve+8:0;if(doc.y+h>limit||(tail&&doc.y+h+tail>limit&&bodyTop+24+hh+h+tail<=limit)){doc.addPage();head();start()}draw(row,doc.y,h,false,i%2===0)});doc.y+=8;}
 if(hasChart&&['stacked','horizontal','bars'].includes(g.chart.kind)){const h=require('./historicoChart').advancedHeight(chartRows(g),g.chart);ensure(final&&bodyTop+h+reserve<=limit?h+reserve:h);const top=doc.y;doc.y=top+require('./historicoChart').drawAdvancedPDF(doc,chartRows(g),g.chart,M,top,full)+6;}else if(hasChart&&g.chart.kind==='line'){const h=166;ensure(final&&bodyTop+h+reserve<=limit?h+reserve:h);const top=doc.y;doc.y=top+require('./historicoChart').drawPDF(doc,chartRows(g),g.chart,M,top,full)+6;}else if(hasChart){ensure(final&&bodyTop+122+reserve<=limit?122+reserve:122);const y=doc.y,max=Math.max(1,...g.rows.flatMap(x=>x.slice(1))),space=full/g.rows.length;g.rows.forEach((x,i)=>{const vals=x.slice(1),bw=Math.min(18,(space-10)/(vals.length+1)),bx=M+i*space+(space-vals.length*(bw+2))/2;vals.forEach((v,j)=>{const h=60*v/max;if(h)doc.rect(bx+j*(bw+2),y+66-h,bw,h).fill(g.chart.colors[j]);doc.font('Helvetica').fontSize(8).fillColor(TEXT).text(String(v),bx+j*(bw+2)-3,y+65-h-11,{width:bw+6,align:'center',lineBreak:false})});doc.font('Helvetica').fontSize(8).fillColor(TEXT).text(clean(x[0]),M+i*space+2,y+70,{width:space-4,align:'center',height:22})});const ly=y+96;let lx=M;g.chart.labels.forEach((label,i)=>{doc.rect(lx,ly,8,8).fill(g.chart.colors[i]);doc.font('Helvetica').fontSize(8).fillColor(TEXT).text(label,lx+12,ly,{lineBreak:false});lx+=doc.widthOfString(label)+32});doc.y=y+115;}

 }
 if(sigRows.length){
  let placement=signaturePosition(doc.y,limit,sigTotal);
  if(!placement.fits){doc.addPage();head();placement=signaturePosition(doc.y,limit,sigTotal);}
  // Each row is kept intact, centered, with generous signing space.
  doc.y=placement.fits?placement.start:doc.y+MIN_GAP;
  for(const row of sigRows){
   const h=sigHeight(row);if(doc.y+h>limit){doc.addPage();head();doc.y+=MIN_GAP;}
   const y=doc.y,w=sigWidth(row),offset=(full-row.length*w)/2;
   row.forEach((f,i)=>{
    const x=M+offset+i*w+18;
    if(f.png)doc.image(Buffer.from(f.png,'base64'),x,y+1,{fit:[w-36,29],align:'center',valign:'center'});
    doc.moveTo(x,y+32).lineTo(x+w-36,y+32).lineWidth(.7).strokeColor('#64748B').stroke();
    doc.font('Helvetica').fontSize(9).fillColor(TEXT).text([f.nombre,f.tipo,f.cargo].filter(Boolean).join('\n'),x,y+38,{width:w-36,align:'center'});
   });doc.y=y+h;
  }
 }
 const pages=doc.bufferedPageRange();for(let i=0;i<pages.count;i++){doc.switchToPage(i);footer(doc,()=>{doc.moveTo(M,H-34).lineTo(W-M,H-34).strokeColor('#B49A60').stroke();doc.font('Helvetica').fontSize(8).fillColor(TEXT).text('HSL Hostería · '+data.generado,M,H-24,{width:full-110,lineBreak:false});doc.text(`Página ${i+1} de ${pages.count}`,W-M-105,H-24,{width:105,align:'right',lineBreak:false})})}doc.end()
}
async function resumen(req,res){try{const d=await obtenerDatos(req.query);res.json({almacenes:d.resumen.map(x=>({...x,productos:x.total})),tendencia:d.trend,estado:d.estado,periodo:d.periodo,mes:d.mes})}catch(e){res.status(e.status||500).json({error:e.status?e.message:'No se pudo consultar el resumen'})}}
async function descargar(req,res,kind){try{const data=await obtenerDatos(req.query);data.contenido=contenido(req.query);data.graficas=req.query.graficas!=='0';const config=await leerFirmas(db,data.almacenes.length===1?Number(data.almacenes[0].id):0,data.periodo);data.firmas=config.firmas.filter(f=>f.activo);data.firmasVersion=config.version;if(kind==='excel')await excel(data,res);else pdf(data,res)}catch(e){console.error('REPORTE INVENTARIO:',e.stack||e.message);if(!res.headersSent)res.status(e.status||500).json({error:e.status?e.message:'No se pudo generar el reporte'});else res.destroy()}}
module.exports={columnAlignment,tipoReporte,seleccionAlmacenes,obtenerDatos,periodoSolicitado,grupos,contenido,resumen,reporteExcel:(req,res)=>descargar(req,res,'excel'),reportePDF:(req,res)=>descargar(req,res,'pdf')}

// Signed exports only through POST with password confirmation. Audit the actual output digest before delivery.
async function firmado(req,res,kind){try{const q=req.body?.consulta||{};const data=await obtenerDatos(q);data.contenido=contenido(q);data.graficas=String(q.graficas)!=='0';const config=await leerFirmas(db,data.almacenes.length===1?Number(data.almacenes[0].id):0,data.periodo);data.firmas=config.firmas.filter(f=>f.activo);data.firmasVersion=config.version;const version=await require('./firmasPersonales').aplicar(req,data);const {Writable}=require('node:stream');const chunks=[],headers={};let size=0;const out=new Writable({write(c,enc,cb){size+=c.length;if(size>30*1024*1024)return cb(Error('Documento firmado demasiado grande'));chunks.push(Buffer.from(c));cb()}});out.setHeader=(k,v)=>{headers[k]=v};const done=require('node:stream/promises').finished(out);const render=Promise.resolve().then(()=>kind==='excel'?excel(data,out):pdf(data,out));await Promise.all([render,done]);const file=Buffer.concat(chunks),hash=require('node:crypto').createHash('sha256').update(file).digest('hex');await db.query('INSERT INTO auditoria (usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',[req.user.id,req.user.nombre,'FIRMAR_REPORTE_PROPIO','Reportes',`Formato ${kind}; firma ${version}; configuración ${config.version||'predeterminada'}; SHA-256 ${hash}`,req.ip]);for(const [k,v] of Object.entries(headers))res.setHeader(k,v);res.setHeader('Cache-Control','no-store');res.send(file)}catch(e){console.error('Firma de reporte:',e.message);if(!res.headersSent)res.status(e.status||500).json({error:e.status?e.message:'No se pudo generar el reporte firmado'})}}
module.exports.firmadoPDF=(req,res)=>firmado(req,res,'pdf');module.exports.firmadoExcel=(req,res)=>firmado(req,res,'excel');

module.exports.renderPDF=pdf;module.exports.renderExcel=excel;
