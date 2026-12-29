const {referenciasAdjuntos}=require('../utils/referenciasAdjuntos')
const db=require('../config/db')
const fs=require('fs')
const path=require('path')
const os=require('os')
const crypto=require('crypto')
const {generarZip,leerZip}=require('../services/zipStore')
const ci=require('./inventario')
const {registrarAuditoria}=require('./auditoria')
const DIR=path.resolve(__dirname,'..','..','uploads')
const hash=b=>crypto.createHash('sha256').update(b).digest('hex')
const safe=n=>/^[a-zA-Z0-9._-]+$/.test(n)&&path.basename(n)===n
// Generador único: tanto el respaldo manual como el programado usan exactamente
// el ZIP que acepta /backup/integral/restaurar. No registra datos confidenciales.
let respaldoEnCurso=false
async function crearRespaldoIntegral(){
  if(respaldoEnCurso){const e=new Error('Ya se está generando un respaldo integral');e.httpStatus=409;throw e}
  respaldoEnCurso=true
  try{return await generarRespaldoIntegral()}finally{respaldoEnCurso=false}
}
async function generarRespaldoIntegral(){
  // Instantánea consistente de MySQL; lecturas de las tablas desde una sola conexión.
  const cx=await db.getConnection()
  let tablas, archivos
  const datos={}, omitidas=[]
  try{
    await cx.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
    await cx.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY')
    ;[tablas]=await cx.query(`SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE='BASE TABLE' ORDER BY TABLE_NAME`)
    for(const {TABLE_NAME:t} of tablas){const [rows]=await cx.query(`SELECT * FROM \`${t}\``);datos[t]=rows}
    // Usar las mismas filas de la instantánea: evita UNION entre collations distintas.
    archivos=referenciasAdjuntos(datos)
    await cx.query('COMMIT')
  }catch(e){await cx.query('ROLLBACK').catch(()=>{});throw e}
  finally{cx.release()}
  const entries=[], hashes={}, usados=new Set()
  for(const {nombre} of archivos){
    if(!safe(nombre)){omitidas.push(nombre);continue} if(usados.has(nombre))continue
    usados.add(nombre)
    const file=path.join(DIR,nombre)
    if(!fs.existsSync(file)){omitidas.push(nombre);continue}
    const b=await fs.promises.readFile(file)
    entries.push({nombre:'uploads/'+nombre,datos:b});hashes[nombre]=hash(b)
  }
  if(omitidas.length){const error=new Error(`Respaldo detenido: faltan ${omitidas.length} archivos físicos`);error.httpStatus=409;throw error}
  const meta={version:'18.7',sistema:'HSL Hostería',generado:new Date().toISOString(),generado_por:'Sistema',tablas:tablas.length,archivos:entries.length,hashes,archivos_no_encontrados:[]}
  entries.unshift({nombre:'backup.json',datos:Buffer.from(JSON.stringify({meta,datos}))})
  const tamanoTotal=entries.reduce((n,e)=>n+e.datos.length,0)
  if(tamanoTotal>250*1024*1024){const error=new Error('El respaldo supera el límite integral de 250 MB');error.httpStatus=413;throw error}
  const zip=generarZip(entries)
  // Verificar CRC y estructura antes de informar éxito; no equivale a restauración de prueba.
  leerZip(zip)
  return {zip,meta}
}
exports.crearRespaldoIntegral=crearRespaldoIntegral
exports.descargar=async(req,res)=>{
  try{
    const {zip,meta}=await crearRespaldoIntegral()
    res.set('Cache-Control','no-store');res.set('Content-Type','application/zip')
    res.set('Content-Disposition',`attachment; filename="HSL_backup_integral_${new Date().toISOString().slice(0,10)}.zip"`)
    await registrarAuditoria({usuario_id:req.user.id,usuario_nombre:req.user.nombre,accion:'BACKUP_INTEGRAL',modulo:'Sistema',detalle:`${meta.tablas} tablas y ${meta.archivos} archivos`,ip:req.ip}).catch(console.warn)
    res.send(zip)
  }catch(e){console.error('Backup integral:',e.message);res.status(e.httpStatus||500).json({error:e.message||'No se pudo completar el respaldo integral'})}
}
// Restaura únicamente ZIP creado por el sistema. Validación previa de datos y archivos.
// Para integridad estricta, se preparan los archivos en staging ANTES del reemplazo de DB.
exports.restaurar=async(req,res)=>{
 if(!req.file?.buffer)return res.status(400).json({error:'Seleccioná un ZIP integral'})
 let staging
 try{
  const entries=leerZip(req.file.buffer)
  const bk=JSON.parse(entries.get('backup.json').toString('utf8'))
  if(!bk?.meta?.hashes || !bk?.datos || !Array.isArray(bk.datos.archivos))return res.status(400).json({error:'Formato de respaldo integral inválido'})
  const permitidos=new Set([...bk.datos.archivos.map(a=>a.nombre),...(bk.datos.roles_excel_versiones||[]).map(a=>a.archivo_ruta),...(bk.datos.limpieza_evidencias||[]).map(a=>a.archivo),...(bk.datos.perfil_fotos||[]).map(a=>a.archivo)])
  staging=await fs.promises.mkdtemp(path.join(os.tmpdir(),'hsl-restore-'))
  for(const [name,content] of entries){if(name==='backup.json')continue
   const file=name.slice(8)
   if(!safe(file)||!permitidos.has(file)||bk.meta.hashes[file]!==hash(content))throw Error('Archivo no válido dentro del respaldo')
   await fs.promises.writeFile(path.join(staging,file),content,{flag:'wx',mode:0o600})
  }
  for(const file of permitidos)if(!entries.has('uploads/'+file))throw Error('Un adjunto de la base no está en el respaldo')
  await fs.promises.mkdir(DIR,{recursive:true})
  // Se usa la misma lógica de restauración de JSON para evitar un segundo proceso SQL divergente.
  let status=200, payload
  const fake={status(n){status=n;return this},json(x){payload=x;return this}}
  await ci.restaurarBackup({...req,body:bk},fake)
  if(status>=400||!payload?.ok)throw Error(payload?.error||'Falló la restauración de la base de datos')
  for(const file of permitidos){await fs.promises.copyFile(path.join(staging,file),path.join(DIR,file))}
  res.json({...payload,archivos_restaurados:permitidos.size})
 }catch(e){console.error('Restaurar integral:',e);res.status(400).json({error:e.message||'No se pudo restaurar'})}
 finally{if(staging)await fs.promises.rm(staging,{recursive:true,force:true}).catch(()=>{})}
}
