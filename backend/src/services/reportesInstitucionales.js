// Read-only institutional reporting. No operational mutations, no new tables.
const definitions={
 cocina:{title:'Solicitudes de pedido de Cocina',permission:'pedidos_cocina'},
 lavanderia:{title:'Producción de Lavandería',permission:'operaciones_servicio'},
 sastreria:{title:'Trabajos de Sastrería',permission:'operaciones_servicio'},
 asistencia:{title:'Registro de asistencia',permission:'asistencia'},
 ausentismo:{title:'Registros de ausentismo',permission:'ausentismo'},
 roles:{title:'Roles mensuales importados',permission:'roles_excel'}
};
const MAX=5000;
const fail=(status,message)=>Object.assign(new Error(message),{status});
const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function date(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s}
function filters(type,q){
 if(!own(definitions,type))throw fail(400,'Reporte no disponible');
 if(type==='roles'){
  if(!['cocina','lavanderia','limpieza'].includes(q.servicio)||typeof q.periodo!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(q.periodo)||q.version&&(!/^\d{1,9}$/.test(String(q.version))||Number(q.version)<1))throw fail(400,'Servicio, período o versión inválidos');
  return {servicio:q.servicio,periodo:q.periodo,version:q.version?String(q.version):''};
 }
 if(!date(q.desde)||!date(q.hasta)||q.desde>q.hasta||(Date.parse(q.hasta)-Date.parse(q.desde))/86400000>365)throw fail(400,'Selecciona un rango válido de hasta 366 días');
 const departamento=typeof q.departamento==='string'?q.departamento.trim():'';if(departamento.length>140||q.departamento!=null&&typeof q.departamento!=='string')throw fail(400,'Departamento inválido');
 return {desde:q.desde,hasta:q.hasta,departamento};
}
function limit(rows){if(rows.length>MAX)throw fail(400,'El reporte supera 5,000 registros. Reduce el período o aplica un filtro.');return rows}
const label=s=>String(s??'').replace(/_/g,' ');
function group(title,head,widths,rows,extra={}){return {title,head,widths,rows,...extra}}
function counts(rows,key){const m=new Map();for(const r of rows){const k=label(r[key])||'Sin especificar';m.set(k,(m.get(k)||0)+1)}return [...m].sort((a,b)=>a[0].localeCompare(b[0],'es'))}
function documentGroups(type,rows,q){
 let detail,summary;
 if(type==='lavanderia'||type==='sastreria'){
  const totals=new Map();for(const r of rows){const k=JSON.stringify([label(r.tipo),r.unidad]);const x=totals.get(k)||[label(r.tipo),r.unidad,0,0];x[2]++;x[3]+=Number(r.cantidad);totals.set(k,x)}
  summary=group('Totales por operación y unidad',['Operación','Unidad','Registros','Cantidad'],[36,20,20,24],[...totals.values()].map(r=>[...r.slice(0,3),Math.round(r[3]*100)/100]));
  detail=group('Detalle de producción',['Fecha','Departamento','Operación','Descripción','Cantidad','Unidad','Responsable'],[12,19,16,24,9,8,12],rows.map(r=>[r.fecha,r.departamento,label(r.tipo),r.descripcion,Number(r.cantidad),r.unidad,r.responsable]),{detail:true});
 }else if(type==='cocina'){
  summary=group('Solicitudes por estado',['Estado','Registros'],[65,35],counts(rows,'estado'));
  detail=group('Detalle de solicitudes · costo estimado',['Fecha','Pedido','Estado','Objeto de gasto','Artículos','Total (L)'],[17,21,20,16,12,14],rows.map(r=>[r.fecha,r.numero,label(r.estado),r.objeto_gasto,Number(r.productos),Number(r.total)]),{detail:true});
 }else if(type==='asistencia'){
  summary=group('Marcas registradas por estado',['Estado','Registros'],[65,35],counts(rows,'estado'));
  detail=group('Detalle de asistencia',['Fecha','Empleado','Sede','Turno','Estado'],[18,34,23,10,15],rows.map(r=>[r.fecha,r.personal_nombre,r.sede_nombre,r.turno,label(r.estado)]),{detail:true});
 }else if(type==='ausentismo'){
  summary=group('Incidencias por tipo',['Tipo','Registros'],[65,35],counts(rows,'tipo'));
  detail=group('Incidencias que coinciden con el período · días del registro completo',['Empleado','Tipo','Inicio','Fin','Días hábiles','Estado'],[28,20,14,14,12,12],rows.map(r=>[r.personal_nombre,label(r.tipo),r.inicio,r.fin,Number(r.dias_habiles),label(r.estado)]),{detail:true});
 }else{
  summary=group('Códigos del rol (no equivalen a asistencia)',['Código','Registros'],[65,35],counts(rows,'codigo'));
  detail=group('Detalle del rol importado',['Empleado','Fecha','Código'],[55,25,20],rows.map(r=>[r.nombre_actual,r.fecha,r.codigo]),{detail:true});
 }
 const chart=group('Distribución de registros',['Categoría','Registros'],[65,35],counts(rows,type==='roles'?'codigo':type==='ausentismo'||type==='lavanderia'||type==='sastreria'?'tipo':'estado'),{chart:{labels:['Registros'],colors:['#2864C5'],kind:'horizontal'}});
 return [...(q.contenido==='detalle'?[]:[summary]),...(String(q.graficas)!=='0'&&chart.rows.length?[chart]:[]),...(q.contenido==='resumen'?[]:[detail])];
}
async function getData(type,q,user,deps={}){
 const f=filters(type,q);const db=deps.db||require('../config/db');let rows,version=null;
 if(type==='roles'){
  const controller=deps.roles||require('../controllers/rolesExcel');let status=200,payload;const capture={status(n){status=n;return this},json(v){payload=v;return this}};
  await controller.consultar({query:f,user},capture);if(status>=400||!payload)throw fail(status>=400?status:500,payload?.error||'Consulta no disponible');
  rows=limit(payload.dias);version=payload.version.version;
 }else{
  const args=[];let sql;
  if(type==='lavanderia'||type==='sastreria'){
   sql=`SELECT DATE_FORMAT(o.fecha,'%Y-%m-%d') fecha,o.departamento,o.tipo,o.descripcion,o.cantidad,o.unidad,u.nombre responsable FROM hosteria_operaciones o JOIN usuarios u ON u.id=o.usuario_id WHERE o.servicio=? AND o.fecha BETWEEN ? AND ?`;args.push(type,f.desde,f.hasta);if(f.departamento){sql+=' AND o.departamento=?';args.push(f.departamento)}sql+=' ORDER BY o.fecha,o.id';
  }else if(type==='cocina'){
   sql=`SELECT DATE_FORMAT(s.creado,'%Y-%m-%d') fecha,s.numero,s.estado,s.objeto_gasto,(SELECT COUNT(*) FROM cocina_solicitud_detalles d WHERE d.solicitud_id=s.id) productos,(SELECT COALESCE(SUM(ROUND(d.cantidad*d.precio_estimado,2)),0) FROM cocina_solicitud_detalles d WHERE d.solicitud_id=s.id) total FROM cocina_solicitudes s WHERE s.creado>=? AND s.creado<DATE_ADD(?,INTERVAL 1 DAY) ORDER BY s.creado,s.id`;args.push(f.desde,f.hasta);
  }else{
   const global=['admin','jefe_hosteria'].includes(user.rol);if(!global&&!user.sede_id)throw fail(403,'No hay sede autorizada');
   sql=type==='asistencia'?`SELECT DATE_FORMAT(a.fecha,'%Y-%m-%d') fecha,p.nombre personal_nombre,s.nombre sede_nombre,a.turno,a.estado FROM asistencia a JOIN personal p ON p.id=a.personal_id JOIN sedes s ON s.id=p.sede_id WHERE a.fecha BETWEEN ? AND ?`:`SELECT p.nombre personal_nombre,a.tipo,DATE_FORMAT(a.fecha_inicio,'%Y-%m-%d') inicio,DATE_FORMAT(a.fecha_fin,'%Y-%m-%d') fin,a.dias_habiles,a.estado FROM ausentismo a JOIN personal p ON p.id=a.personal_id WHERE a.fecha_fin>=? AND a.fecha_inicio<=?`;
   args.push(f.desde,f.hasta);if(!global){sql+=' AND p.sede_id=?';args.push(user.sede_id)}sql+=type==='asistencia'?' ORDER BY a.fecha,p.nombre,a.id':' ORDER BY a.fecha_inicio,p.nombre,a.id';
  }
  const [result]=await db.query(sql+' LIMIT '+(MAX+1),args);rows=limit(result);
 }
 const groups=documentGroups(type,rows,q),title=definitions[type].title;
 const period=type==='roles'?`${f.periodo} · ${label(f.servicio)} · Versión ${version}`:`${f.desde} a ${f.hasta}${f.departamento&&['lavanderia','sastreria'].includes(type)?' · '+f.departamento:''}`;
 return {tituloReporte:title,titulo:title,periodo:'mensual',mes:type==='roles'?f.periodo:f.desde,subtituloDocumento:period,generado:new Date().toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'}),nombreArchivo:type,documentGroups:groups,graficas:String(q.graficas)!=='0',cantidad:rows.length,version};
}
async function handle(req,res){try{
 const {tipo,formato}=req.params;if(!own(definitions,tipo)||!['consulta','pdf','excel'].includes(formato))throw fail(400,'Reporte o formato inválido');
 const perms=await require('./rolesPermisos').efectivo(req.user,definitions[tipo].permission);if(!perms.ver)throw fail(403,'No tienes permiso para consultar este servicio');
 const data=await getData(tipo,req.query,req.user);res.setHeader('Cache-Control','no-store');
 if(formato==='consulta')return res.json({titulo:data.titulo,periodo:data.subtituloDocumento,cantidad:data.cantidad,version:data.version,grupos:data.documentGroups});
 const config=await require('./firmasReportes').leer(require('../config/db'),0,'mensual');data.firmas=config.firmas.filter(f=>f.activo);
 const render=require('./reportesInventario');if(formato==='pdf')render.renderPDF(data,res);else await render.renderExcel(data,res);
 }catch(e){console.error('Reporte institucional:',e.message);if(!res.headersSent)res.status(e.status||500).json({error:e.status?e.message:'No se pudo generar el reporte institucional'});else res.destroy()}}
module.exports={definitions,filters,documentGroups,getData,handle};
