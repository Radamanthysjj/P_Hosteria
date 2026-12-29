// Respaldos integrales programados fuera de los volúmenes Docker.
// Reutiliza el generador/validador de ZIP del sistema; restaurar desde el Centro de respaldos.
const fs=require('node:fs')
const path=require('node:path')
const crypto=require('node:crypto')
const {crearRespaldoIntegral}=require('../controllers/backupIntegral')
const {registrarAuditoria}=require('../controllers/auditoria')
const DESTINO=process.env.HSL_BACKUP_DIR||'/app/backups'
const RETENER=Number(process.env.HSL_BACKUP_RETENTION||30)
const PREFIJO='HSL_integral_'
const PATRON=/^HSL_integral_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.zip$/
const ZONA='America/Tegucigalpa'
let trabajando=false
let verificando=false
let memoria={}
let revisando=false
let proximoIntento=0
const HORA_DEFAULT='07:00'
const horaValida=h=>typeof h==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(h)
async function configuracion(){try{const c=JSON.parse(await fs.promises.readFile(path.join(DESTINO,'programacion.json'),'utf8'));return {hora:horaValida(c.hora)?c.hora:HORA_DEFAULT}}catch(e){if(e.code!=='ENOENT')throw e;return {hora:HORA_DEFAULT}}}
async function configurar(hora){if(!horaValida(hora))throw new Error('Hora inválida (HH:MM)');if(trabajando||verificando||revisando)throw new Error('Hay un respaldo o revisión en curso');const tmp=path.join(DESTINO,`.config-${crypto.randomBytes(6).toString('hex')}`);try{await fs.promises.writeFile(tmp,JSON.stringify({hora}),{flag:'wx',mode:0o600});await fs.promises.rename(tmp,path.join(DESTINO,'programacion.json'))}finally{await fs.promises.rm(tmp,{force:true}).catch(()=>{})}return {hora}}
function fechaObjetivo(ahora,hora){const x=partesFecha(ahora);return `${x.hour}:${x.minute}`>=hora?fechaLocal(ahora):fechaLocal(new Date(ahora.getTime()-86400000))}
function partesFecha(ahora=new Date()){
  const formateador=new Intl.DateTimeFormat('en-CA',{timeZone:ZONA,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
  return Object.fromEntries(formateador.formatToParts(ahora).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]))
}
function fechaLocal(d=new Date()) {const x=partesFecha(d);return `${x.year}-${x.month}-${x.day}`}
function nombreArchivo(d=new Date()) {const x=partesFecha(d);return `${PREFIJO}${x.year}-${x.month}-${x.day}_${x.hour}-${x.minute}-${x.second}.zip`}
async function leerEstado(){try{return JSON.parse(await fs.promises.readFile(path.join(DESTINO,'estado.json'),'utf8'))}catch{return {}}}
async function escribirEstado(estado){
  await fs.promises.mkdir(DESTINO,{recursive:true,mode:0o700})
  const tmp=path.join(DESTINO,`estado.${process.pid}.tmp`)
  await fs.promises.writeFile(tmp,JSON.stringify(estado,null,2),{mode:0o600})
  await fs.promises.rename(tmp,path.join(DESTINO,'estado.json'))
}
async function listar(){
  try {
    const names=(await fs.promises.readdir(DESTINO)).filter(n=>PATRON.test(n)).sort().reverse()
    const recientes=[]
    for (const n of names){const st=await fs.promises.stat(path.join(DESTINO,n));if(st.isFile())recientes.push({archivo:n,bytes:st.size,fecha:st.mtime.toISOString()})}
    return recientes
  }catch(e){if(e.code==='ENOENT')return [];throw e}
}
async function realizar(origen='programado',fechaProgramada=null){
  if(trabajando||verificando)throw new Error('Ya se está realizando un respaldo')
  trabajando=true
  let temporal
  try {
    await fs.promises.mkdir(DESTINO,{recursive:true,mode:0o700})
    const {zip,meta}=await crearRespaldoIntegral()
    const archivo=nombreArchivo()
    temporal=path.join(DESTINO,`.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`)
    await fs.promises.writeFile(temporal,zip,{flag:'wx',mode:0o600})
    const comprobacion=await fs.promises.readFile(temporal)
    if(!crypto.createHash('sha256').update(comprobacion).digest().equals(crypto.createHash('sha256').update(zip).digest()))throw new Error('La copia escrita no coincide con el respaldo generado')
    if(fs.existsSync(path.join(DESTINO,archivo)))throw new Error('Ya existe un respaldo con ese nombre; reintenta en unos segundos')
    await fs.promises.rename(temporal,path.join(DESTINO,archivo))
    temporal=null
    const todos=await listar()
    // Conservar 30 días de historial sin eliminar otros archivos del usuario.
    const expiracion=Date.now()-Math.max(1,Math.min(365,RETENER))*86400000
    for(const item of todos){if(new Date(item.fecha).getTime()<expiracion)await fs.promises.unlink(path.join(DESTINO,item.archivo))}
    const estado={...await leerEstado(),...(fechaProgramada?{ultimo_diario:fechaProgramada,archivo_diario:archivo}:{}),integridad:'sha256_y_crc',ultimo_exito:new Date().toISOString(),archivo,bytes:zip.length,tablas:meta.tablas,adjuntos:meta.archivos,origen,ultimo_error:null}
    memoria=estado
    await escribirEstado(estado)
    await registrarAuditoria({accion:'BACKUP_INTEGRAL_AUTOMATICO',modulo:'Sistema',detalle:`${origen}: ${archivo}`})
    console.info(`[HSL] Respaldo integral ${archivo} (${zip.length} bytes) guardado en el directorio externo`)
    return estado
  } catch(e){
    const estado={...(await leerEstado()),ultimo_intento:new Date().toISOString(),ultimo_error:String(e.message||e)}
    memoria=estado
    await escribirEstado(estado).catch(()=>{})
    await registrarAuditoria({accion:'BACKUP_ERROR',modulo:'Sistema',detalle:'Falló la creación de un respaldo integral'}).catch(()=>{})
    console.error('[HSL] Respaldo automático falló:',e.message)
    throw e
  } finally{
    if(temporal)await fs.promises.rm(temporal,{force:true}).catch(()=>{})
    trabajando=false
  }
}
async function comprobar(){
  if(trabajando||verificando||revisando||Date.now()<proximoIntento)return
  revisando=true
  try{
    const {hora}=await configuracion(), objetivo=fechaObjetivo(new Date(),hora)
    const estado=await leerEstado()
    if(estado.ultimo_diario===objetivo&&(await listar()).some(x=>x.archivo===estado.archivo_diario))return
    // Compatibilidad con copias MWG14: no considerar una copia manual anterior como diaria.
    if(!estado.ultimo_diario&&estado.origen==='diario'&&estado.ultimo_exito&&fechaLocal(new Date(estado.ultimo_exito))===objetivo&&estado.archivo&&(await listar()).some(x=>x.archivo===estado.archivo))return
    await realizar('diario',objetivo)
  }catch(e){proximoIntento=Date.now()+5*60000;console.error('[HSL] Reintento de respaldo en 5 minutos:',e.message)}
  finally{revisando=false}
}
function iniciar(){
  if(process.env.HSL_BACKUP_AUTO==='false'){console.info('[HSL] Copias automáticas desactivadas por configuración');return}
  setTimeout(()=>comprobar(),90000).unref()
  setInterval(()=>comprobar(),60000).unref()
}
async function estado(){const respaldos=await listar();const saved=await leerEstado();let disponible=false,libre=null;try{await fs.promises.access(DESTINO,fs.constants.R_OK|fs.constants.W_OK);disponible=true;const st=await fs.promises.statfs(DESTINO);libre=Number(st.bavail)*Number(st.bsize)}catch{}return {automatico:process.env.HSL_BACKUP_AUTO!=='false',hora:(await configuracion()).hora,zona:ZONA,destino:'Carpeta externa configurada en Docker',destino_host:process.env.HSL_BACKUP_HOST_PATH||'../HSL_Hosteria_Backups',retencion_dias:RETENER,ocupado:trabajando||verificando,...saved,respaldos,destino_disponible:disponible,espacio_libre:libre,copia_exitosa_presente:!!saved.archivo&&respaldos.some(x=>x.archivo===saved.archivo&&x.bytes>0)}}
function rutaArchivo(name){if(!PATRON.test(name))return null;return path.join(DESTINO,name)}
async function verificar(name){
 if(trabajando||verificando||revisando)throw Error("Hay una operación de respaldo en curso");
 const file=rutaArchivo(name);if(!file)throw Error("Nombre de respaldo inválido");
 verificando=true;try{const st=await fs.promises.lstat(file);if(!st.isFile()||st.size>252*1024*1024)throw Error("Archivo inválido o demasiado grande");const result=require("./backupVerify").verificarZip(await fs.promises.readFile(file));return {...result,archivo:name,verificado:new Date().toISOString()}}finally{verificando=false}
}
module.exports={verificar,iniciar,estado,realizar,rutaArchivo,listar,fechaLocal,nombreArchivo,configurar,fechaObjetivo,horaValida}
