import ModuleReportButton from '../components/ModuleReportButton'
import HistoricoResumen from '../components/HistoricoResumen'
import { WashingMachine as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '../context/AuthContext'
import api from '../lib/api'
import MiniCalendar from '../components/MiniCalendar'
import {WashingMachine,Scissors,SprayCan,ArrowLeftRight,Warehouse,Save,RefreshCw,ClipboardList,AlertTriangle,Shirt,BarChart3} from 'lucide-react'
import {hoyLocal} from '../lib/fecha'
const month=()=>hoyLocal().slice(0,7)
const types={
 lavanderia:[['ropa_recibida','Ropa recibida'],['ropa_entregada','Ropa entregada'],['ropa_faltante','Faltantes de ropa'],['ropa_baja','Bajas de ropa'],['procesado_libras','Ropa limpia procesada (libras)']],
 sastreria:[['confeccion','Confección'],['reparacion','Reparación'],['entrega_trabajo','Entrega de trabajo'],['desperdicio','Desperdicio (unidades)']]
}
const units={ropa_recibida:'piezas',ropa_entregada:'piezas',ropa_faltante:'piezas',ropa_baja:'piezas',procesado_libras:'libras',confeccion:'piezas',reparacion:'piezas',entrega_trabajo:'piezas',desperdicio:'unidades'}
const labels=Object.fromEntries([...types.lavanderia,...types.sastreria])
export default function OperacionesHosteria(){
 const {user}=useAuth()
 const [servicio,setServicio]=useState('limpieza'),[mes,setMes]=useState(month()),[info,setInfo]=useState(null),[error,setError]=useState(''),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false)
 const [f,setF]=useState({tipo:'ropa_recibida',fecha:hoyLocal(),departamento:'',descripcion:'',cantidad:'',referencia:'',observaciones:''})
 const cargar=async()=>{
  setError('');try{const {data}=await api.get(servicio==='limpieza'?'/hosteria/consumo-limpieza':`/hosteria/operaciones/${servicio}`,{params:{mes}});setInfo(data)}
  catch(e){setError(e.response?.data?.error||'No se pudieron consultar los registros');setInfo(null)}
 }
 useEffect(()=>{cargar()},[servicio,mes])
 const elegir=s=>{setServicio(s);setInfo(null);setMsg('');setError('');setF({tipo:types[s]?.[0]?.[0]||'',fecha:hoyLocal(),departamento:'',descripcion:'',cantidad:'',referencia:'',observaciones:''})}
 const guardar=async()=>{
  setBusy(true);setError('');setMsg('')
  try{await api.post(`/hosteria/operaciones/${servicio}`,{...f,cantidad:Number(f.cantidad)});setMsg('Registro operativo guardado. No se ha modificado el stock de materiales.');setF(x=>({...x,descripcion:'',cantidad:'',referencia:'',observaciones:''}));await cargar()}
  catch(e){setError(e.response?.data?.error||'No se pudo guardar el registro')}
  finally{setBusy(false)}
 }
 const summary=info?.resumen||[]
 return <main className="mx-auto max-w-[1650px] space-y-5 pb-10 text-slate-800 dark:text-slate-100">
  <PageHeader icon={HeaderIcon} title="Control operativo por servicio" eyebrow="Hostería"><ModuleReportButton key={servicio} type={servicio} initial={{periodo:mes,desde:mes+'-01',hasta:mes+'-'+String(new Date(Number(mes.slice(0,4)),Number(mes.slice(5,7)),0).getDate()).padStart(2,'0')}}/>{['admin','jefe_hosteria'].includes(user?.rol)&&<Link className="btn-secondary" to={'/historico?servicio='+({limpieza:'Limpieza',lavanderia:'Lavandería',sastreria:'Sastrería'}[servicio]||'')}><BarChart3 size={17}/> Comparar años</Link>}</PageHeader>
  <div className="flex flex-wrap gap-2">
   {[['limpieza','Limpieza',SprayCan],['lavanderia','Lavandería',WashingMachine],['sastreria','Sastrería',Scissors]].map(([id,title,Icon])=><button key={id} className={`inline-flex items-center gap-2 rounded-xl border px-4 py-3 font-semibold text-sm ${servicio===id?'bg-blue-700 border-blue-700 text-white':'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700'}`} onClick={()=>elegir(id)}><Icon size={18}/>{title}</button>)}
  </div>
  <HistoricoResumen servicio={ {limpieza:"Limpieza",lavanderia:"Lavandería",sastreria:"Sastrería"}[servicio] }/>
  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4">
   <div className="flex items-center gap-2"><BarChart3 size={19} className="text-blue-600"/><span className="font-semibold">{servicio==='limpieza'?'Consumo por departamento':servicio==='lavanderia'?'Control de ropa hospitalaria':'Confecciones y reparaciones'}</span></div>
   <div className="flex items-center gap-2"><span className="text-sm text-slate-500 dark:text-slate-300">Mes</span><MiniCalendar mode="month" value={mes} onSelect={setMes}/></div>
  </div>
  {error&&<p role="alert" className="rounded-xl border border-red-200 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300 p-3">{error}</p>}
  {msg&&<p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300 p-3">{msg}</p>}
  <div className="flex flex-wrap gap-2 items-center"><Link className="btn-secondary inline-flex items-center gap-2" to={`/inventario?almacen_id=${servicio==='limpieza'?1:servicio==='sastreria'?3:4}`}><Warehouse size={17}/> Abrir inventario de insumos</Link><button className="btn-secondary" onClick={cargar}><RefreshCw size={16}/> Actualizar datos</button></div>
  {servicio==='limpieza'?<section className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-6 bg-white dark:bg-slate-800 space-y-3">
    <h2 className="flex items-center gap-2 font-bold text-lg"><SprayCan size={20}/> Consumo por departamento y producto</h2>
    <p className="text-sm text-slate-500 dark:text-slate-300">Estas cantidades se obtienen de las salidas registradas en Inventario de Limpieza. El departamento receptor se solicita en cada nueva salida. No se genera una requisición interna adicional.</p>
    <div className="overflow-x-auto"><table className="min-w-[620px] w-full text-sm"><thead className="bg-slate-50 dark:bg-slate-900 text-left"><tr>{['Departamento','Artículo','Unidad','Cantidad entregada','Operaciones'].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{(info?.registros||[]).map((r,i)=><tr key={i} className="border-t border-slate-200 dark:border-slate-700"><td className="p-3">{r.departamento}</td><td className="p-3 font-medium">{r.producto}</td><td className="p-3">{r.unidad}</td><td className="p-3 tabular-nums">{Number(r.cantidad).toLocaleString('es-HN')}</td><td className="p-3 tabular-nums">{r.operaciones}</td></tr>)}</tbody></table>{!info?.registros?.length&&<p className="p-5 text-sm text-slate-500 dark:text-slate-300">No hay salidas para este período.</p>}</div>
   </section>:
   <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)] gap-5 items-start">
    <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 sm:p-6 space-y-4">
      <h2 className="flex gap-2 items-center font-bold text-lg"><Shirt size={20}/> Nuevo registro operativo</h2>
      <p className="text-sm text-slate-500 dark:text-slate-300">Esta sección registra {servicio==='lavanderia'?'ropa, faltantes y peso procesado':'trabajos, entregas y desperdicios'}. Los materiales continúan controlándose en su propio inventario.</p>
      <div><label className="label" htmlFor="operacion-tipo">Tipo de operación</label><select id="operacion-tipo" className="input" value={f.tipo} onChange={e=>setF(x=>({...x,tipo:e.target.value}))}>{types[servicio].map(([key,title])=><option value={key} key={key}>{title}</option>)}</select></div>
      <div className="grid sm:grid-cols-2 gap-3"><div><label className="label" htmlFor="operacion-fecha">Fecha</label><input id="operacion-fecha" type="date" className="input" value={f.fecha} onChange={e=>setF(x=>({...x,fecha:e.target.value}))}/></div><div><label className="label" htmlFor="operacion-cantidad">Cantidad ({units[f.tipo]})</label><input id="operacion-cantidad" type="number" className="input" min="0.01" max="999999" step="0.01" value={f.cantidad} onChange={e=>setF(x=>({...x,cantidad:e.target.value}))}/></div></div>
      <div><label className="label" htmlFor="operacion-departamento">Departamento</label><input id="operacion-departamento" maxLength={140} className="input" value={f.departamento} onChange={e=>setF(x=>({...x,departamento:e.target.value}))} placeholder="Ingresar departamento"/></div>
      <div><label className="label" htmlFor="operacion-desc">Descripción de ropa o trabajo</label><input id="operacion-desc" maxLength={200} className="input" value={f.descripcion} onChange={e=>setF(x=>({...x,descripcion:e.target.value}))} placeholder={servicio==='lavanderia'?'Describir ropa recibida o entregada':'Describir trabajo realizado'}/></div>
      <div className="grid sm:grid-cols-2 gap-3"><div><label className="label" htmlFor="operacion-ref">Referencia (opcional)</label><input id="operacion-ref" maxLength={80} className="input" value={f.referencia} onChange={e=>setF(x=>({...x,referencia:e.target.value}))}/></div><div><label className="label" htmlFor="operacion-observ">Observaciones</label><input id="operacion-observ" maxLength={500} className="input" value={f.observaciones} onChange={e=>setF(x=>({...x,observaciones:e.target.value}))}/></div></div>
      <button className="btn-primary w-full justify-center" disabled={busy||!f.tipo||!f.fecha||f.departamento.trim().length<2||f.descripcion.trim().length<2||Number(f.cantidad)<=0} onClick={guardar}><Save size={18}/> {busy?'Guardando…':'Registrar operación'}</button>
    </section>
    <section className="rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-4 sm:p-6 space-y-4">
     <h2 className="font-bold text-lg flex items-center gap-2"><ArrowLeftRight size={20}/> Resumen del mes</h2>
     <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">{summary.map((x,i)=><div key={i} className="rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700 p-3"><p className="text-xs text-slate-500 dark:text-slate-300">{labels[x.tipo]||x.tipo}</p><p className="text-lg font-bold tabular-nums mt-1">{Number(x.cantidad).toLocaleString('es-HN')} <span className="text-xs font-normal">{x.unidad}</span></p></div>)}</div>
     <div className="overflow-x-auto"><table className="min-w-[660px] w-full text-sm"><thead className="bg-slate-50 dark:bg-slate-900 text-left"><tr>{['Fecha','Tipo','Descripción','Departamento','Cantidad','Responsable'].map(x=><th className="p-3" key={x}>{x}</th>)}</tr></thead><tbody>{(info?.registros||[]).map(r=><tr key={r.id} className="border-t border-slate-200 dark:border-slate-700"><td className="p-3">{String(r.fecha).slice(0,10)}</td><td className="p-3">{labels[r.tipo]||r.tipo}</td><td className="p-3 font-medium">{r.descripcion}</td><td className="p-3">{r.departamento}</td><td className="p-3">{Number(r.cantidad).toLocaleString('es-HN')} {r.unidad}</td><td className="p-3">{r.responsable}</td></tr>)}</tbody></table>{!info?.registros?.length&&<p className="p-5 text-sm text-slate-500 dark:text-slate-300">Aún no hay registros para este período.</p>}</div>
     <p className="text-xs text-slate-500 dark:text-slate-400 flex gap-2 items-start"><AlertTriangle size={15} className="shrink-0"/> El registro operativo no altera automáticamente existencias. La entrega o consumo de materiales debe reflejarse mediante movimientos del inventario correspondiente.</p>
    </section>
   </div>}
 </main>
}
