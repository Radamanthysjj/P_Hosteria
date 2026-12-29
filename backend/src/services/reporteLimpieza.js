const {renderPDF,renderExcel}=require('./reportesInventario');
function preparar(r,q={}){
 const nombre='Cumplimiento de Limpieza',fecha=String(r.fecha).slice(0,10),contenido=['resumen','detalle','ambos'].includes(q.contenido)?q.contenido:'ambos', graficas=q.graficas!=='0';
 const documentGroups=[];
 const estadoTexto={completado:'Completo',en_proceso:'En proceso',pendiente:'Pendiente',no_realizado:'No realizado',sin_iniciar:'No iniciado',sin_asignaciones:'Sin actividades'};
 const estadoLabels=['Completados','En proceso','Pendientes','No realizados','No iniciados','Sin actividades'];
 const estadoValores=x=>[x.completados,x.en_proceso,x.pendientes,x.no_realizados,x.sin_iniciar,x.sin_asignaciones];
 if(contenido!=='detalle'){
 documentGroups.push({title:'Resumen del día · actividades evaluables',head:['Programadas','Realizadas','No realizadas','Pendientes','Cumplimiento (%)'],widths:[20,20,20,20,20],rows:[[r.total_actividades,r.actividades_completadas,r.actividades_no_realizadas,r.actividades_pendientes,r.promedio_porcentaje??'—']]});
 documentGroups.push({title:'Estado del personal · '+r.total_personal+' programados',head:['Estado','Cantidad'],widths:[70,30],rows:estadoLabels.map((label,i)=>[label,estadoValores(r)[i]]),...(graficas?{chart:{labels:['Personal'],colors:['#267653']}}:{})});
 if(r.turnos?.length)documentGroups.push({title:'Resumen por turno',head:['Turno','Personal',...estadoLabels,'Cumplimiento (%)'],widths:[14,9,11,11,11,11,11,11,11],rows:r.turnos.map(t=>[t.turno,t.total,...estadoValores(t),t.promedio??'—'])});
 }
 if(contenido!=='resumen'){
 const rows=r.personal.flatMap(p=>p.asignaciones.length?p.asignaciones.map(a=>[p.personal.nombre,p.personal.sede_nombre,p.personal.turno,a.zona,a.items_completados,a.total_items,a.porcentaje??'—',a.items_no_realizados,estadoTexto[a.estado]]):[[p.personal.nombre,p.personal.sede_nombre,p.personal.turno,'Sin asignaciones',0,0,'—',0,'Sin actividades']]);
 documentGroups.push({title:'Detalle por empleado y asignación',head:['Empleado','Sede','Turno','Área asignada','Completados','Total','Cumplimiento (%)','No realizados','Estado'],widths:[18,12,9,16,8,7,10,8,12],rows,detail:true});
 const obs=r.personal.flatMap(p=>p.asignaciones.filter(a=>a.observacion).map(a=>[p.personal.nombre,a.zona,a.observacion]));if(obs.length)documentGroups.push({title:'Observaciones',head:['Empleado','Área','Observación'],widths:[25,25,50],rows:obs,detail:true});
 }
 return {tituloReporte:nombre,titulo:'Limpieza',periodo:'stock',mes:fecha,periodoTexto:fecha,subtituloDocumento:'Fecha: '+fecha+' · '+(r.sede_id?'Sede seleccionada: '+(r.personal[0]?.personal.sede_nombre||r.sede_id):'Todas las sedes autorizadas'),generado:new Date().toLocaleString('es-HN',{timeZone:'America/Tegucigalpa'}),documentGroups,graficas,firmas:[{tipo:'Elaborado por',cargo:'Responsable de Limpieza',nombre:''},{tipo:'Revisado por',cargo:'Jefatura de Hostería',nombre:''}]};
}
async function descargar(req,res){try{if(!['pdf','excel'].includes(req.params.formato))return res.status(400).json({error:'Formato inválido'});let status=200,payload;const capture={status(n){status=n;return this},json(v){payload=v;return this}};await require('../controllers/index').reporte(req,capture);if(status>=400||!payload)return res.status(status>=400?status:500).json(payload||{error:'Consulta no disponible'});const data=preparar(payload,req.query);res.setHeader('Cache-Control','no-store');if(req.params.formato==='pdf')renderPDF(data,res);else await renderExcel(data,res)}catch(e){console.error('Reporte Limpieza:',e.message);if(!res.headersSent)res.status(500).json({error:'No se pudo generar el documento'});else res.destroy()}}
module.exports={preparar,descargar};
