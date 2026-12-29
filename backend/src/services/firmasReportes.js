// Configuración versionada de bloques de firma manuscrita. No almacena imágenes
// ni modifica firmantes oficiales de solicitudes ya autorizadas.
const ddl=`CREATE TABLE IF NOT EXISTS reporte_firmas_versiones (
 id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 almacen_id INT NOT NULL DEFAULT 0,
 periodo VARCHAR(16) NOT NULL,
 contenido MEDIUMTEXT NOT NULL,
 usuario_id INT NOT NULL,
 creado DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 INDEX idx_scope (almacen_id,periodo,id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
function validar(scope,firmas){
 const almacen=Number(scope.almacen_id||0), periodo=scope.periodo;
 if(!Number.isSafeInteger(almacen)||almacen<0||!['stock','mensual','trimestral'].includes(periodo))throw new Error('Configuración inválida');
 if(!Array.isArray(firmas)||firmas.length>6)throw new Error('Se permiten hasta seis firmantes por reporte');
 const campo=(x,n)=>{if(typeof x!=='string'||x.length>n||/[\x00-\x1f]/.test(x))throw new Error('Texto de firmante inválido');return x.trim()};
 return {almacen,periodo,firmas:firmas.map(f=>{if(!f||typeof f.activo!=='boolean')throw new Error('Estado inválido');const cargo=campo(f.cargo,120),tipo=campo(f.tipo,60),nombre=campo(f.nombre,120);if(!cargo||!tipo)throw new Error('Cargo y tipo son obligatorios');return {cargo,tipo,nombre,activo:f.activo}})}
}
const firmasPredeterminadas=()=>[{nombre:'',cargo:'Responsable del servicio',tipo:'Elaborado por',activo:true},{nombre:'',cargo:'Jefatura de Hostería',tipo:'Revisado por',activo:true}];
async function leer(db,almacen,periodo){
 const buscar=async id=>{const [r]=await db.query('SELECT id,contenido FROM reporte_firmas_versiones WHERE almacen_id=? AND periodo=? ORDER BY id DESC LIMIT 1',[id,periodo]);return r.length?{version:String(r[0].id),firmas:JSON.parse(r[0].contenido)}:null};
 const propia=await buscar(almacen);if(propia)return propia;
 if(almacen){const general=await buscar(0);if(general)return {...general,heredada:true}}
 return {version:null,firmas:firmasPredeterminadas(),predeterminada:true};
}
async function consultar(req,res){try{const {almacen,periodo}=validar(req.query,[]);res.json(await leer(require('../config/db'),almacen,periodo))}catch(e){res.status(400).json({error:'No se pudo consultar la configuración de firmas'})}}
async function guardar(req,res){let v;try{v=validar(req.body,req.body.firmas)}catch(e){return res.status(400).json({error:e.message})}const db=require('../config/db');let conn;try{conn=await db.getConnection();await conn.beginTransaction();if(v.almacen){const [r]=await conn.query('SELECT id FROM inventario_almacenes WHERE id=? AND activo=1',[v.almacen]);if(!r.length){await conn.rollback();return res.status(404).json({error:'Servicio no encontrado'})}}const [r]=await conn.query('INSERT INTO reporte_firmas_versiones (almacen_id,periodo,contenido,usuario_id) VALUES (?,?,?,?)',[v.almacen,v.periodo,JSON.stringify(v.firmas),req.user.id]);await conn.query('INSERT INTO auditoria (usuario_id,usuario_nombre,accion,modulo,detalle,ip) VALUES (?,?,?,?,?,?)',[req.user.id,req.user.nombre,'CONFIGURAR_FIRMAS','Reportes','Inventario '+v.almacen+' · '+v.periodo+' · versión '+r.insertId,req.ip]);await conn.commit();res.json({version:String(r.insertId),firmas:v.firmas})}catch(e){if(conn)await conn.rollback();res.status(500).json({error:'No se pudo guardar la configuración'})}finally{conn?.release()}}
module.exports={ddl,validar,leer,consultar,guardar}
