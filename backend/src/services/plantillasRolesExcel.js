'use strict'
const ExcelJS = require('exceljs')
const fs = require('fs')
const path = require('path')
const { SERVICIOS, fechaValida } = require('./rolesExcel')

const NOMBRES = { cocina: 'Cocina', lavanderia: 'Lavandería', limpieza: 'Limpieza' }
const MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE']
const COLOR = { navy: '163253', blue: '20517A', pale: 'E8F0F7', white: 'FFFFFF', ink: '182C40', slate: '64748B', border: 'D6E2ED', off: 'EEF2F6', green: 'E3F7EB' }
const codigos = servicio => servicio === 'limpieza' ? ['A','B','C','L','F','V','IN'] : ['A','B','L','F','V','IN']
const rgb = v => ({ argb: 'FF'+v })
const fill = v => ({type:'pattern',pattern:'solid',fgColor:rgb(v)})
const borde = {style:'thin',color:rgb(COLOR.border)}

/** Crea una plantilla de ROL VACÍA para un servicio y mes, compatible con analizar(). */
async function crearPlantilla(servicio, periodo) {
  if (!SERVICIOS.includes(servicio) || !fechaValida(periodo)) throw Error('Servicio o período inválido.')
  const [anio, mes] = periodo.split('-').map(Number)
  const dias = new Date(Date.UTC(anio,mes,0)).getUTCDate()
  const libro = new ExcelJS.Workbook()
  libro.creator = 'Hospital San Lorenzo'
  libro.title = `Plantilla de rol de turnos - ${NOMBRES[servicio]} - ${periodo}`
  libro.subject = 'Programación mensual de turnos'
  const hoja = libro.addWorksheet('Rol mensual', {views:[{state:'frozen',xSplit:3,ySplit:8}]})
  hoja.pageSetup = {paperSize:5,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,showGridLines:false,margins:{left:0.2,right:0.2,top:0.35,bottom:0.35,header:0.12,footer:0.12}}
  hoja.properties.defaultRowHeight = 20
  hoja.getColumn(1).width=3
  hoja.getColumn(2).width=6
  hoja.getColumn(3).width=35
  for(let c=4;c<=34;c++)hoja.getColumn(c).width=5.1
  hoja.getColumn(35).width=4
  const configurarTitulo=(range,value,size=13)=>{
    hoja.mergeCells(range)
    const c=hoja.getCell(range.split(':')[0]);c.value=value;c.fill=fill(COLOR.navy);c.font={name:'Aptos',bold:true,size,color:rgb(COLOR.white)};c.alignment={vertical:'middle',horizontal:'center'}
  }
  configurarTitulo('B2:AH2','HOSPITAL SAN LORENZO',16)
  hoja.getRow(2).height=32
  const logo=path.resolve(__dirname,'../../assets/logo-hospital.png')
  if(fs.existsSync(logo)){
    const imageId=libro.addImage({buffer:fs.readFileSync(logo),extension:'png'})
    hoja.addImage(imageId,{tl:{col:1.05,row:1.03},ext:{width:42,height:42}})
  }
  configurarTitulo('B3:AH3',`ROL MENSUAL DE TURNOS · ${NOMBRES[servicio].toUpperCase()}`,13)
  hoja.getRow(3).height=27
  hoja.mergeCells('B5:M5');hoja.getCell('B5').value='Complete el nombre de cada trabajador y sus turnos por día.'
  hoja.getCell('B5').font={name:'Aptos',size:10,color:rgb(COLOR.ink)}
  hoja.mergeCells('B6:G6');hoja.getCell('B6').value='SERVICIO: '+NOMBRES[servicio].toUpperCase()
  hoja.getCell('B6').font={name:'Aptos',size:10,bold:true,color:rgb(COLOR.ink)}
  // Las posiciones X6 y AD6 coinciden con el lector actual y permiten verificar el período.
  hoja.getCell('W6').value='MES';hoja.getCell('X6').value=MESES[mes-1]
  hoja.getCell('AC6').value='AÑO';hoja.getCell('AD6').value=anio
  for(const coord of ['W6','AC6'])hoja.getCell(coord).font={name:'Aptos',bold:true,size:9,color:rgb(COLOR.slate)}
  for(const coord of ['X6','AD6']){hoja.getCell(coord).font={name:'Aptos',bold:true,size:10,color:rgb(COLOR.ink)};hoja.getCell(coord).alignment={horizontal:'center'}}
  hoja.mergeCells('B7:AH7');hoja.getCell('B7').value='Escriba un código por día. Los días inexistentes del mes no se utilizan.'
  hoja.getCell('B7').font={name:'Aptos',italic:true,size:9,color:rgb(COLOR.slate)}
  const fila8=hoja.getRow(8)
  fila8.height=25
  fila8.getCell(2).value='Nº';fila8.getCell(3).value='NOMBRE'
  for(let d=1;d<=31;d++)fila8.getCell(d+3).value=d
  for(let c=2;c<=34;c++){
    const cell=fila8.getCell(c)
    cell.fill=fill(c>=4 && c>dias+3?COLOR.slate:COLOR.blue);cell.font={name:'Aptos',bold:true,size:9,color:rgb(COLOR.white)}
    cell.alignment={vertical:'middle',horizontal:c===3?'left':'center'}
    cell.border={top:borde,bottom:borde,left:borde,right:borde}
  }
  const options=codigos(servicio)
  // Se reservan 45 filas sin nombres ficticios; el lector solo importa filas con nombre y número.
  for(let f=9;f<=53;f++){
    const row=hoja.getRow(f);row.height=22
    const n=row.getCell(2);n.value=f-8
    for(let c=2;c<=34;c++){
      const cell=row.getCell(c)
      cell.fill=fill(f%2===0?COLOR.white:COLOR.pale)
      cell.font={name:'Aptos',size:9,color:rgb(COLOR.ink)}
      cell.alignment={vertical:'middle',horizontal:c===3?'left':'center'}
      cell.border={top:borde,bottom:borde,left:borde,right:borde}
      if(c>=4 && c>dias+3)cell.fill=fill(COLOR.off)
    }
  }
  const first=hoja.getColumn(4).letter, last=hoja.getColumn(dias+3).letter
  hoja.dataValidations.add(`${first}9:${last}53`,{
    type:'list',allowBlank:true,formulae:[`"${options.join(',')}"`],showErrorMessage:true,errorStyle:'error',errorTitle:'Código no válido',error:'Usá uno de los códigos indicados en la leyenda.'
  })
  hoja.mergeCells('B56:AH56');hoja.getCell('B56').value='CÓDIGOS: '+options.map(x=>`${x} = ${{A:'Turno A',B:'Turno B',C:'Turno C',L:'Libre',F:'Feriado',V:'Vacaciones',IN:'Incapacidad'}[x]}`).join('   ·   ')
  hoja.getCell('B56').font={name:'Aptos',size:9,bold:true,color:rgb(COLOR.ink)}
  hoja.mergeCells('B57:AH57');hoja.getCell('B57').value='Verificá los nombres y asignaciones antes de importar este archivo al sistema.'
  hoja.getCell('B57').font={name:'Aptos',size:9,italic:true,color:rgb(COLOR.slate)}
  hoja.mergeCells('D60:L60');hoja.getCell('D60').value='__________________________________'
  hoja.mergeCells('U60:AC60');hoja.getCell('U60').value='__________________________________'
  hoja.mergeCells('D61:L61');hoja.getCell('D61').value='Elaboró'
  hoja.mergeCells('U61:AC61');hoja.getCell('U61').value='Revisó / Autorizó'
  for(const addr of ['D60','D61','U60','U61']){const cell=hoja.getCell(addr);cell.alignment={horizontal:'center'};cell.font={name:'Aptos',size:10,color:rgb(COLOR.ink),bold:addr.endsWith('61')}}
  hoja.headerFooter.oddFooter='Hospital San Lorenzo · Rol mensual · Página &P de &N'
  hoja.pageSetup.printArea='B2:AH61'
  hoja.pageSetup.printTitlesRow='2:8'
  return Buffer.from(await libro.xlsx.writeBuffer())
}
module.exports={crearPlantilla,codigos}
