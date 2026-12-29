// ZIP STORE (sin compresión): implementa ZIP estándar sin dependencias externas.
// Se usa únicamente para crear y leer respaldos propios, con límites estrictos.
const CRC = new Uint32Array(256)
for(let i=0;i<256;i++){let c=i;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);CRC[i]=c>>>0}
function crc32(bytes){let c=0xFFFFFFFF;for(const b of bytes)c=CRC[(c^b)&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
function generarZip(entradas){
  const locals=[], centrals=[];let offset=0
  if(entradas.length>10000)throw Error('Demasiados archivos')
  for(const e of entradas){
    const name=Buffer.from(e.nombre,'utf8'), body=Buffer.isBuffer(e.datos)?e.datos:Buffer.from(e.datos)
    if(name.length>65535 || body.length>0xFFFFFFFF)throw Error('Archivo excesivo')
    const crc=crc32(body), local=Buffer.alloc(30), central=Buffer.alloc(46)
    local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(0x0800,6);local.writeUInt16LE(0,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(body.length,18);local.writeUInt32LE(body.length,22);local.writeUInt16LE(name.length,26)
    central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(0x0800,8);central.writeUInt16LE(0,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(body.length,20);central.writeUInt32LE(body.length,24);central.writeUInt16LE(name.length,28);central.writeUInt32LE(offset,42)
    locals.push(local,name,body);centrals.push(central,name);offset+=local.length+name.length+body.length
  }
  const cd=Buffer.concat(centrals), end=Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(entradas.length,8);end.writeUInt16LE(entradas.length,10);end.writeUInt32LE(cd.length,12);end.writeUInt32LE(offset,16)
  return Buffer.concat([...locals,cd,end])
}
function leerZip(buffer){
  const entradas=new Map();let offset=0,total=0
  while(offset+4<=buffer.length&&buffer.readUInt32LE(offset)===0x04034b50){
    if(offset+30>buffer.length)throw Error('ZIP incompleto')
    const flags=buffer.readUInt16LE(offset+6),method=buffer.readUInt16LE(offset+8),crc=buffer.readUInt32LE(offset+14),size=buffer.readUInt32LE(offset+18),nameLen=buffer.readUInt16LE(offset+26),extraLen=buffer.readUInt16LE(offset+28)
    if(method!==0 || (flags&8))throw Error('ZIP incompatible: solo se aceptan ZIP propios sin compresión')
    const start=offset+30, contentStart=start+nameLen+extraLen,end=contentStart+size
    if(end>buffer.length)throw Error('Entrada ZIP incompleta')
    const name=buffer.subarray(start,start+nameLen).toString('utf8')
    if(!/^backup\.json$|^uploads\/[a-zA-Z0-9._-]+$/.test(name) || entradas.has(name))throw Error('Nombre de archivo ZIP no autorizado')
    const data=buffer.subarray(contentStart,end)
    if(crc32(data)!==crc)throw Error('ZIP con checksum inválido')
    total+=size;if(total>250*1024*1024||entradas.size>10000)throw Error('Backup demasiado grande')
    entradas.set(name,data);offset=end
  }
  if(!entradas.has('backup.json'))throw Error('No contiene backup.json')
  return entradas
}
module.exports={generarZip,leerZip,crc32}
