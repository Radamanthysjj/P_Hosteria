const crypto=require('node:crypto');
const {leerZip,generarZip}=require('./zipStore');
const {referenciasAdjuntos}=require('../utils/referenciasAdjuntos');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
function verificarZip(buffer){
 const entries=leerZip(buffer);
 // El formato STORE propio tiene un directorio central determinista. Detecta también truncamiento del directorio final.
 const canon=generarZip([...entries].map(([nombre,datos])=>({nombre,datos})));
 if(!canon.equals(buffer))throw Error('Estructura ZIP incompleta o incompatible');
 const {meta,datos}=JSON.parse(entries.get('backup.json').toString('utf8'));
 if(!meta||!datos||!meta.hashes||typeof meta.hashes!=='object'||Array.isArray(meta.hashes)||Object.values(datos).some(x=>!Array.isArray(x)))throw Error('Manifiesto o tablas inválidos');
 const refs=new Set(referenciasAdjuntos(datos).map(x=>x.nombre));
 if(meta.tablas!==Object.keys(datos).length||meta.archivos!==refs.size||Object.keys(meta.hashes).length!==refs.size||entries.size!==refs.size+1)throw Error('Conteos del manifiesto no coinciden');
 for(const n of refs){const file=entries.get('uploads/'+n);if(!file||meta.hashes[n]!==hash(file))throw Error('Adjunto faltante o SHA-256 incorrecto');}
 return {ok:true,tablas:meta.tablas,adjuntos:refs.size,bytes:buffer.length,sha256:hash(buffer),generado:meta.generado};
}
module.exports={verificarZip};
