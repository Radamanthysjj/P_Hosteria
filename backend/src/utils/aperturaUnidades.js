const unidades=['unidad','libra','quintal','fardo','galón','caja','litro','paquete','rollo','botella','bolsa','bandeja','saco','kilogramo','metro','yarda']
const norm=s=>String(s??'').trim().replace(/\s+/g,' ')
const clave=s=>norm(s).normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('es')
const aliases={unidades:'unidad',libras:'libra',lb:'libra',lbs:'libra',kg:'kilogramo',kilogramos:'kilogramo',litros:'litro',l:'litro',galones:'galón',gal:'galón',cajas:'caja',metros:'metro',yardas:'yarda'}
const unidadCanonica=s=>unidades.find(u=>clave(u)===clave(s))||(Object.hasOwn(aliases,clave(s))?aliases[clave(s)]:null)
function validar(registros,existentes=[],{importar=false}={}){
 if(!Array.isArray(registros)||registros.length<1||registros.length>500)return {error:'La carga debe contener entre 1 y 500 artículos'}
 const seen=new Set(),rows=[]
 for(let i=0;i<registros.length;i++){
  const r=registros[i]||{},nombre=norm(r.producto),categoria=norm(r.categoria)||'General',unidad=norm(r.unidad),key=clave(nombre)
  const cantidad=Number(r.cantidad),minimo=Number(r.minimo??0),precio=Number(r.precio??0)
  if(!nombre||nombre.length>150||categoria.length>100||unidad.length>50||!unidad||String(r.cantidad??'').trim()===''||!Number.isFinite(cantidad)||cantidad<0||cantidad>999999||!Number.isFinite(minimo)||minimo<0||minimo>99999999||!Number.isFinite(precio)||precio<0||precio>999999999)return {error:`Fila ${i+1}: datos inválidos`}
  if(seen.has(key))return {error:`Producto duplicado: ${nombre}`};seen.add(key)
  const matches=existentes.filter(e=>clave(e.nombre)===key)
  if(matches.length>1)return {error:`Catálogo duplicado: ${nombre}. Revise el catálogo antes de continuar.`}
  const previo=matches[0],canon=unidadCanonica(unidad)
  let final=canon||unidad
  if(previo){
   if(clave(previo.unidad)!==clave(unidad)&&!(canon&&canon===unidadCanonica(previo.unidad)))return {error:`Unidad de ${nombre}: debe conservar ${previo.unidad}`}
   final=previo.unidad
  }else if(!canon&&r.unidad_especial!==true&&!importar)return {error:`Fila ${i+1}: seleccione una unidad válida o confirme Otra unidad`}
  if(!canon&&!previo&&!/^[\p{L}\p{N}][\p{L}\p{N} .\/-]{0,49}$/u.test(unidad))return {error:`Fila ${i+1}: unidad inválida`}
  rows.push({categoria,producto:nombre,unidad:final,cantidad,minimo,precio,unidad_especial:!canon&&!previo&&r.unidad_especial===true})
 }
 return {rows}
}
module.exports={unidades,norm,clave,unidadCanonica,validar}
