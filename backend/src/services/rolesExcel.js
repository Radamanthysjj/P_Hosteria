'use strict'
const ExcelJS = require('exceljs')

const SERVICIOS = Object.freeze(['cocina', 'lavanderia', 'limpieza'])
const CODIGOS = Object.freeze(['A','B','C','L','F','V','IN'])
const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
const limpiar = x => String(x == null ? '' : x).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').toUpperCase().replace(/\s+/g, ' ').trim()
const texto = x => { if (x == null) return ''; if (typeof x === 'object') return x.text || x.result || (Array.isArray(x.richText) ? x.richText.map(t=>t.text).join('') : ''); return String(x).trim() }
const fechaValida = x => /^20\d\d-(0[1-9]|1[0-2])$/.test(x)
const diasDelMes = periodo => { const [a,m] = periodo.split('-').map(Number); return new Date(Date.UTC(a,m,0)).getUTCDate() }

/** Lee únicamente los diseños aportados como EJEMPLOS. No importa datos sin confirmación. */
async function analizar(buffer, servicio, periodo) {
  if (!SERVICIOS.includes(servicio)) throw Error('Servicio inválido. Solo Cocina, Lavandería y Limpieza.')
  if (!fechaValida(periodo)) throw Error('Período inválido (AAAA-MM).')
  if (!Buffer.isBuffer(buffer) || buffer.length > 6*1024*1024 || buffer.subarray(0,2).toString() !== 'PK') throw Error('Solo Excel .xlsx válido de hasta 6 MB.')
  const libro = new ExcelJS.Workbook()
  await libro.xlsx.load(buffer)
  if (libro.worksheets.length < 1 || libro.worksheets.length > 20) throw Error('El archivo no contiene una hoja válida.')
  const hoja = libro.worksheets[0]
  if (hoja.rowCount > 700 || hoja.columnCount > 120) throw Error('El Excel excede el tamaño permitido para un rol mensual.')
  const [anio,mes] = periodo.split('-').map(Number)
  const metaMes = limpiar(texto(hoja.getCell('X6').value))
  const metaAnio = Number(texto(hoja.getCell('AD6').value))
  if (metaMes && MESES.includes(metaMes) && MESES.indexOf(metaMes)+1 !== mes) throw Error(`El Excel indica ${metaMes}, pero seleccionaste ${periodo}.`)
  if (metaAnio >= 2000 && metaAnio !== anio) throw Error(`El Excel indica ${metaAnio}, pero seleccionaste ${periodo}.`)
  const header = hoja.getRow(8)
  if (limpiar(texto(header.getCell(3).value)) !== 'NOMBRE') throw Error('No se encontró el encabezado NOMBRE en la columna C, fila 8.')
  const columnas = new Map()
  const maxDia = diasDelMes(periodo)
  for (let col=4; col<=Math.min(hoja.columnCount,70); col++) {
    const d = Number(texto(header.getCell(col).value))
    if (!Number.isInteger(d) || d<1 || d>31) continue
    if (columnas.has(d)) throw Error(`Día ${d} duplicado en el encabezado.`)
    columnas.set(d,col)
  }
  for(let d=1;d<=maxDia;d++) if(!columnas.has(d)) throw Error(`Falta la columna del día ${d}.`)
  const personas=[]; const alertas=[]; const repetidos=new Set()
  for(let fila=9;fila<=hoja.rowCount;fila++) {
    const row=hoja.getRow(fila)
    const num = Number(texto(row.getCell(2).value))
    const nombre = texto(row.getCell(3).value)
    // Solo filas numeradas de empleados; se ignoran encabezados, totales y firmas.
    if (!Number.isInteger(num) || num<1 || num>1000 || !nombre || limpiar(nombre)==='NOMBRE') continue
    if (!/\p{L}/u.test(nombre) || nombre.length>150) throw Error(`Nombre inválido en la fila ${fila}.`)
    const key=limpiar(nombre)
    if(repetidos.has(key))throw Error(`Empleado repetido en el Excel: ${nombre}.`)
    repetidos.add(key)
    const dias=[]
    for(let d=1;d<=maxDia;d++) {
      const codigo=limpiar(texto(row.getCell(columnas.get(d)).value))
      if(!codigo){ alertas.push(`Sin asignación: ${nombre}, día ${d}.`); continue }
      if(!CODIGOS.includes(codigo) || (codigo==='C' && servicio!=='limpieza')) throw Error(`Código no reconocido (${codigo}) en ${nombre}, día ${d}.`)
      dias.push({fecha:`${periodo}-${String(d).padStart(2,'0')}`, codigo})
    }
    for(let d=maxDia+1;d<=31;d++) if(columnas.has(d) && texto(row.getCell(columnas.get(d)).value))throw Error(`Hay datos en el día ${d}, que no existe en ${periodo}.`)
    personas.push({nombre_excel:nombre, dias, fila})
  }
  if(!personas.length)throw Error('No se identificaron empleados en el archivo.')
  if(personas.length>250)throw Error('Demasiados empleados en un solo rol.')
  return {servicio,periodo,personas,alertas,archivo_nombre:hoja.name}
}
module.exports={analizar,limpiar,SERVICIOS,CODIGOS,fechaValida}
