import {useLayoutEffect,useRef,useState} from 'react'
// Reserva la altura anterior mientras una consulta carece de datos, sin fijar
// permanentemente la altura ni mostrar datos de otro servicio.
export function StableResults({pending=false,hasData=false,children,className=''}){
 const node=useRef(null),[height,setHeight]=useState(0)
 useLayoutEffect(()=>{
  if(!hasData||!node.current)return;
  const el=node.current;const measure=()=>setHeight(Math.ceil(el.getBoundingClientRect().height));measure();
  if(typeof ResizeObserver==='undefined')return;
  const observer=new ResizeObserver(measure);observer.observe(el);return()=>observer.disconnect();
 },[hasData]);
 return <div ref={node} className={'hsl-stable-results '+className} aria-busy={pending} style={pending&&!hasData&&height?{minBlockSize:height}:undefined}>{children}</div>
}
export function ResultsPlaceholder({label='Consultando resultados…',cards=[],charts=true,failed=false}){
 return <div className="hsl-results-placeholder"><div className="hsl-placeholder-status" role="status">{label}</div>{cards.length>0&&<div className="hsl-placeholder-cards">{cards.map((name,i)=><div className="card hsl-placeholder-card" key={i}><span>{name}</span><strong>—</strong></div>)}</div>}{charts&&<div className="card hsl-placeholder-chart" aria-hidden="true"><div className="hsl-placeholder-plot"/></div>}</div>
}
