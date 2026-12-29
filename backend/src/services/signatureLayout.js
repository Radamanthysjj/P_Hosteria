// Shared signature geometry. Units in points unless explicitly documented.
const MIN_GAP=57; // approx. 2 cm
function signatureRows(firmas){
 const rows=[];const cols=firmas.length===4?2:3;
 for(let i=0;i<firmas.length;i+=cols)rows.push(firmas.slice(i,i+cols));
 return rows;
}
function signaturePosition(contentEnd,limit,height,{gap=MIN_GAP, bottomInset=8}={}){
 const start=Math.max(contentEnd+gap,limit-bottomInset-height);
 return {start,end:start+height,fits:start+height<=limit};
}
function signatureGapExcel(contentHeight,blockHeight,pageHeight){
 // Conservative single-page estimate. For longer sheets avoid speculative blank rows.
 const available=pageHeight-contentHeight-blockHeight;
 return available>=MIN_GAP?Math.min(available,420):MIN_GAP;
}
module.exports={MIN_GAP,signatureRows,signaturePosition,signatureGapExcel};
