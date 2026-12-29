const columnas={archivos:'nombre',roles_excel_versiones:'archivo_ruta',limpieza_evidencias:'archivo',perfil_fotos:'archivo'}
function referenciasAdjuntos(datos){return [...new Set(Object.entries(columnas).flatMap(([tabla,col])=>{if(!Array.isArray(datos[tabla]))throw new Error('Tabla de respaldo no disponible: '+tabla);return datos[tabla].map(r=>r[col])}))].map(nombre=>({nombre}))}
module.exports={referenciasAdjuntos}
