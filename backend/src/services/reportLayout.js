// Shared print defaults. Preserve explicit institutional formats and print areas.
function excelPrint(sheet, {headerRow, orientation, paperSize=1, fitHeight=0}={}) {
  const old=sheet.pageSetup||{};
  const width=sheet.columns.reduce((n,c)=>n+(c.width||9),0);
  sheet.pageSetup={...old,paperSize,orientation:orientation||(width>95?'landscape':'portrait'),fitToPage:true,fitToWidth:1,fitToHeight:fitHeight,showGridLines:false,margins:{left:.3,right:.3,top:.4,bottom:.4,header:.15,footer:.15,...old.margins}};
  if(!old.printArea && sheet.rowCount && sheet.columnCount) sheet.pageSetup.printArea=`A1:${sheet.getRow(1).getCell(sheet.columnCount).address.replace(/\d+$/,'')}${sheet.rowCount}`;
  if(headerRow) sheet.pageSetup.printTitlesRow=`${headerRow}:${headerRow}`;
  if(!sheet.headerFooter.oddFooter) sheet.headerFooter.oddFooter='&LHSL Hostería&R Página &P de &N';
}
function footer(doc, draw) {
  const p=doc.page, bottom=p.margins.bottom, x=doc.x,y=doc.y;
  try {p.margins.bottom=0;draw();} finally {p.margins.bottom=bottom;doc.x=x;doc.y=y;}
}
module.exports={excelPrint,footer};
