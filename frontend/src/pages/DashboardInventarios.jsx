import {StableResults} from '../components/StableResults'
import HistoricoResumen from '../components/HistoricoResumen'
import { BarChart3 as HeaderIcon } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import useLiveRefresh from '../lib/useLiveRefresh'
import {useEffect,useMemo,useState} from 'react'
import {Link,useSearchParams} from 'react-router-dom'
import api from '../lib/api'
import {useAuth} from '../context/AuthContext'
import MiniCalendar from '../components/MiniCalendar'
import {
  AlertTriangle, ArrowDownCircle, ArrowUpCircle, BarChart3, CalendarDays,
  ChevronLeft, ChevronRight, ClipboardList, ExternalLink, Layers3,
  Package, RefreshCw, SearchX, Shirt, SprayCan, TableProperties,
  TrendingUp, UtensilsCrossed, Warehouse, Wallet, X
} from 'lucide-react'

const currentMonth=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`}
const number=n=>Number(n||0).toLocaleString('es-HN')
const money=n=>'L '+Number(n||0).toLocaleString('es-HN',{minimumFractionDigits:2,maximumFractionDigits:2})
const serviceIcon=n=>/cocina/i.test(n)?UtensilsCrossed:/limpieza/i.test(n)?SprayCan:/sastrer/i.test(n)?Shirt:Warehouse
const labels={activos:'Artículos activos',bajo:'Stock bajo',agotado:'Sin existencia',entrada:'Entradas del mes',salida:'Salidas del mes',sin_movimiento:'Sin movimiento en el mes'}
const color={activos:'text-blue-700 dark:text-blue-300',bajo:'text-amber-700 dark:text-amber-300',agotado:'text-red-700 dark:text-red-300',entrada:'text-sky-700 dark:text-sky-300',salida:'text-indigo-700 dark:text-indigo-300',sin_movimiento:'text-slate-600 dark:text-slate-300'}
const getYearMonth=x=>/^(19|20)\d\d-(0[1-9]|1[0-2])$/.test(x||'')?x:currentMonth()

function Metric({label,count,Icon,type,onClick}){
  return <StatCard label={label} value={number(count)} icon={Icon} tone={color[type]} onClick={()=>onClick(type)}/>
}
function Panel({title,sub,Icon,children}){
  return <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 sm:p-6 min-w-0">
    <h2 className="flex items-center gap-2 text-base sm:text-lg font-bold text-slate-900 dark:text-white"><Icon size={19} className="text-blue-700 dark:text-blue-300 shrink-0"/>{title}</h2>
    {sub&&<p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1 mb-4">{sub}</p>}
    {children}
  </section>
}
function TrendChart({items=[]}){
  const max=Math.max(1,...items.flatMap(x=>[Number(x.entradas),Number(x.salidas)]))
  return <div className="space-y-3" role="img" aria-label="Operaciones de entrada y salida registradas en cada uno de los últimos seis meses">
    <div className="flex justify-end gap-4 text-xs text-slate-600 dark:text-slate-300"><span className="flex items-center gap-1"><span className="w-3 h-3 bg-sky-500 rounded-sm"/> Entradas</span><span className="flex items-center gap-1"><span className="w-3 h-3 bg-indigo-500 rounded-sm"/> Salidas</span></div>
    <div className="grid grid-cols-6 items-end gap-2 sm:gap-4 h-52">
      {items.map(row=><div key={row.mes} className="flex flex-col h-full justify-end items-center min-w-0 gap-1">
        <div className="w-full flex gap-1 items-end justify-center h-[168px] border-b border-slate-200 dark:border-slate-700" title={`${row.mes}: ${row.entradas} entradas, ${row.salidas} salidas`}>
          <div className="bg-sky-500 w-[28%] max-w-9 rounded-t-sm" style={{height:`${Math.max(row.entradas?4:0,Number(row.entradas)/max*100)}%`}}/>
          <div className="bg-indigo-500 w-[28%] max-w-9 rounded-t-sm" style={{height:`${Math.max(row.salidas?4:0,Number(row.salidas)/max*100)}%`}}/>
        </div>
        <span className="text-[10px] sm:text-xs text-slate-500 dark:text-slate-300 capitalize truncate max-w-full">{new Date(row.mes+'-15T12:00:00').toLocaleDateString('es-HN',{month:'short'})}</span>
      </div>)}
    </div>
    
  </div>
}
function MovementChart({items=[],onSelect}){
  const max=Math.max(1,...items.flatMap(x=>[Number(x.entradas),Number(x.salidas)]));
  return <div className="space-y-4"><p className="text-xs text-slate-600 dark:text-slate-300">Azul: entradas · Violeta: salidas. Cantidad de operaciones.</p>{items.map(x=><div key={x.id}><p className="text-sm font-semibold mb-1">{x.nombre}</p>{[['entrada','entradas','bg-sky-600 dark:bg-sky-400'],['salida','salidas','bg-indigo-600 dark:bg-indigo-400']].map(([tipo,k,c])=><button key={tipo} type="button" onClick={()=>onSelect(x.id,tipo)} className="grid grid-cols-[5rem_minmax(0,1fr)_3rem] gap-2 w-full items-center text-xs py-1 text-left rounded focus-visible:ring-2 focus-visible:ring-blue-500"><span>{k==='entradas'?'Entradas':'Salidas'}</span><span className="h-3 rounded bg-slate-100 dark:bg-slate-700 overflow-hidden"><span className={`block h-full ${c}`} style={{width:`${100*Number(x[k])/max}%`}}/></span><span className="text-right tabular-nums">{number(x[k])}</span></button>)}</div>)}</div>
}
function RiskChart({items=[]}){
  const max=Math.max(1,...items.map(x=>Number(x.bajos)+Number(x.agotados)))
  return <div className="space-y-4">
    <div className="flex gap-4 text-xs"><span className="inline-flex items-center gap-2"><i className="w-3 h-3 bg-amber-500 rounded-sm"/> Stock bajo</span><span className="inline-flex items-center gap-2"><i className="w-3 h-3 bg-rose-500 rounded-sm"/> Agotados</span></div>
    {items.map(x=>{const Icon=serviceIcon(x.nombre);return <div key={x.id}>
      <div className="flex items-center justify-between gap-3 text-sm mb-1.5"><span className="flex gap-2 items-center font-medium text-slate-700 dark:text-slate-100"><Icon size={15}/>{x.nombre}</span><span className="text-slate-500 dark:text-slate-300 tabular-nums">{number(Number(x.bajos)+Number(x.agotados))}</span></div>
      <div className="h-3 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden flex"><div className="h-full bg-amber-500" style={{width:`${100*x.bajos/max}%`}}/><div className="h-full bg-rose-500" style={{width:`${100*x.agotados/max}%`}}/></div>
    </div>})}
    {!items.length&&<p className="text-sm text-slate-500 dark:text-slate-300">Sin inventarios activos.</p>}
  </div>
}
function StatusDonut({estados={}}){
  const agotados=Number(estados.agotados||0),bajos=Number(estados.bajos||0),normales=Math.max(0,Number(estados.normales||0)),total=agotados+bajos+normales
  const values=[{n:'Normal',v:normales,c:'#10b981'},{n:'Stock bajo',v:bajos,c:'#f59e0b'},{n:'Sin existencia',v:agotados,c:'#ef4444'}]
  const length=2*Math.PI*62;let offset=0
  return <div className="flex flex-col sm:flex-row items-center gap-5 mt-2">
    <svg viewBox="0 0 160 160" width="180" height="180" role="img" aria-label={`Productos normales ${normales}, bajos ${bajos}, agotados ${agotados}`}>
      <circle cx="80" cy="80" r="62" stroke="#e2e8f0" strokeWidth="17" fill="none"/>
      {values.map(v=>{const dash=total?length*v.v/total:0;const el=<circle key={v.n} cx="80" cy="80" r="62" fill="none" stroke={v.c} strokeWidth="17" strokeDasharray={`${dash} ${length-dash}`} strokeDashoffset={-offset} transform="rotate(-90 80 80)"/>;offset+=dash;return el})}
      <text x="80" y="77" textAnchor="middle" fontSize="23" fontWeight="bold" fill="currentColor">{number(total)}</text><text x="80" y="95" fontSize="10" textAnchor="middle" fill="currentColor">artículos</text>
    </svg>
    <div className="space-y-3 min-w-0 flex-1">{values.map(x=><div key={x.n} className="flex items-center justify-between gap-3 text-sm"><span className="flex gap-2 items-center text-slate-700 dark:text-slate-100"><i className="w-3 h-3 rounded" style={{background:x.c}}/>{x.n}</span><strong className="tabular-nums">{number(x.v)}</strong></div>)}</div>
  </div>
}
function Details({tipo,mes,almacen,setTipo}){
  const [page,setPage]=useState(1),[state,setState]=useState({rows:[],total:0,error:'',loading:true})
  useEffect(()=>setPage(1),[tipo,almacen,mes])
  useEffect(()=>{
    const controller=new AbortController();let active=true;setState(s=>({...s,loading:true,error:''}))
    api.get('/inventario/dashboard/detalles',{signal:controller.signal,params:{tipo,mes,pagina:page,...(almacen==='todos'?{}:{almacen_id:almacen})}})
      .then(r=>{if(active)setState({rows:r.data.registros,total:r.data.total,error:'',loading:false})})
      .catch(()=>{if(active)setState({rows:[],total:0,error:'No se pudo consultar este listado.',loading:false})})
    return ()=>{active=false;controller.abort()}
  },[tipo,mes,almacen,page])
  const movimientos=tipo==='entrada'||tipo==='salida'
  return <section id="detalle-indicador" className="bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-blue-800 rounded-2xl p-4 sm:p-6 scroll-mt-4">
    <div className="flex flex-wrap justify-between items-center gap-3 mb-4"><div><h2 className="text-lg font-bold dark:text-white">{labels[tipo]}</h2><p className="text-xs text-slate-500 dark:text-slate-300">Listado filtrado · {mes} · {number(state.total)} registros</p></div><button className="btn-secondary btn-sm inline-flex gap-2 items-center" onClick={()=>setTipo('')}><X size={15}/> Cerrar detalles</button></div>
    {state.error&&<p role="alert" className="text-red-600">{state.error}</p>}
    {state.loading?<p role="status" className="text-slate-500 dark:text-slate-300">Cargando detalles…</p>:!state.rows.length?<p className="text-sm text-slate-500 py-5 dark:text-slate-300">No hay registros para este indicador y período.</p>:
    <div className="overflow-x-auto"><table className="w-full text-sm min-w-[650px]"><thead><tr className="text-left bg-slate-50 dark:bg-slate-700 text-slate-600 dark:text-slate-200"><th className="p-3">Artículo</th><th className="p-3">Servicio</th><th className="p-3">{movimientos?'Cantidad':'Existencia'}</th><th className="p-3">{movimientos?'Fecha':'Mínimo'}</th><th className="p-3">Acción</th></tr></thead><tbody className="divide-y divide-slate-200 dark:divide-slate-700">{state.rows.map((r,i)=><tr key={r.id??r.item_id??i}><td className="p-3 font-medium">{r.producto}</td><td className="p-3">{r.almacen}</td><td className="p-3 tabular-nums">{number(movimientos?r.cantidad:r.stock_actual)} {r.unidad}</td><td className="p-3">{movimientos?String(r.fecha).slice(0,10):number(r.stock_minimo)}</td><td className="p-3"><Link className="text-blue-600 dark:text-blue-300 font-semibold inline-flex gap-1 items-center" to={`/inventario?almacen_id=${r.almacen_id}&buscar=${encodeURIComponent(r.producto)}`}><ExternalLink size={14}/> Abrir</Link></td></tr>)}</tbody></table></div>}
    {state.total>50&&<div className="flex justify-end items-center gap-2 mt-4"><button className="btn-secondary btn-sm" disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft size={15}/> Anterior</button><span className="text-sm text-slate-500 dark:text-slate-300">{page} / {Math.ceil(state.total/50)}</span><button className="btn-secondary btn-sm" disabled={page*50>=state.total} onClick={()=>setPage(p=>p+1)}>Siguiente <ChevronRight size={15}/></button></div>}
  </section>
}
export default function DashboardInventarios(){
  const [params,setParams]=useSearchParams()
  const {user,puedeEditar,puedeVer}=useAuth()
  const mes=getYearMonth(params.get('mes'))
  const almacen=params.get('almacen_id')||'todos'
  const detalle=Object.hasOwn(labels,params.get('detalle'))?params.get('detalle'):''
  const [almacenes,setAlmacenes]=useState([])
  const [cache,setCache]=useState({})
  const [loading,setLoading]=useState(true)
  const [errorRequest,setErrorRequest]=useState(null)
  const [errorServicios,setErrorServicios]=useState('')
  const [revision,setRevision]=useState(0)
  const [analisis,setAnalisis]=useState(false)
  useLiveRefresh(['inventario','solicitudes'], () => setRevision(v=>v+1))
  useEffect(()=>{api.get('/inventario/almacenes').then(r=>setAlmacenes(r.data||[])).catch(()=>setErrorServicios('No se pudieron consultar los servicios.'))},[])
  const clave=almacen+'|'+mes
  const loaded=cache[clave]
  const data=loaded?.data||null
  const error=errorRequest?.clave===clave?errorRequest.message:''
  const vigente=Boolean(loaded)
  useEffect(()=>{
    const controller=new AbortController();let active=true
    setLoading(true);setErrorRequest(null)
    api.get('/inventario/dashboard',{signal:controller.signal,params:{mes,...(almacen==='todos'?{}:{almacen_id:almacen})}})
      .then(r=>{if(active)setCache(prev=>Object.fromEntries([...Object.entries(prev).filter(([k])=>k!==clave),[clave,{data:r.data,hora:new Date()}]].slice(-24)))})
      .catch(e=>{if(active&&!controller.signal.aborted&&e.code!=='ERR_CANCELED')setErrorRequest({clave,message:'No se pudieron actualizar los indicadores. Puedes reintentar.'})})
      .finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false;controller.abort()}
  },[almacen,mes,revision])
  const actualizar=(newMes,newAlmacen,newDetalle)=>{
    const p=new URLSearchParams();p.set('mes',newMes);if(newAlmacen!=='todos')p.set('almacen_id',newAlmacen);if(newDetalle)p.set('detalle',newDetalle)
    if(p.toString()!==params.toString()){if(newAlmacen!==almacen||newMes!==mes){setErrorRequest(null);setLoading(true)}setParams(p,{preventScrollReset:true})}
  }
  const rows=data?.almacenes||[]
  const totals=useMemo(()=>rows.reduce((a,r)=>({productos:a.productos+Number(r.productos),bajos:a.bajos+Number(r.bajos),agotados:a.agotados+Number(r.agotados),entradas:a.entradas+Number(r.entradas),salidas:a.salidas+Number(r.salidas)}),{productos:0,bajos:0,agotados:0,entradas:0,salidas:0}),[rows])
  const selected=almacenes.find(x=>String(x.id)===String(almacen))
  const status=data?.estados||{normales:totals.productos-totals.bajos-totals.agotados,bajos:totals.bajos,agotados:totals.agotados}
  const cards=[['Artículos activos',totals.productos,Package,'activos'],['Stock bajo',totals.bajos,AlertTriangle,'bajo'],['Sin existencia',totals.agotados,AlertTriangle,'agotado'],['Entradas en el mes',totals.entradas,ArrowDownCircle,'entrada'],['Salidas en el mes',totals.salidas,ArrowUpCircle,'salida'],['Sin movimiento en el mes',data?.sin_movimiento||0,SearchX,'sin_movimiento']]
  const base=`/inventario${almacen==='todos'?'':`?almacen_id=${encodeURIComponent(almacen)}`}`
  const actionUrl=action=>base+(base.includes('?')?'&':'?')+`accion=${action}`
  const cocina=almacen!=='todos'&&/cocina/i.test(selected?.nombre||'')
  const scope=almacen
  const scopeCocina=rows.some(r=>/cocina/i.test(r.nombre))
  return <main className="max-w-[1750px] mx-auto space-y-5 pb-10">
    <PageHeader icon={HeaderIcon} title="Dashboard de inventarios" eyebrow="Hostería · Inventarios"><div className="flex flex-wrap gap-2 items-center"><MiniCalendar mode="month" value={mes} onSelect={v=>actualizar(v,almacen,'')}/><button className="btn-secondary" disabled={loading} aria-label="Actualizar" title="Actualizar" onClick={()=>setRevision(v=>v+1)}><RefreshCw size={17}/></button>{selected&&<Link className="btn-secondary" to={base}><Warehouse size={17}/> Existencias</Link>}{puedeVer('inventario_reportes')&&puedeVer('inventario')&&<Link className="btn-secondary" to={`/inventario/reportes${selected?'?almacen_id='+selected.id:''}`}><ClipboardList size={17}/> Reportes</Link>}{['admin','jefe_hosteria'].includes(user?.rol)&&<Link className="btn-secondary" to="/historico?servicio=Inventarios"><BarChart3 size={17}/> Comparar años</Link>}</div></PageHeader>
    <nav className="flex flex-wrap gap-2" aria-label="Seleccionar inventario">
      <button aria-pressed={almacen==='todos'} className={`px-4 py-2.5 rounded-xl font-semibold text-sm border ${almacen==='todos'?'bg-blue-600 text-white border-blue-600':'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`} onClick={()=>actualizar(mes,'todos','')}><Layers3 size={17} className="inline mr-2"/>Todos</button>
      {almacenes.map(a=>{const Icon=serviceIcon(a.nombre);return <button key={a.id} aria-pressed={String(almacen)===String(a.id)} onClick={()=>actualizar(mes,String(a.id),'')} className={`inline-flex gap-2 items-center px-4 py-2.5 rounded-xl font-semibold text-sm border ${String(almacen)===String(a.id)?'bg-blue-600 border-blue-600 text-white':'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`}><Icon size={17}/>{a.nombre}</button>})}
    </nav>
    <div className="flex flex-wrap gap-2 items-center justify-between min-h-8"><div className="flex flex-wrap gap-2">{selected&&puedeEditar('inventario')&&<>{(!cocina||puedeVer('pedidos_cocina'))&&<Link className="btn-secondary btn-sm" to={cocina?'/cocina/solicitudes':actionUrl('entrada')}>{cocina?'Recepción':'Entrada'}</Link>}<Link className="btn-secondary btn-sm" to={actionUrl('salida')}>Salida</Link></>}{puedeVer('inventario')&&<Link className="btn-secondary btn-sm" to={`/inventario/movimientos${selected?'?almacen_id='+selected.id:''}`}>Movimientos</Link>}</div><span role="status" className="text-xs text-slate-600 dark:text-slate-300">{error?'Sin actualizar':loading||!vigente?'Actualizando…':`Actualizado ${loaded.hora.toLocaleTimeString('es-HN',{timeZone:'America/Tegucigalpa',hour:'2-digit',minute:'2-digit'})}`}</span></div>
    {errorServicios&&<div role="alert" className="card p-3 text-sm text-red-700 dark:text-red-300">{errorServicios}</div>}
    {error&&!loading&&<div role="alert" className="card p-3 flex flex-wrap items-center justify-between gap-2 text-sm text-red-700 dark:text-red-300"><span>{error}</span><button className="btn-secondary btn-sm" onClick={()=>setRevision(v=>v+1)}>Reintentar</button></div>}
    <HistoricoResumen servicio="Inventarios" indicador={selected?({1:"inv_limpieza_entrada",2:"inv_cocina_entrada",3:"inv_sastreria_entrada",4:"inv_lavanderia_entrada"}[selected.id]||""):""}/>
    <StableResults pending={loading||!data&&!error} hasData={!!data}>
    {!data&&<div className="space-y-5" aria-busy={!error}>
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">{cards.filter(c=>c[3]!=='sin_movimiento').map(([label,,Icon,type])=><StatCard key={type} label={label} value="—" icon={Icon} tone="text-slate-500 dark:text-slate-400"/>)}</div>
      <div className="grid lg:grid-cols-2 gap-4">{['Entradas y salidas','Stock crítico por servicio'].map(title=><section key={title} className="card p-4 sm:p-6 min-h-[300px]"><h2 className="font-bold">{title}</h2><div aria-hidden="true" className="mt-5 h-52 rounded-xl bg-slate-100 dark:bg-slate-700/40"/></section>)}</div>
    </div>}
    {data&&<div className="space-y-5" aria-busy={loading}>
      <fieldset disabled={!vigente} className="min-w-0 space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">{cards.filter(c=>c[3]!=='sin_movimiento').map(([label,count,Icon,type])=><Metric key={type} label={label} count={count} Icon={Icon} type={type} onClick={v=>actualizar(mes,almacen,v)}/>)}</div>
      {detalle&&vigente&&<Details tipo={detalle} mes={mes} almacen={almacen} setTipo={v=>actualizar(mes,almacen,v)}/>}
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Entradas y salidas" sub="Operaciones · últimos seis meses" Icon={TrendingUp}><TrendChart items={data.tendencia||[]}/></Panel>
        <Panel title="Stock crítico por servicio" sub="Existencias actuales" Icon={AlertTriangle}><RiskChart items={rows}/></Panel>
      </div>
      <button type="button" className="btn-secondary w-full justify-between" aria-expanded={analisis} onClick={()=>setAnalisis(v=>!v)}><span> {analisis?'Ocultar análisis detallado':'Ver análisis detallado'}</span><BarChart3 size={17}/></button>
      {analisis&&<div className="space-y-4">
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Operaciones por servicio" sub="Operaciones del mes" Icon={BarChart3}><MovementChart items={rows} onSelect={(id,tipo)=>vigente&&actualizar(mes,String(id),tipo)}/></Panel>
        <Metric label="Sin movimiento en el mes" count={data.sin_movimiento||0} Icon={SearchX} type="sin_movimiento" onClick={v=>actualizar(mes,almacen,v)}/>
      </div>
      <div className="grid lg:grid-cols-2 gap-4">
        <Panel title="Distribución del inventario" sub="Existencias actuales" Icon={Layers3}><StatusDonut estados={status}/></Panel>
        {scopeCocina&&<Panel title="Valor histórico de Cocina" sub="Valoración según costos históricos PEPS registrados en Cocina" Icon={Wallet}>
          {scopeCocina?<><div className="text-2xl sm:text-3xl font-bold mt-6">{money(data.valor_cocina)}</div>{data.pendientes_valoracion_cocina>0&&<p className="mt-3 text-sm font-semibold text-amber-700 dark:text-amber-300">{data.pendientes_valoracion_cocina} artículo(s) sin valoración histórica completa; el importe es parcial.</p>}</>:<p className="text-sm text-slate-500 mt-4 dark:text-slate-300">Este servicio no dispone todavía de valoración PEPS.</p>}
          {puedeVer('pedidos_cocina')&&<Link className="mt-5 inline-flex gap-2 items-center text-blue-700 dark:text-blue-300 font-semibold text-sm" to="/cocina/solicitudes"><ClipboardList size={17}/> Solicitudes de Cocina</Link>}
        </Panel>}
      </div>
      {scope!=='todos' && scopeCocina && <Panel title="Clasificación de Cocina"  Icon={Layers3}>
        <div className="grid gap-3 sm:grid-cols-3">
          {[{key:'perecederos',name:'Perecederos'},{key:'abarroteria',name:'Abarrotería'},{key:'pendiente',name:'Pendientes de clasificar'}].map(c=><div key={c.key} className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900/40"><p className="text-sm text-slate-600 dark:text-slate-300">{c.name}</p><p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{number((data.clasificaciones_cocina||[]).find(r=>r.clasificacion===c.key)?.articulos||0)}</p></div>)}
        </div>
        <Link to={`/inventario${scope==='todos'?'':`?almacen_id=${scope}`}`} className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-600 dark:text-blue-300"><ExternalLink size={15}/> Clasificar artículos en inventario</Link>
      </Panel>}
      <Panel title="Productos con más salidas" sub="Diez productos · operaciones del mes" Icon={TableProperties}>
        {!data.top_consumo?.length?<p className="text-sm text-slate-500 py-3 dark:text-slate-300">Sin salidas en este período.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[580px] text-sm"><thead><tr className="text-left text-slate-500 dark:text-slate-300 border-b dark:border-slate-700"><th className="p-2">Producto</th><th className="p-2">Servicio</th><th className="p-2 text-right">Operaciones</th><th className="p-2 text-right">Cantidad</th></tr></thead><tbody className="divide-y dark:divide-slate-700">{data.top_consumo.map((x,i)=><tr key={x.id}><td className="p-2"><span className="text-slate-400 mr-2">{i+1}.</span>{x.producto}</td><td className="p-2">{x.almacen}</td><td className="p-2 text-right tabular-nums">{number(x.operaciones)}</td><td className="p-2 text-right tabular-nums">{number(x.cantidad)} {x.unidad}</td></tr>)}</tbody></table></div>}
      </Panel>
      </div>}
      </fieldset>
    </div>}
    </StableResults>
  </main>
}
