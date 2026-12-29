import {useEffect,useState} from 'react'
import {putQuery,queryState,startQuery} from './queryCache.mjs'
// Cada filtro tiene una clave propia. En una actualización se conserva solo
// la respuesta de esa clave; nunca se presentan resultados de otro filtro.
export default function useStableQuery({key,enabled=true,load,errorText,revision=0}){
 const [cache,setCache]=useState(()=>new Map()),[request,setRequest]=useState(null)
 const requestId=JSON.stringify([key,revision]);
 useEffect(()=>{
  if(!enabled)return;
  setRequest({key:requestId,loading:true,error:''});
  const task=startQuery(load,result=>{setCache(old=>putQuery(old,key,result));setRequest({key:requestId,loading:false,error:''})},e=>setRequest({key:requestId,loading:false,error:errorText(e)}));
  return task.cancel;
 // key identifica todos los parámetros de load; las funciones se crean por render.
 },[requestId,enabled]);
 return queryState(cache,request,key,enabled,requestId)
}
