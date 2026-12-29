const PDFDocument = require('pdfkit')
const ExcelJS = require('exceljs')
const path = require('path')

const assets = path.resolve(__dirname, '../../assets')
const ESCUDO = path.join(assets, 'escudo_emblema.png')
const GOBIERNO_EXCEL = path.join(assets, 'gobierno_encabezado_excel.png')
const MARCA = path.join(assets, 'escudo_marca_agua.png')
const SALUD = path.join(assets, 'secretaria.png')
const ESTRELLAS = path.join(assets, 'cinco_estrellas.png')
const AZUL = '#12356B'
const DORADO = '#B98D28'
const money = n => 'L ' + Number(n || 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})
const dateText = d => d ? new Date(d).toLocaleDateString('es-HN', {timeZone: 'UTC'}) : ''
const safeText = s => String(s == null ? '' : s)
const PRICE = d => Number(d.cantidad || 0) * Number(d.precio_estimado || 0)
// La estimación y el total general provienen de los mismos renglones.
const totalSolicitud = s => (s.detalles || []).reduce((centavos, d) => centavos + Math.round(PRICE(d) * 100), 0) / 100

function starPoints(cx, cy, rOuter = 6.2, rInner = 2.55) {
  const points = []
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5
    const r = i % 2 ? rInner : rOuter
    points.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
  }
  return points
}
function starsPdf(doc, x, y, color = AZUL) {
  doc.save().fillColor(color)
  for (let s = 0; s < 5; s++) {
    const pts = starPoints(x + s * 18, y)
    doc.moveTo(...pts[0]); for (const p of pts.slice(1)) doc.lineTo(...p)
    doc.closePath().fill()
  }
  doc.restore()
}
function pdfSolicitud(s, res) {
  const doc = new PDFDocument({size: 'LETTER', autoFirstPage: false, bufferPages: true,
    margins: {top: 18, bottom: 32, left: 34, right: 34}})
  res.setHeader('Content-Type', 'application/pdf')
  res.setHeader('Content-Disposition', `attachment; filename="solicitud-${safeText(s.numero).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`)
  doc.pipe(res)
  const L = 34, RIGHT = 578, WIDTH = RIGHT - L, BASE = 720
  const txt = (t, x, y, w, size = 8, opt = {}) => doc.font(opt.bold ? 'Helvetica-Bold' : 'Helvetica')
    .fontSize(size).fillColor(opt.color || '#17273C').text(safeText(t), x, y,
      {width: w, align: opt.align || 'left', lineBreak: false, ellipsis: true})
  const line = (x, y, xx, yy, color = AZUL, thickness = 0.6) => doc.strokeColor(color)
    .lineWidth(thickness).moveTo(x, y).lineTo(xx, yy).stroke()
  let y = 0
  function page(withTable = true) {
    doc.addPage()
    // Decorative watermark is behind all text, independently on every page.
    doc.image(MARCA, 150, 218, {fit: [310, 365], align: 'center', valign: 'center'})
    // Encabezado proporcionado: emblemas pequeños, con proporción original.
    doc.image(ESCUDO, 48, 31, {fit: [46, 58], align: 'center', valign: 'center'})
    txt('GOBIERNO DE LA', 105, 37, 194, 10, {bold:true, color:AZUL})
    txt('REPÚBLICA DE HONDURAS', 105, 51, 194, 9, {bold:true, color:AZUL})
    starsPdf(doc, 117, 81)
    line(303, 27, 303, 95, AZUL, 0.8)
    // Imagen institucional de Secretaría de Salud, con cinco estrellas integradas.
    doc.image(SALUD, 358, 30, {fit: [184, 62], align: 'center', valign:'center'})
    line(L, 104, RIGHT, 104, DORADO, 1.5)
    txt('SOLICITUD DE PEDIDO', L, 116, WIDTH, 16, {bold:true, color:AZUL, align:'center'})
    doc.rect(L, 143, WIDTH, 22).fill(AZUL)
    txt('Formato 003-2025 — Solicitud de Pedido', L+6, 149, WIDTH-12, 10,
      {bold:true, color:'#fff', align:'center'})
    txt('Unidad ejecutora: HOSPITAL SAN LORENZO', L, 173, 354, 9, {bold:true})
    txt(`Pedido: ${s.numero}`, 391, 173, 187, 9, {bold:true})
    txt(`Objeto de gasto: ${s.objeto_gasto}`, L, 190, 265, 9)
    txt(`Fecha: ${dateText(s.creado)}`, 391, 190, 187, 9)
    txt('Justificación de la compra:', L, 210, 155, 8, {bold:true})
    const j = safeText(s.justificacion)
    doc.fillColor('#17273C').font('Helvetica').fontSize(8).text(j, L+160, 209,
      {width: WIDTH-160, height: 35, ellipsis:true})
    // La estimación se muestra inmediatamente después de la justificación.
    // Usa exactamente el mismo importe que la fila TOTAL GENERAL.
    doc.rect(L, 250, WIDTH, 32).fillAndStroke('#F2F6FB', '#A7BBD3')
    doc.fillColor('#17273C').font('Helvetica-Bold').fontSize(7.7).text(
      'Estimación del costo de los insumos, bienes y servicios requeridos en base a los requisitos previos:',
      L + 7, 255, {width: 373, height: 25}
    )
    txt(money(totalSolicitud(s)), L + 387, 260, 150, 10, {bold:true, color:AZUL, align:'right'})
    y = 294
    if (withTable) tableHead()
  }
  function tableHead() {
    doc.rect(L, y, WIDTH, 24).fill(AZUL)
    txt('N.º', L+5, y+7, 28, 8, {bold:true,color:'#fff'})
    txt('Descripción completa del producto', L+40, y+7, 253, 8, {bold:true,color:'#fff'})
    txt('Unidad', L+301, y+7, 73, 8, {bold:true,color:'#fff'})
    txt('Cantidad', L+384, y+7, 73, 8, {bold:true,color:'#fff',align:'right'})
    txt('Costo estimado', L+459, y+7, 80, 8, {bold:true,color:'#fff',align:'right'})
    y+=24
  }
  function rowHeight(d) {
    const height = doc.font('Helvetica').fontSize(8).heightOfString(safeText(d.descripcion), {width:253})
    return Math.max(22,Math.ceil(height)+10)
  }
  function row(d,i) {
    const h = rowHeight(d)
    doc.rect(L,y,WIDTH,h).lineWidth(.35).strokeColor('#B6C4D5').stroke()
    txt(i+1,L+5,y+6,28,8)
    doc.font('Helvetica').fontSize(8).fillColor('#17273C').text(safeText(d.descripcion),L+40,y+5,{width:253,height:h-8})
    txt(d.unidad,L+301,y+6,74,8)
    txt(Number(d.cantidad).toLocaleString('en-US'),L+386,y+6,70,8,{align:'right'})
    txt(money(PRICE(d)),L+457,y+6,82,8,{align:'right'})
    y+=h
  }
  page()
  for (const [i, d] of (s.detalles || []).entries()) {
    if (y+rowHeight(d) > BASE) page()
    row(d,i)
  }
  // Total and BOTH physical signatures are an indivisible block on final page.
  if (y+132 > BASE) page(false)
  y+=10
  doc.rect(L,y,WIDTH,26).fill(AZUL)
  txt('TOTAL GENERAL',L+12,y+8,270,10,{bold:true,color:'#fff'})
  txt(money(totalSolicitud(s)),L+330,y+8,205,10,{bold:true,color:'#fff',align:'right'})
  const sy=y+75
  for (const [x,n,id,position,pos] of [
    [L+8,s.firma_izq_nombre,s.firma_izq_identidad,s.firma_izq_cargo,'izquierda'],
    [318,s.firma_der_nombre,s.firma_der_identidad,s.firma_der_cargo,'derecha']
  ]) {
    if(s.imagenes_firma?.[pos]) {
      try { doc.image(s.imagenes_firma[pos],x+44,sy-46,{fit:[140,42],align:'center',valign:'center'}) }
      catch { /* un archivo defectuoso no debe invalidar un documento aprobado */ }
    }
    line(x,sy,x+229,sy,'#283142',.7)
    txt(n||'Nombre pendiente de configurar',x,sy+8,229,8,{bold:true,align:'center'})
    txt(id ? `Identidad: ${id}` : '',x,sy+22,229,7,{align:'center'})
    txt(position||'',x,sy+34,229,8,{align:'center'})
  }
  const pageCount = doc.bufferedPageRange().count
  for (let i=0; i<pageCount; i++) {
    doc.switchToPage(i)
    line(L,740,RIGHT,740,DORADO,1)
    txt('Hospital San Lorenzo · Secretaría de Salud',L,746,375,7,{color:AZUL})
    txt(`Página ${i+1} de ${pageCount}`,470,746,108,7,{color:AZUL,align:'right'})
  }
  doc.end()
}

