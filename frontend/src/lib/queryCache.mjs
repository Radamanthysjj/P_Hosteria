// Cache local por instancia, no comparte información entre usuarios ni sesiones.
export function putQuery(cache,key,data,limit=24){
 const next=new Map(cache);next.delete(key);next.set(key,data);
 while(next.size>limit)next.delete(next.keys().next().value);
 return next;
}
export function queryState(cache,request,key,enabled,requestId=key){
 const current=request?.key===requestId?request:null;
 return {data:enabled?(cache.get(key)??null):null,loading:enabled&&(!current||current.loading),error:enabled?(current?.error||''):''};
}
// Solo la consulta activa puede publicar datos, incluso si el transporte ignora abort().
export function startQuery(load,onSuccess,onError){
 let active=true;const ctrl=new AbortController();
 const settled=Promise.resolve().then(()=>active?load(ctrl.signal):undefined).then(value=>{
  if(active)onSuccess(value);
 }).catch(error=>{if(active&&!ctrl.signal.aborted)onError(error)});
 return {cancel(){active=false;ctrl.abort()},settled};
}
