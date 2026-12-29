// Shared geometry for report graphs: missing months break a line, not zero.
const PALETTE=['#0F766E','#64748B','#A16207','#6D28D9']
function lineLayout(rows,width,height,ratio=false){
 const values=rows.flatMap(r=>r.slice(1)).filter(v=>typeof v==='number'&&Number.isFinite(v)&&v>=0)
 const max=ratio?100:Math.max(1,...values)*1.1;
 const left=44,right=10,top=9,bottom=22,span=width-left-right,plotHeight=height-top-bottom
 const x=i=>left+(rows.length===1?span/2:i*span/(rows.length-1)),y=v=>top+plotHeight*(1-v/max)
 const series=Array.from({length:rows[0]?.length-1||0},(_,j)=>{const paths=[];let p=[];for(let i=0;i<rows.length;i++){const v=rows[i][j+1];if(typeof v==='number'&&Number.isFinite(v)&&v>=0)p.push({x:x(i),y:y(v),v});else if(p.length){paths.push(p);p=[]}}if(p.length)paths.push(p);return paths})
 return {max,left,right,top,plotHeight,x,y,series}
}
function drawPDF(doc,rows,chart,M,y,width){
 const h=138,L=lineLayout(rows,width,h,chart.ratio),fmt=v=>new Intl.NumberFormat('es-HN',{notation:'compact',maximumFractionDigits:1}).format(v);
 doc.save().font('Helvetica').fontSize(8)
 for(let i=0;i<=4;i++){const val=L.max*i/4,yy=y+L.y(val);doc.moveTo(M+L.left,yy).lineTo(M+width-L.right,yy).strokeColor('#DCE4EC').lineWidth(.6).stroke();doc.fillColor('#475569').text(fmt(val),M,yy-4,{width:L.left-5,align:'right',lineBreak:false})}
 rows.forEach((r,i)=>doc.fillColor('#475569').text(String(r[0]),M+L.x(i)-15,y+h-14,{width:30,align:'center',lineBreak:false}));
 L.series.forEach((paths,i)=>{const color=chart.colors[i]||PALETTE[i];for(const pts of paths){if(pts.length>1){doc.strokeColor(color).lineWidth(i===0?2.1:1.4).moveTo(M+pts[0].x,y+pts[0].y);if(i)doc.dash(4+i,{space:3});for(const p of pts.slice(1))doc.lineTo(M+p.x,y+p.y);doc.stroke().undash()}for(const p of pts)doc.circle(M+p.x,y+p.y,2.3).fill(color)}})
 const count=chart.labels.length,gap=width/count;chart.labels.forEach((s,i)=>{const lx=M+gap*i+8,ly=y+h+2;doc.rect(lx,ly,9,8).fill(chart.colors[i]||PALETTE[i]);doc.fillColor('#334155').text(String(s),lx+14,ly,{width:gap-25,align:'left',lineBreak:false})});doc.restore();return h+20
}
module.exports={PALETTE,lineLayout,drawPDF}
const ADV_PALETTE=['#0F766E','#2864C5','#A16207','#6D28D9','#BE185D','#0369A1','#64748B','#15803D']
const validNumber=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0
function advancedHeight(rows,chart){return (chart.kind==='horizontal'?Math.min(300,42+rows.length*24):156)+Math.ceil(chart.labels.length/4)*18+14}
function drawAdvancedPDF(doc,rows,chart,x,y,width){
 const horizontal=chart.kind==='horizontal',stack=chart.kind==='stacked',n=chart.labels.length,h=advancedHeight(rows,chart),plotH=h-Math.ceil(n/4)*18-20,fmt=v=>new Intl.NumberFormat('es-HN',{notation:'compact',maximumFractionDigits:1}).format(v),max=Math.max(1,...rows.map(r=>stack?r.slice(1).reduce((a,v)=>a+(validNumber(v)?v:0),0):Math.max(0,...r.slice(1).filter(validNumber))))*(chart.ratio?1:1.1),cap=chart.ratio?Math.max(100,max):max,co=j=>chart.colors?.[j]||ADV_PALETTE[j%8];
 doc.save().font('Helvetica').fontSize(8);
 if(horizontal){const l=Math.min(150,width*.32),span=width-l-26,step=(plotH-20)/rows.length,bh=Math.min(7,(step-3)/n);rows.forEach((r,i)=>{const top=y+i*step;doc.fillColor('#334155').text(String(r[0]),x,top,{width:l-6,height:step,ellipsis:true});r.slice(1).forEach((v,j)=>{if(validNumber(v)&&v>0){const len=v/cap*span;doc.rect(x+l,top+j*bh,len,Math.max(1,bh-1)).fill(co(j));}})});[0,.25,.5,.75,1].forEach(f=>doc.fillColor('#475569').text(fmt(cap*f),x+l+span*f-15,y+plotH-14,{width:30,align:'center',lineBreak:false}));}
 else{const l=40,b=plotH-22,span=width-l-8,step=span/rows.length,axis=v=>y+b-v/cap*(b-8);for(let j=0;j<=4;j++){let v=cap*j/4,yy=axis(v);doc.moveTo(x+l,yy).lineTo(x+width-8,yy).strokeColor('#DCE4EC').lineWidth(.5).stroke();doc.fillColor('#475569').text(fmt(v),x,yy-4,{width:l-5,align:'right',lineBreak:false})}rows.forEach((r,i)=>{const mid=x+l+(i+.5)*step,bw=Math.min(32,step*.72/(stack?1:n));let accum=0;r.slice(1).forEach((v,j)=>{if(!validNumber(v))return;const base=stack?accum:0,left=stack?mid-bw/2:mid+(j-n/2)*bw;const hh=axis(base)-axis(base+v);if(hh>0)doc.rect(left,axis(base+v),bw-1,hh).fill(co(j));if(stack)accum+=v});doc.fillColor('#475569').text(String(r[0]),mid-step/2,y+b+4,{width:step,align:'center',height:18,ellipsis:true})})}
 const cols=Math.min(4,n),lw=width/cols;chart.labels.forEach((s,i)=>{const xx=x+i%cols*lw,yy=y+plotH+3+Math.floor(i/cols)*18;doc.rect(xx+2,yy,8,8).fill(co(i));doc.fillColor('#334155').text(String(s),xx+14,yy,{width:lw-16,height:16,ellipsis:true})});doc.restore();return h
}
module.exports.advancedHeight=advancedHeight;module.exports.drawAdvancedPDF=drawAdvancedPDF;module.exports.ADV_PALETTE=ADV_PALETTE