// ExcelJS does not guarantee printBackgroundImages or embedded drawing repetition.
// Use one letter-sized worksheet per print page, each with *its own* emblem and
// low-alpha watermark, making the layout consistent across spreadsheet viewers.
async function excelSolicitud(s,res) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Hospital San Lorenzo'
  wb.subject = 'Solicitud de pedido institucional'
  const details = s.detalles || []
  const ROWS_PER_PAGE = 16
  const slices = []
  for (let i=0; i<details.length; i+=ROWS_PER_PAGE) slices.push(details.slice(i,i+ROWS_PER_PAGE))
  if (!slices.length) slices.push([])
  const lastSheet = slices.length - 1
  const navBlue = 'FF12356B', gold = 'FFB98D28', white = 'FFFFFFFF'
  const crestImage = wb.addImage({filename:GOBIERNO_EXCEL, extension:'png'})
  const healthImage = wb.addImage({filename:SALUD, extension:'png'})
  const starsImage = wb.addImage({filename:ESTRELLAS,extension:'png'})
  const watermark = wb.addImage({filename:MARCA, extension:'png'})
  slices.forEach((rows, index) => {
    const ws = wb.addWorksheet(`Página ${index+1}`, {
      pageSetup: {paperSize:1, orientation:'portrait', fitToPage:true, fitToWidth:1, fitToHeight:1,
        margins:{left:.3,right:.3,top:.3,bottom:.35,header:.15,footer:.15},horizontalCentered:true}
    })
    ws.columns=[{width:7},{width:38},{width:18},{width:12},{width:20}]
    for(let rr=1; rr<=8; rr++) ws.getRow(rr).height=rr<=4?20:23
    function merged(rng,value,{bold=false,size=10,center=false,color=navBlue}={}){
      ws.mergeCells(rng)
      const cell=ws.getCell(rng.split(':')[0]);cell.value=value
      cell.font={name:'Arial',bold,size,color:{argb:color}}
      cell.alignment={vertical:'middle',horizontal:center?'center':'left',wrapText:true}
      return cell
    }
    // Escudo, texto y estrellas anclados como una sola composición para evitar desplazamientos.
    ws.addImage(crestImage,{tl:{col:0.12,row:0.21},ext:{width:265,height:70}})
    ws.addImage(healthImage,{tl:{col:3.22,row:0.40},ext:{width:153,height:59}})
    // Gobierno integrado en la imagen con proporciones fijas.
    // Cinco estrellas como imagen (no símbolos de fuentes).
    // Las cinco estrellas están integradas en la imagen izquierda.
    merged('A5:E5','SOLICITUD DE PEDIDO',{bold:true,size:16,center:true})
    merged('A6:E6','Formato 003-2025 — Solicitud de Pedido',{bold:true,size:10,center:true,color:white})
    ws.getRow(6).height=23
    for(let c=1;c<=5;c++) ws.getRow(6).getCell(c).fill={type:'pattern',pattern:'solid',fgColor:{argb:navBlue}}
    merged('A8:C8','Unidad ejecutora: HOSPITAL SAN LORENZO',{bold:true,size:9})
    merged('D8:E8',`Pedido: ${s.numero}`,{bold:true,size:9})
    merged('A9:C9',`Objeto de gasto: ${s.objeto_gasto}`,{size:9})
    merged('D9:E9',`Fecha: ${dateText(s.creado)}`,{size:9})
    merged('A11:E12',`Justificación de la compra: ${safeText(s.justificacion)}`,{size:9})
    ws.getRow(11).height=26;ws.getRow(12).height=25
    const estimacion=merged('A14:D15','Estimación del costo de los insumos, bienes y servicios requeridos en base a los requisitos previos:',{bold:true,size:9})
    estimacion.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF2F6FB'}}
    const importe=merged('E14:E15',totalSolicitud(s),{bold:true,size:11,center:false})
    importe.numFmt='"L "#,##0.00'
    importe.alignment={vertical:'middle',horizontal:'right'}
    importe.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFF2F6FB'}}
    ws.getRow(14).height=23;ws.getRow(15).height=23
    const headerRow = 17
    const hr=ws.getRow(headerRow)
    hr.values=['N.º','Descripción completa del producto','Unidad de medida','Cantidad','Costo estimado (L)']
    hr.height=30
    for (let col=1;col<=5;col++){
      const c=hr.getCell(col)
      c.fill={type:'pattern',pattern:'solid',fgColor:{argb:navBlue}}
      c.font={bold:true,name:'Arial',size:9,color:{argb:white}}
      c.alignment={vertical:'middle',horizontal:'center',wrapText:true}
    }
    // Extremely faint PNG placed over cell region (Excel drawing layer) so text stays readable.
    // One drawing per sheet ensures the mark occurs on every printed page.
    ws.addImage(watermark,{tl:{col:1.05,row:18},ext:{width:300,height:320}})
    rows.forEach((d,j)=>{
      const ri=headerRow+j+1, r=ws.getRow(ri)
      r.values=[index*ROWS_PER_PAGE+j+1,safeText(d.descripcion),safeText(d.unidad),Number(d.cantidad),PRICE(d)]
      r.height=safeText(d.descripcion).length>42 ? 36 : 23
      r.getCell(4).numFmt='#,##0.##';r.getCell(5).numFmt='"L "#,##0.00'
      for(let col=1;col<=5;col++){
        const c=r.getCell(col)
        c.alignment={vertical:'middle',horizontal:col===2?'left':col>3?'right':'center',wrapText:col===2}
        c.border={bottom:{style:'hair',color:{argb:'FFB9C7D8'}}}
        c.font={name:'Arial',size:9,color:{argb:'FF1B2D47'}}
      }
    })
    if(index===lastSheet){
      const totalRow=headerRow+rows.length+2
      merged(`A${totalRow}:D${totalRow}`,'TOTAL GENERAL',{bold:true,size:11,center:true,color:white})
      ws.getCell(`E${totalRow}`).value=totalSolicitud(s)
      ws.getCell(`E${totalRow}`).numFmt='"L "#,##0.00'
      ws.getRow(totalRow).height=26
      for(let col=1;col<=5;col++){
        const c=ws.getRow(totalRow).getCell(col)
        c.fill={type:'pattern',pattern:'solid',fgColor:{argb:navBlue}}
        c.font={bold:true,size:11,name:'Arial',color:{argb:white}}
        c.alignment={vertical:'middle',horizontal:col===5?'right':'center'}
      }
      const sig=totalRow+3
      const blocks=[['A','B',s.firma_izq_nombre,s.firma_izq_identidad,s.firma_izq_cargo,'izquierda'],
                    ['D','E',s.firma_der_nombre,s.firma_der_identidad,s.firma_der_cargo,'derecha']]
      for(const [first,last,name,id,role,pos] of blocks){
        const png=s.imagenes_firma?.[pos]
        if(png){
          const imageId=wb.addImage({buffer:png,extension:'png'})
          ws.addImage(imageId,{tl:{col:first==='A'?.25:3.2,row:sig-2.5},ext:{width:128,height:34},editAs:'oneCell'})
        }
        const a=merged(`${first}${sig}:${last}${sig}`,'________________________________',{center:true,size:9})
        a.font={name:'Arial',size:9,color:{argb:'FF283142'}}
        merged(`${first}${sig+1}:${last}${sig+1}`,name||'Nombre pendiente de configurar',{bold:true,center:true,size:9})
        merged(`${first}${sig+2}:${last}${sig+2}`,id?`Identidad: ${id}`:'',{center:true,size:8})
        merged(`${first}${sig+3}:${last}${sig+3}`,role||'',{center:true,size:9})
      }
    }
    ws.headerFooter.oddFooter=`&CHospital San Lorenzo     Página ${index+1} de ${slices.length}`
    ws.pageSetup.printArea=`A1:E${index===lastSheet?headerRow+rows.length+8:headerRow+rows.length+2}`
  })
  res.setHeader('Content-Type','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  res.setHeader('Content-Disposition',`attachment; filename="solicitud-${safeText(s.numero).replace(/[^a-zA-Z0-9_-]/g,'_')}.xlsx"`)
  await wb.xlsx.write(res)
  res.end()
}
module.exports={pdfSolicitud,excelSolicitud}
