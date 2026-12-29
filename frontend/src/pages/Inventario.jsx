import { ClipboardList as HslClipboardList, Building2 as HslBuilding2, ReceiptText as HslReceiptText } from 'lucide-react'
import { Warehouse as HeaderIcon } from 'lucide-react'
import {PageHeader,StatCard} from '../components/PanelUI'
import useLiveRefresh from '../lib/useLiveRefresh'
import { notify, askConfirm } from '../components/Feedback'
import DocumentosAdjuntos from '../components/DocumentosAdjuntos'
import { useState, useEffect, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import api from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { PackagePlus, PackageMinus, History, AlertTriangle, Plus, FileSpreadsheet, FileText, ArrowUpCircle, ArrowDownCircle, Pencil, Trash2, FolderCog, Package, Search, SlidersHorizontal, Layers3, CheckCircle2, ChevronDown, RefreshCw, Warehouse, UtensilsCrossed, Shirt, SprayCan, LayoutGrid, List, X, ClipboardList, Download, Save, CalendarDays, Building2, ReceiptText, Paperclip as PaperclipIcon } from 'lucide-react'
import { hoyLocal } from '../lib/fecha'

const SOLO_LETRAS = /^[\p{L}\p{M}]+(?:[ .-]+[\p{L}\p{M}]+)*\.?$/u
const PROVEEDOR_COMERCIAL = /^(?=.*[\p{L}])[\p{L}\p{M}\p{N} .,&'()\/-]{2,150}$/u

function ModalMovimiento({ item, initialType, onClose, onDone }) {
  const today = hoyLocal()
  const [tipo, setTipo]               = useState(Number(item.almacen_id)===2?'salida':initialType||'entrada')
  const [cantidad, setCantidad]       = useState('')
  const [motivo, setMotivo]           = useState('')
  const [fechaTramite, setFechaTramite] = useState(today)
  const [numRequisicion, setNumRequisicion] = useState('')
  const [proveedor, setProveedor]     = useState('')
  const [numFactura, setNumFactura]   = useState('')
  const [facturaRecibida,setFacturaRecibida] = useState(true)
  const [fechaFactura,setFechaFactura] = useState(today)
  const [referenciaRecepcion, setReferenciaRecepcion] = useState('')
  const [departamento, setDepartamento] = useState('')
  const [proveedorError, setProveedorError] = useState('')
  const [error, setError]             = useState('')
  const [saving, setSaving]           = useState(false)

  const handleProveedor = (v) => {
    setProveedor(v)
    if (v && !PROVEEDOR_COMERCIAL.test(v)) {
      setProveedorError('Se admite razón social con letras, números, puntos o guiones')
    } else {
      setProveedorError('')
    }
  }

  const guardar = async () => {
    if (!cantidad || !Number.isFinite(Number(cantidad)) || Number(cantidad)<=0 || Math.abs(Math.round(Number(cantidad)*100)-Number(cantidad)*100)>1e-6) return setError('Ingresa una cantidad válida de hasta dos decimales')
    if (saving) return
    if (tipo==='salida' && Number(cantidad)>Number(item.stock_actual)) return setError('La cantidad supera la existencia disponible')
    if (!fechaTramite) return setError('La fecha del trámite es obligatoria')
    if (tipo === 'salida' && !numRequisicion.trim()) return setError('El número de requisición es obligatorio para salidas')
    if(tipo==='salida' && Number(item.almacen_id)===1 && departamento.trim().length<2)return setError('Indique el departamento receptor')
    if (tipo === 'entrada' && (!proveedor.trim() || !PROVEEDOR_COMERCIAL.test(proveedor.trim()))) return setError('Ingresa un proveedor válido (nombre comercial o razón social)')
    if (tipo === 'entrada' && facturaRecibida && !numFactura.trim()) return setError('La factura es obligatoria cuando se marca como recibida')
    if (tipo === 'entrada' && facturaRecibida && !fechaFactura) return setError('Indica la fecha de factura')
    if (tipo === 'entrada' && !numFactura.trim() && !referenciaRecepcion.trim()) return setError('Sin factura, registra la guía o el acta de recepción')
    if (tipo === 'entrada' && numFactura && !/^\d+(?:-\d+)*$/.test(numFactura.trim()))return setError('Factura: solo números y guiones')
    if (tipo === 'entrada' && [referenciaRecepcion].some(v=>v.trim() && !/^[\p{L}\p{N}][\p{L}\p{N} ._\/-]{0,79}$/u.test(v.trim()))) return setError('La guía o acta permite letras, números y guiones')
    setSaving(true)
    try {
      await api.post('/inventario/movimientos', {
        item_id: item.id, tipo, cantidad: parseFloat(cantidad), motivo,
        fecha_tramite: fechaTramite,
        num_requisicion: tipo === 'salida' ? numRequisicion.trim() : null,
        proveedor: tipo === 'entrada' ? (proveedor.trim() || null) : null,
        num_factura: tipo === 'entrada' && facturaRecibida ? (numFactura.trim() || null) : null,
        fecha_factura: tipo === 'entrada' && facturaRecibida ? fechaFactura : null,
        referencia_recepcion: tipo === 'entrada' ? (referenciaRecepcion.trim() || null) : null,
        departamento_destino: tipo==='salida' && Number(item.almacen_id)===1?departamento.trim():null,
      })
      onDone()
    } catch(e) { setError(e.response?.data?.error || 'Error al registrar') }
    finally { setSaving(false) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-4 sm:p-6 w-full max-w-xl shadow-2xl max-h-[92dvh] overflow-y-auto">
        <h3 className="font-bold text-lg text-slate-800 dark:text-white mb-1 flex items-center gap-2"><PackagePlus size={21} className="text-blue-600"/> Registrar movimiento</h3>
        <p className="text-sm text-slate-400 mb-5">{item.nombre} · Stock actual: <strong>{item.stock_actual} {item.unidad}</strong></p>
        {Number(item.almacen_id)===2&&<p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Las entradas de Cocina se registran desde una solicitud autorizada. Aquí puedes registrar salidas.</p>}
        <div className="space-y-4">
          <div>
            <label className="label">Tipo de movimiento</label>
            <div className="flex gap-3">
              {Number(item.almacen_id)!==2 && <button type="button" onClick={()=>setTipo('entrada')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium border transition-all flex items-center justify-center gap-2 ${tipo==='entrada'?'bg-emerald-600 text-white border-emerald-600':'btn-secondary'}`}>
                <ArrowUpCircle size={16} strokeWidth={2}/> Entrada
              </button>}
              <button type="button" onClick={()=>setTipo('salida')} className={`flex-1 py-2.5 rounded-lg text-sm font-medium border transition-all flex items-center justify-center gap-2 ${tipo==='salida'?'bg-red-500 text-white border-red-500':'btn-secondary'}`}>
                <ArrowDownCircle size={16} strokeWidth={2}/> Salida
              </button>
            </div>
          </div>
          <div>
            <label className="label">{tipo === 'entrada' ? 'Fecha de recepción *' : 'Fecha de salida *'}</label>
            <input className="input" type="date" value={fechaTramite} onChange={e=>setFechaTramite(e.target.value)}/>
          </div>
          {tipo === 'salida' && (
            <div>
              <label className="label">Número de requisición *</label>
              <input className="input" maxLength={50} value={numRequisicion} onChange={e=>setNumRequisicion(e.target.value)} placeholder="Ej. REQ-2026-015"/>
            </div>
          )}
          {tipo === 'salida' && Number(item.almacen_id)===1 && <div>
            <label className="label" htmlFor="departamento-receptor-limpieza">Departamento receptor *</label>
            <input id="departamento-receptor-limpieza" className="input" maxLength={140}
              value={departamento} onChange={e=>setDepartamento(e.target.value)}
              placeholder="Ingresar departamento receptor"/>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Permite conocer el consumo de Limpieza por departamento sin crear requisiciones internas.</p>
          </div>}
          {tipo === 'entrada' && (
            <>
              <div>
                <label className="label">Nombre del proveedor *</label>
                <input
                  className={`input ${proveedorError ? 'border-red-400 focus:ring-red-400' : ''}`}
                  value={proveedor}
                  onChange={e => handleProveedor(e.target.value)}
                  placeholder="Ingresar nombre del proveedor"
                />
                {proveedorError && (
                  <p className="text-xs text-red-500 mt-1">⚠ {proveedorError}</p>
                )}
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={facturaRecibida} onChange={e=>{setFacturaRecibida(e.target.checked);setNumFactura('')}}/> Factura recibida con los productos</label>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Desmarca únicamente si la entrega llega con guía o acta; luego podrás conciliar la factura sin aumentar existencias nuevamente.</p>
              </div>
              {facturaRecibida&&<>
                <div><label className="label" htmlFor="numero-factura-inv">Número de factura *</label><input id="numero-factura-inv" className="input" value={numFactura} onChange={e=>setNumFactura(e.target.value.replace(/[^0-9-]/g,''))} placeholder="Ej. 000-001-01-12345678" inputMode="numeric" maxLength={80}/></div>
                <div><label className="label" htmlFor="fecha-factura-inv">Fecha de factura *</label><input id="fecha-factura-inv" type="date" className="input" value={fechaFactura} onChange={e=>setFechaFactura(e.target.value)}/></div>
              </>}
              <div>
                <label className="label" htmlFor="referencia-recepcion">Guía de entrega / acta de recepción {!facturaRecibida && '*'}</label>
                <input id="referencia-recepcion" className="input" inputMode="text" maxLength={80} value={referenciaRecepcion} onChange={e=>setReferenciaRecepcion(e.target.value)} placeholder="Ej. GUIA-2026-042"/>
              </div>
            </>
          )}
          <div>
            <label className="label">Cantidad ({item.unidad})</label>
            <input className="input" type="number" min="0.01" step="0.01" value={cantidad} onChange={e=>setCantidad(e.target.value)} placeholder="0"/>
          </div>
          <div>
            <label className="label">Motivo <span className="text-slate-400 font-normal">(opcional)</span></label>
            <input className="input" value={motivo} onChange={e=>setMotivo(e.target.value)} placeholder={tipo === 'entrada' ? 'Ingresar motivo de la entrada' : 'Ingresar motivo de la salida'}/>
          </div>
          {error && <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-sm p-3 rounded-lg border border-red-200 dark:border-red-800">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="btn-secondary btn-sm">Cancelar</button>
          <button onClick={guardar} disabled={saving || !!proveedorError} className="btn-primary btn-sm inline-flex items-center gap-2"><Save size={16}/>{saving?'Guardando...':'Registrar movimiento'}</button>
        </div>
      </div>
    </div>
  )
}


// Conciliación documental sin volver a sumar existencias.
function ModalFacturasPendientes({almacenId,onClose,onDone}) {
  const [recepciones,setRecepciones]=useState([])
  const [seleccionados,setSeleccionados]=useState([])
  const [factura,setFactura]=useState('')
  const [fecha,setFecha]=useState(hoyLocal())
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  const [guardando,setGuardando]=useState(false)
  useEffect(()=>{
    let vivo=true
    api.get('/inventario/recepciones-pendientes').then(r=>{if(vivo)setRecepciones(r.data.filter(x=>Number(x.almacen_id)===Number(almacenId) || !x.almacen_id))})
      .catch(e=>{if(vivo)setError(e.response?.data?.error||'No se pudo consultar la lista')})
      .finally(()=>{if(vivo)setLoading(false)})
    return ()=>{vivo=false}
  },[almacenId])
  const marcados=recepciones.filter(x=>seleccionados.includes(x.id))
  const proveedor=marcados[0]?.proveedor||''
  const vincular=async()=>{
    if(!seleccionados.length){setError('Selecciona una o más recepciones');return}
    if(!/^\d+(?:-\d+)*$/.test(factura.trim())){setError('La factura solo admite números y guiones');return}
    if(!fecha){setError('Indica la fecha de la factura');return}
    setGuardando(true);setError('')
    try{await api.post('/inventario/facturas/vincular',{movimiento_ids:seleccionados,proveedor,num_factura:factura.trim(),fecha_factura:fecha});onDone()}
    catch(e){setError(e.response?.data?.error||'No fue posible vincular la factura')}
    finally{setGuardando(false)}
  }
  const mismoProveedor=r=>!proveedor||r.proveedor?.trim().toLocaleLowerCase('es')===proveedor.trim().toLocaleLowerCase('es')
  return <div className="fixed inset-0 z-[75] bg-black/65 flex items-center justify-center p-2 sm:p-4" role="dialog" aria-modal="true" aria-label="Conciliar facturas pendientes">
    <section className="card w-full max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden min-w-0">
      <header className="flex flex-wrap gap-2 items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-700">
        <div><h2 className="font-bold text-lg">Facturas pendientes</h2><p className="text-xs text-slate-500">Una factura puede cubrir varias entregas del mismo proveedor.</p></div>
        <button type="button" onClick={onClose} className="btn-secondary" aria-label="Cerrar"><X size={18}/></button>
      </header>
      <div className="overflow-y-auto flex-1 min-h-0 p-3 sm:p-4 space-y-2">
        {loading&&<p role="status">Cargando recepciones…</p>}
        {!loading&&!recepciones.length&&<p className="p-3 text-sm text-slate-500">No hay recepciones pendientes.</p>}
        {recepciones.map(r=><label key={r.id} className={`flex gap-3 items-start rounded-lg border p-3 text-sm ${mismoProveedor(r)?'cursor-pointer':'opacity-50'}`}>
          <input type="checkbox" className="mt-1 h-5 w-5" disabled={!mismoProveedor(r)} checked={seleccionados.includes(r.id)} onChange={e=>setSeleccionados(v=>e.target.checked?[...v,r.id]:v.filter(id=>id!==r.id))}/>
          <span className="min-w-0 flex-1"><strong className="block break-words">{r.articulo} · {r.cantidad} {r.unidad}</strong><span className="text-slate-500 block break-words">{r.proveedor} · {String(r.fecha_tramite).slice(0,10)} · {r.referencia_recepcion||'Sin referencia'}</span></span>
        </label>)}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
          <label className="text-sm">Factura<input className="input mt-1" maxLength={80} inputMode="numeric" value={factura} onChange={e=>setFactura(e.target.value.replace(/[^0-9-]/g,''))} placeholder="000-001-01-00000001"/></label>
          <label className="text-sm">Fecha de factura<input className="input mt-1" type="date" value={fecha} onChange={e=>setFecha(e.target.value)}/></label>
        </div>
        {error&&<p role="alert" className="text-red-600 text-sm">{error}</p>}
      </div>
      <footer className="flex flex-wrap gap-2 justify-end px-4 py-3 border-t border-slate-200 dark:border-slate-700">
        <button type="button" onClick={onClose} className="btn-secondary">Cancelar</button>
        <button type="button" disabled={guardando||!seleccionados.length||!factura.trim()} onClick={vincular} className="btn-primary">{guardando?'Guardando…':`Vincular ${seleccionados.length} recepciones`}</button>
      </footer>
    </section>
  </div>
}

function ModalItem({ item, categorias, almacenId, onClose, onDone }) {
  const UNIDADES_PREDEFINIDAS = ['unidad', 'libra', 'libras', 'quintal', 'fardo', 'galón', 'caja', 'litro', 'paquete', 'rollo', 'botella', 'bolsa', 'bandeja', 'saco', 'kilogramo']
  
  const [form, setForm] = useState(item || { almacen_id: almacenId, unidad: 'unidad', stock_actual: 0, stock_minimo: 5 })
  const catsFiltradas = categorias.filter(c => Number(c.almacen_id) === Number(form.almacen_id ?? almacenId))
  const esCocina = /cocina/i.test(categorias.find(c=>c.id===Number(form.categoria_id))?.almacen_nombre || categorias.find(c=>Number(c.almacen_id) === Number(form.almacen_id ?? almacenId))?.almacen_nombre || '')
  const [selectUnidad, setSelectUnidad] = useState(
    form.unidad && UNIDADES_PREDEFINIDAS.includes(form.unidad.toLowerCase()) ? form.unidad.toLowerCase() : 'otro'
  )
  const [otroValor, setOtroValor] = useState(
    form.unidad && UNIDADES_PREDEFINIDAS.includes(form.unidad.toLowerCase()) ? '' : form.unidad || ''
  )
  const [error, setError] = useState('')

  const guardar = async () => {
    if (!form.nombre?.trim() || !form.categoria_id) return setError('Nombre y categoría son obligatorios')
    if (String(form.stock_minimo??'').trim()==='' || !Number.isFinite(Number(form.stock_minimo)) || Number(form.stock_minimo)<0) return setError('El stock mínimo debe ser un número igual o mayor a cero')
    if (!item && (String(form.stock_actual??'').trim()==='' || !Number.isFinite(Number(form.stock_actual)) || Number(form.stock_actual)<0)) return setError('El stock inicial debe ser un número igual o mayor a cero')
    
    const finalUnidad = selectUnidad === 'otro' ? (otroValor.trim() || 'unidad') : selectUnidad
    const dataToSend = { ...form, unidad: finalUnidad, almacen_id: form.almacen_id || almacenId, clasificacion_cocina: esCocina ? (form.clasificacion_cocina || null) : null }

    try {
      if (item) await api.put(`/inventario/items/${item.id}`, dataToSend)
      else await api.post('/inventario/items', dataToSend)
      onDone()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar') }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="card p-4 sm:p-6 w-full max-w-xl shadow-2xl max-h-[92dvh] overflow-y-auto">
        <h3 className="font-bold text-lg text-slate-800 dark:text-white mb-5 flex items-center gap-2"><Package size={21} className="text-blue-600"/>{item?'Editar artículo':'Nuevo artículo'}</h3>
        <div className="space-y-4">
          <div>
            <label className="label">Categoría *</label>
            <select className="input" value={form.categoria_id||''} onChange={e=>setForm({...form,categoria_id:parseInt(e.target.value)})}>
              <option value="">Seleccionar...</option>
              {catsFiltradas.map(c=><option key={c.id} value={c.id}>{c.nombre} ({c.tipo})</option>)}
            </select>
            {!catsFiltradas.length && (
              <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">No hay categorías en este inventario. Contacte al administrador.</p>
            )}
          </div>
          {esCocina && <div>
            <label className="label">Clasificación principal · Cocina</label>
            <select className="input" value={form.clasificacion_cocina||''} onChange={e=>setForm({...form, clasificacion_cocina:e.target.value||null})}>
              <option value="">Pendiente de clasificar</option>
              <option value="perecederos">Perecederos</option>
              <option value="abarroteria">Abarrotería</option>
            </select>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-300">Esta selección no modifica existencias ni precios.</p>
          </div>}
          <div>
            <label className="label">Nombre *</label>
            <input className="input" value={form.nombre||''} onChange={e=>setForm({...form,nombre:e.target.value})} placeholder="Ingresar nombre del artículo"/>
          </div>
          <div>
            <label className="label">Descripción</label>
            <input className="input" value={form.descripcion||''} onChange={e=>setForm({...form,descripcion:e.target.value})} placeholder="Opcional"/>
          </div>
          
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Unidad</label>
              <select className="input" value={selectUnidad} onChange={e=>setSelectUnidad(e.target.value)}>
                {UNIDADES_PREDEFINIDAS.map(u=>(
                  <option key={u} value={u}>{u.charAt(0).toUpperCase() + u.slice(1)}</option>
                ))}
                <option value="otro">Otro (Escribir)...</option>
              </select>
            </div>
            {selectUnidad === 'otro' && (
              <div>
                <label className="label">Nombre de unidad</label>
                <input className="input" value={otroValor} onChange={e=>setOtroValor(e.target.value)} placeholder="Ingresar unidad de medida" required/>
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {!item && (
              <div>
                <label className="label">Stock inicial</label>
                <input className="input" type="number" min="0" step="0.01" value={form.stock_actual??0} onChange={e=>setForm({...form,stock_actual:e.target.value})}/>
              </div>
            )}
            <div className={item ? "col-span-2" : ""}>
              <label className="label">Stock mínimo</label>
              <input className="input" type="number" min="0" step="0.01" value={form.stock_minimo??5} onChange={e=>setForm({...form,stock_minimo:e.target.value})}/>
            </div>
          </div>
          
          {error && <div className="bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-400 text-sm p-3 rounded-lg border border-red-200 dark:border-red-800">{error}</div>}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button onClick={onClose} className="btn-secondary btn-sm">Cancelar</button>
          <button onClick={guardar} className="btn-primary btn-sm inline-flex items-center gap-2"><Save size={16}/> Guardar artículo</button>
        </div>
      </div>
    </div>
  )
}

function ModalHistorial({ item, almacenId, onClose }) {
  const [movs, setMovs] = useState([])
  const [tipoFiltro,setTipoFiltro]=useState('todos')
  const visibles=movs.filter(m=>tipoFiltro==='todos'||m.tipo===tipoFiltro)
  const [movimientoAdjuntos, setMovimientoAdjuntos] = useState(null)
  const [search, setSearch] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [loading, setLoading] = useState(false)
  const [errorFiltro,setErrorFiltro] = useState('')
  const [filtrosAplicados,setFiltrosAplicados] = useState(false)

  const cargarMovimientos = async () => {
    setLoading(true)
    try {
      if (item) {
        const r = await api.get(`/inventario/items/${item.id}/movimientos`)
        setMovs(r.data)
      } else {
        const r = await api.get('/inventario/movimientos', {
          params: { search, desde, hasta, almacen_id: almacenId || undefined }
        })
        setMovs(r.data)
      }
      setErrorFiltro('')
      setFiltrosAplicados(true)
    } catch (e) {
      setErrorFiltro(e.response?.data?.error||'No se pudo consultar el historial')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    cargarMovimientos()
  }, [item])

  const handleBuscar = (e) => {
    e.preventDefault()
    if(desde&&hasta&&desde>hasta){setErrorFiltro('La fecha inicial no puede ser posterior a la final');return}
    cargarMovimientos()
  }

  const handleLimpiar = () => {
    setSearch('')
    setDesde('')
    setHasta('')
    setLoading(true)
    api.get('/inventario/movimientos', {
      params: { search: '', desde: '', hasta: '', almacen_id: almacenId || undefined }
    }).then(r => {setMovs(r.data);setErrorFiltro('');setFiltrosAplicados(false)}).catch(e=>setErrorFiltro(e.response?.data?.error||'Error al limpiar filtros')).finally(() => setLoading(false))
  }

  return (
    <>
    {movimientoAdjuntos&&<div className="fixed inset-0 z-[60] bg-black/70 flex items-center justify-center p-3" role="dialog" aria-modal="true"><div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto"><div className="flex justify-end mb-2"><button className="btn-secondary" onClick={()=>setMovimientoAdjuntos(null)}><X size={17}/> Cerrar documentos</button></div><DocumentosAdjuntos entidad="inventario_movimiento" entidadId={movimientoAdjuntos}/></div></div>}
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className={`card p-6 w-full ${item ? 'max-w-lg' : 'max-w-3xl'} shadow-2xl max-h-[85dvh] overflow-y-auto flex flex-col`}>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-slate-800 dark:text-white">
              {item ? 'Historial de movimientos' : 'Historial general de inventario'}
            </h3>
            <p className="text-sm text-slate-400">
              {item ? item.nombre : 'Todos los registros de entradas y salidas'}
            </p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xl font-bold">✕</button>
        </div>

        {!item && (
          <form onSubmit={handleBuscar} className="bg-slate-50 dark:bg-slate-700/30 p-3 rounded-xl mb-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">Buscar</label>
                <input
                  className="input py-1 text-sm h-9"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Ítem, motivo, usuario..."
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">Desde</label>
                <input
                  type="date"
                  className="input py-1 text-sm h-9"
                  value={desde}
                  onChange={e => setDesde(e.target.value)}
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1 block">Hasta</label>
                <input
                  type="date"
                  className="input py-1 text-sm h-9"
                  value={hasta}
                  onChange={e => setHasta(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1 border-t border-slate-100 dark:border-slate-700/50">
              <button type="button" onClick={handleLimpiar} className="btn-secondary btn-xs h-7 px-3 text-xs">
                Limpiar
              </button>
              <button type="submit" className="btn-primary btn-xs h-7 px-3 text-xs">
                Filtrar
              </button>
            </div>
          </form>
        )}

        <label className="label">Tipo de movimiento<select className="input w-full" value={tipoFiltro} onChange={e=>setTipoFiltro(e.target.value)}><option value="todos">Todos</option><option value="entrada">Entradas</option><option value="salida">Salidas</option></select></label>
        {!item && <div className="mb-2 text-xs text-slate-500 dark:text-slate-300" aria-live="polite">{errorFiltro ? <span className="text-red-600">{errorFiltro}</span> : `Resultados: ${visibles.length} movimientos${filtrosAplicados?' · filtros aplicados':''}`}</div>}
        <div className="overflow-y-auto flex-1 space-y-2 pr-1">
          {loading ? (
            <div className="text-center py-8 text-slate-400 text-sm">Cargando movimientos...</div>
          ) : !visibles.length ? (
            <div className="text-center py-8 text-slate-400 text-sm">Sin movimientos registrados</div>
          ) : (
            visibles.map(m => (
              <div key={m.id} className={`flex items-center gap-3 p-3 rounded-lg border ${m.tipo === 'entrada' ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/40' : 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/40'}`}>
                <span className={`text-lg font-bold shrink-0 ${m.tipo === 'entrada' ? 'text-emerald-600' : 'text-red-500'}`}>
                  {m.tipo === 'entrada' ? '↑' : '↓'}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`text-sm font-bold ${m.tipo === 'entrada' ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'}`}>
                      {m.tipo === 'entrada' ? '+' : '-'}{m.cantidad} {m.item_unidad || item?.unidad || ''}
                    </span>
                    {!item && (
                      <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        ({m.item_nombre})
                      </span>
                    )}
                    <span className="text-xs text-slate-400 dark:text-slate-400">por {m.usuario_nombre}</span>
                  </div>
                  {m.motivo && <div className="text-xs text-slate-500 dark:text-slate-400 truncate">{m.motivo}</div>}
                  {m.num_requisicion && <div className="text-xs text-slate-500 dark:text-slate-400"><HslClipboardList className="hsl-inline-icon" aria-hidden="true" focusable="false"/> Req: {m.num_requisicion}</div>}
                  {m.proveedor && <div className="text-xs text-emerald-600 dark:text-emerald-400"><HslBuilding2 className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {m.proveedor}</div>}
                  {m.tipo==='entrada' && <div className="text-xs text-slate-500 dark:text-slate-400"><HslReceiptText className="hsl-inline-icon" aria-hidden="true" focusable="false"/> {m.num_factura?`Factura: ${m.num_factura}`:'Factura pendiente'} {m.referencia_recepcion?`· Guía/acta: ${m.referencia_recepcion}`:''}</div>}
                </div>
                <button type="button" title="Documentos del movimiento" aria-label="Documentos de este movimiento" className="btn-secondary btn-sm" onClick={()=>setMovimientoAdjuntos(m.id)}><PaperclipIcon size={16}/></button>
                <span className="text-xs text-slate-400 shrink-0 text-right">
                  <div>{m.fecha_tramite ? new Date(m.fecha_tramite + 'T12:00:00').toLocaleDateString('es-HN') : new Date(m.fecha).toLocaleDateString('es-HN')}</div>
                  <div className="text-[10px] opacity-70">{new Date(m.fecha).toLocaleTimeString('es-HN', { hour: '2-digit', minute: '2-digit' })}</div>
                </span>
              </div>
            ))
          )}
        </div>
        <div className="flex justify-end mt-4">
          <Link className="btn-secondary btn-sm mr-2" to={`/inventario/movimientos?${new URLSearchParams({...(almacenId?{almacen_id:almacenId}:{}),...(item?{item_id:item.id}:{})})}`}>Historial completo</Link><button onClick={onClose} className="btn-secondary btn-sm">Cerrar</button>
        </div>
      </div>
    </div>
    </>
  )
}

function ModalCategorias({ categorias, almacenId, almacenes, onClose, onChanged }) {
  const [form, setForm] = useState({ nombre:'', tipo:'producto' })
  const [editId, setEditId] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmId, setConfirmId] = useState(null)

  const catsDelAlmacen = categorias.filter(c => Number(c.almacen_id) === Number(almacenId))

  const guardar = async () => {
    if (!form.nombre.trim()) return setError('El nombre es obligatorio')
    setSaving(true); setError('')
    try {
      if (editId) await api.put(`/inventario/categorias/${editId}`, form)
      else await api.post('/inventario/categorias', { ...form, almacen_id: almacenId })
      setForm({ nombre:'', tipo:'producto' }); setEditId(null)
      onChanged()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  const abrirEditar = c => { setForm({ nombre:c.nombre, tipo:c.tipo }); setEditId(c.id); setError('') }
  const cancelar = () => { setForm({ nombre:'', tipo:'producto' }); setEditId(null); setError('') }

  const eliminar = async id => {
    try { await api.delete(`/inventario/categorias/${id}`); setConfirmId(null); onChanged() }
    catch(e) { notify(e.response?.data?.error || 'No se pudo eliminar'); setConfirmId(null) }
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      {confirmId && (
        <div className="fixed inset-0 bg-black/60 z-[60] flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar categoría?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">No se puede deshacer.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmId(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={()=>eliminar(confirmId)} className="btn-danger btn-sm">Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}
      <div className="card w-full max-w-2xl shadow-2xl max-h-[90dvh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 dark:border-slate-700">
          <h3 className="font-bold text-slate-800 dark:text-white">Categorías — {almacenes.find(a=>a.id===almacenId)?.nombre}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-xl">✕</button>
        </div>
        <div className="p-5 border-b border-slate-100 dark:border-slate-700">
          <div className="flex gap-2 flex-wrap items-end">
            <div className="flex-1 min-w-32">
              <label className="label">Nombre</label>
              <input className="input" value={form.nombre} onChange={e=>setForm({...form,nombre:e.target.value})} placeholder="Ingresar nombre de la categoría"/>
            </div>
            <div className="w-36">
              <label className="label">Tipo</label>
              <select className="input" value={form.tipo} onChange={e=>setForm({...form,tipo:e.target.value})}>
                <option value="producto">Producto</option>
                <option value="equipo">Equipo</option>
              </select>
            </div>
            <button onClick={guardar} disabled={saving} className="btn-primary btn-sm">{saving?'Guardando...':(editId?'Guardar':'Agregar')}</button>
            {editId && <button onClick={cancelar} className="btn-secondary btn-sm">Cancelar</button>}
          </div>
          {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
        </div>
        <div className="overflow-y-auto flex-1 p-5 space-y-2">
          {!catsDelAlmacen.length && <p className="text-center text-slate-400 text-sm py-6">No hay categorías en este almacén.</p>}
          {catsDelAlmacen.map(c => (
            <div key={c.id} className="flex items-center gap-3 p-2.5 bg-slate-50 dark:bg-slate-700/30 rounded-lg">
              <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{c.nombre}</span>
              <span className="text-xs text-slate-400 capitalize">{c.tipo}</span>
              <button onClick={()=>abrirEditar(c)} className="btn-secondary btn-sm"><Pencil size={12}/></button>
              <button onClick={()=>setConfirmId(c.id)} className="btn-danger btn-sm"><Trash2 size={12}/></button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export default function Inventario() {
  const { user, puedeEditar, puedeVer } = useAuth()
  const [query,setQuery] = useSearchParams()
  const initialStore = Number(query.get('almacen_id')) || 1
  const [almacenes, setAlmacenes] = useState([])
  const [almacenId, setAlmacenId] = useState(initialStore)
  const [items, setItems]         = useState([])
  const [categorias, setCategorias] = useState([])
  const [stockBajo, setStockBajo] = useState([])
  const [search, setSearch]       = useState(query.get('buscar')||'')
  const [filtroTipo, setFiltroTipo] = useState('')
  const [filtroClasificacion, setFiltroClasificacion] = useState('')
  const [seleccionados, setSeleccionados] = useState([])
  const [clasificando, setClasificando] = useState(false)
  const [filtroEstado, setFiltroEstado] = useState(query.get('stock')==='bajo'?'bajo':'todos')
  const [vista, setVista] = useState(() => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(max-width: 900px)').matches) return 'tarjetas'
    return 'tabla'
  })
  const [loadingItems, setLoadingItems] = useState(false)
  const [errorCarga, setErrorCarga] = useState('')
  const [modalItem, setModalItem] = useState(null)
  const [modalMov, setModalMov]   = useState(null)
  const [movementType,setMovementType]=useState(null)
  const [pickType,setPickType]=useState(null)
  const [pickId,setPickId]=useState('')
  const [itemAdjuntos, setItemAdjuntos] = useState(null)
  const [modalHist, setModalHist] = useState(null)
  const [modalCategorias, setModalCategorias] = useState(false)
  const [modalFacturas, setModalFacturas] = useState(false)
  const [descargando, setDescargando] = useState(false)
  useEffect(()=>{
    const accion=query.get('accion')
    if(!accion||!almacenes.length||!almacenActualReady())return
    if(query.has('almacen_id')&&Number(query.get('almacen_id'))!==Number(almacenId)){const next=new URLSearchParams(query);next.delete('accion');setQuery(next,{replace:true});return}
    function almacenActualReady(){return almacenes.some(a=>Number(a.id)===Number(almacenId))}
    if(accion==='movimientos')setModalHist('global')
    else if(puedeEditar('inventario')&&['entrada','salida'].includes(accion)){
      if(accion==='entrada'&&/cocina/i.test(almacenes.find(a=>Number(a.id)===Number(almacenId))?.nombre||'')){notify('Para Cocina, usa Entrada por pedido.','info')}
      else {setPickId('');setPickType(accion)}
    }
    const next=new URLSearchParams(query);next.delete('accion');setQuery(next,{replace:true,preventScrollReset:true})
  },[query,almacenes,almacenId,puedeEditar,setQuery])
  useEffect(()=>{const handler=async e=>{if(e.key!=='Escape'||e.defaultPrevented||document.querySelector('dialog[open]'))return;if(itemAdjuntos||modalHist)return;if(modalMov||modalItem||modalFacturas||modalCategorias){e.preventDefault();if(await askConfirm('¿Cerrar la ventana? Los cambios no guardados se perderán.')){setModalMov(null);setModalItem(null);setModalFacturas(false);setModalCategorias(false);setMovementType(null)}}else if(pickType)setPickType(null)};window.addEventListener('keydown',handler);return()=>window.removeEventListener('keydown',handler)},[modalMov,modalItem,modalFacturas,modalCategorias,itemAdjuntos,modalHist,pickType])

  useEffect(() => {
    api.get('/inventario/almacenes').then(r => {
      setAlmacenes(r.data)
      if (r.data.length && !r.data.find(a => Number(a.id) === initialStore)) setAlmacenId(r.data[0].id)
    }).catch(e=>setErrorCarga(e.response?.data?.error||'No se pudieron cargar los almacenes'))
  }, [])

  useEffect(() => { if (almacenId) cargar() }, [almacenId])

  const consultaInventario=useRef(0)
  const almacenVigente=useRef(almacenId)
  almacenVigente.current=almacenId
  const cargar = async (silencioso = false) => {
    const consulta=++consultaInventario.current
    if (!silencioso) setLoadingItems(true); setErrorCarga('')
    try {
    const params = { almacen_id: almacenId }
    const [its, cats, bajo] = await Promise.all([
      api.get('/inventario/items', { params }),
      api.get('/inventario/categorias', { params }),
      api.get('/inventario/stock-bajo', { params }),
    ])
    if(consulta!==consultaInventario.current||almacenVigente.current!==almacenId)return
    setItems(its.data)
    setCategorias(cats.data)
    setStockBajo(bajo.data)
    } catch(e) { if(consulta===consultaInventario.current&&almacenVigente.current===almacenId)setErrorCarga(e.response?.data?.error || 'No se pudo cargar el inventario. Comprueba la conexión e intenta nuevamente.') } finally { if(consulta===consultaInventario.current&&almacenVigente.current===almacenId)setLoadingItems(false) }
  }

  useLiveRefresh(['inventario'], () => { if (almacenId && !modalItem && !modalMov && !modalCategorias) return cargar(true) })

  const almacenActual = almacenes.find(a => Number(a.id) === Number(almacenId))
  const esCocina = /cocina/i.test(almacenActual?.nombre||'')

  const clasificarSeleccionados = async clase => {
    if (!seleccionados.length || !esCocina) return
    if (!(await askConfirm(`¿Clasificar ${seleccionados.length} artículo(s) como ${clase==='perecederos'?'Perecederos':'Abarrotería'}? No se modificarán existencias ni precios.`))) return
    setClasificando(true)
    try {
      await api.post('/inventario/items/clasificar-cocina',{ids:seleccionados,clasificacion:clase})
      notify('Clasificación guardada correctamente')
      setSeleccionados([])
      await cargar()
    } catch(e){notify(e.response?.data?.error||'No se pudo guardar la clasificación')}
    finally{setClasificando(false)}
  }
  const selectorClasificacion = i => esCocina && <input type="checkbox" aria-label={`Seleccionar ${i.nombre} para clasificar`} checked={seleccionados.includes(i.id)} onChange={e=>setSeleccionados(prev=>e.target.checked?[...prev,i.id]:prev.filter(x=>x!==i.id))} className="h-4 w-4 shrink-0 accent-blue-600" />


  const filtrados = items.filter(i => {
    const matchSearch = i.nombre.toLowerCase().includes(search.toLowerCase()) ||
      String(i.categoria_nombre||'').toLowerCase().includes(search.toLowerCase())
    const matchTipo = !filtroTipo || i.categoria_tipo === filtroTipo
    const matchClasificacion = !esCocina || !filtroClasificacion || (filtroClasificacion==='pendiente' ? !i.clasificacion_cocina : i.clasificacion_cocina===filtroClasificacion)
    const matchEstado = filtroEstado==='todos' || (filtroEstado==='bajo' && i.stock_bajo) || (filtroEstado==='ok' && !i.stock_bajo)
    return matchSearch && matchTipo && matchEstado && matchClasificacion
  })

  const eliminar = async id => {
    if (!(await askConfirm('¿Eliminar este ítem?'))) return
    try { await api.delete(`/inventario/items/${id}`); await cargar() } catch(e) { notify(e.response?.data?.error || 'No se pudo eliminar el artículo') }
  }

  const generarPDF = async (periodo) => {
    setDescargando(true)
    try {
      const [almRes, movRes] = await Promise.all([
        api.get('/inventario/items'),
        api.get('/inventario/movimientos', { params: { limit: 500 } })
      ])
      const todosItems = almRes.data
      const todosMov   = movRes.data
      const periodoTxt = periodo === 'mensual' ? 'Último mes' : periodo === 'trimestral' ? 'Último trimestre' : 'Stock actual'
      const fechaHoy   = new Date().toLocaleDateString('es-HN', { timeZone:'America/Tegucigalpa', day:'2-digit', month:'long', year:'numeric' })
      let fechaDesde = new Date('2000-01-01')
      if (periodo === 'mensual')    { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 1) }
      if (periodo === 'trimestral') { fechaDesde = new Date(); fechaDesde.setMonth(fechaDesde.getMonth() - 3) }
      const almacenesMap = {}
      todosItems.forEach(item => {
        const alm = item.almacen_nombre || 'Sin almacén'
        if (!almacenesMap[alm]) almacenesMap[alm] = []
        almacenesMap[alm].push(item)
      })
      const movFiltrados = todosMov.filter(m => new Date(m.fecha) >= fechaDesde)
      const seccionAlm = Object.entries(almacenesMap).map(([almNombre, items]) => {
        const bajo = items.filter(i => parseFloat(i.stock_actual) <= parseFloat(i.stock_minimo))
        const ok   = items.filter(i => parseFloat(i.stock_actual) >  parseFloat(i.stock_minimo))
        const entradas = movFiltrados.filter(m => m.tipo==='entrada' && items.some(i=>i.id===m.item_id)).length
        const salidas  = movFiltrados.filter(m => m.tipo==='salida'  && items.some(i=>i.id===m.item_id)).length
        const movAlm   = movFiltrados.filter(m => items.some(i=>i.id===m.item_id))
        const filasStock = items.map((item,idx) => {
          const esBajo = parseFloat(item.stock_actual) <= parseFloat(item.stock_minimo)
          const bg = idx%2===0?'#f8fafc':'#fff'
          return `<tr style="background:${bg}">
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#94a3b8;text-align:center;font-size:8px">${idx+1}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0">${item.categoria_nombre||'—'}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600">${item.nombre}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center">${item.unidad}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700;color:${esBajo?'#dc2626':'#059669'}">${parseFloat(item.stock_actual).toLocaleString('es-HN')}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;color:#64748b">${parseFloat(item.stock_minimo).toLocaleString('es-HN')}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center"><span style="background:${esBajo?'#fee2e2':'#d1fae5'};color:${esBajo?'#dc2626':'#059669'};padding:2px 7px;border-radius:10px;font-weight:700;font-size:7.5px">${esBajo?'⚠ BAJO':'✓ OK'}</span></td>
          </tr>`
        }).join('')
        const filasMov = movAlm.slice(0,50).map((m,idx) => {
          const entrada = m.tipo==='entrada'
          const ref = [m.num_requisicion,m.num_factura].filter(Boolean).join(' / ')||m.proveedor||'—'
          const fd = m.fecha_tramite ? new Date(m.fecha_tramite+'T12:00:00').toLocaleDateString('es-HN') : new Date(m.fecha).toLocaleDateString('es-HN')
          const bg = idx%2===0?'#f8fafc':'#fff'
          return `<tr style="background:${bg}">
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;white-space:nowrap">${fd}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;font-weight:600">${m.item_nombre||'—'}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center"><span style="background:${entrada?'#d1fae5':'#fee2e2'};color:${entrada?'#059669':'#dc2626'};padding:2px 7px;border-radius:10px;font-weight:700;font-size:7.5px">${entrada?'↑ Entrada':'↓ Salida'}</span></td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;text-align:center;font-weight:700">${m.cantidad} ${m.unidad||''}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b;font-size:8px">${ref}</td>
            <td style="padding:6px 8px;border-bottom:1px solid #e2e8f0;color:#64748b">${m.usuario_nombre||'—'}</td>
          </tr>`
        }).join('')
        return `
<div style="break-before:auto">
  <div style="background:#1e3a5f;padding:14px 28px;display:flex;justify-content:space-between;align-items:center">
    <div>
      <div style="color:#fff;font-size:13px;font-weight:700">🏥 Sistema de Hostería · Hospital San Lorenzo</div>
      <div style="color:#93c5fd;font-size:8px;margin-top:2px">Inventario — ${almNombre} · ${periodoTxt}</div>
    </div>
    <div style="text-align:right">
      <div style="color:#60a5fa;font-size:9px;font-weight:600">${periodoTxt}</div>
      <div style="color:#93c5fd;font-size:7.5px;margin-top:2px">Generado: ${fechaHoy}</div>
    </div>
  </div>
  <div style="height:4px;background:linear-gradient(90deg,#2563eb,#0891b2)"></div>
  <div style="padding:20px 28px">
    <div style="display:flex;gap:10px;margin-bottom:18px">
      <div style="flex:1;border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;text-align:center">
        <div style="font-size:20px;font-weight:800;color:#1e3a5f">${items.length}</div>
        <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;letter-spacing:.8px;margin-top:3px">Total ítems</div>
      </div>
      <div style="flex:1;border:1.5px solid #059669;border-radius:10px;padding:12px;text-align:center;background:#f0fdf4">
        <div style="font-size:20px;font-weight:800;color:#059669">${ok.length}</div>
        <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;letter-spacing:.8px;margin-top:3px">Stock OK</div>
      </div>
      <div style="flex:1;border:1.5px solid #dc2626;border-radius:10px;padding:12px;text-align:center;background:#fff5f5">
        <div style="font-size:20px;font-weight:800;color:#dc2626">${bajo.length}</div>
        <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;letter-spacing:.8px;margin-top:3px">Bajo mínimo</div>
      </div>
      <div style="flex:1;border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;text-align:center">
        <div style="font-size:20px;font-weight:800;color:#1e3a5f">${entradas}</div>
        <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;letter-spacing:.8px;margin-top:3px">Entradas</div>
      </div>
      <div style="flex:1;border:1.5px solid #e2e8f0;border-radius:10px;padding:12px;text-align:center">
        <div style="font-size:20px;font-weight:800;color:#1e3a5f">${salidas}</div>
        <div style="font-size:7.5px;color:#64748b;text-transform:uppercase;letter-spacing:.8px;margin-top:3px">Salidas</div>
      </div>
    </div>
    <div style="display:flex;align-items:center;gap:8px;background:#eff6ff;border-left:4px solid #2563eb;padding:8px 14px;border-radius:0 8px 8px 0;margin-bottom:10px">
      <span style="font-size:11px;font-weight:700;color:#1e3a5f">📦 Stock Actual</span>
      <span style="background:#2563eb;color:#fff;font-size:8px;font-weight:700;padding:2px 8px;border-radius:10px">${almNombre.toUpperCase()}</span>
    </div>
    <table style="width:100%;border-collapse:collapse;font-size:8.5px">
      <thead>
        <tr>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase;letter-spacing:.5px">#</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Categoría</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Ítem</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Unidad</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Stock</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Mínimo</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase;letter-spacing:.5px">Estado</th>
        </tr>
      </thead>
      <tbody>${filasStock}</tbody>
    </table>
    <div style="display:flex;align-items:center;gap:8px;background:#eff6ff;border-left:4px solid #2563eb;padding:8px 14px;border-radius:0 8px 8px 0;margin:20px 0 10px">
      <span style="font-size:11px;font-weight:700;color:#1e3a5f">📋 Movimientos</span>
      <span style="background:#2563eb;color:#fff;font-size:8px;font-weight:700;padding:2px 8px;border-radius:10px">${movAlm.length} registros</span>
    </div>
    ${movAlm.length>0?`<table style="width:100%;border-collapse:collapse;font-size:8.5px">
      <thead>
        <tr>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Fecha</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Ítem</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase">Tipo</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:center;font-size:8px;text-transform:uppercase">Cantidad</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Proveedor / Ref.</th>
          <th style="background:#1e3a5f;color:#fff;padding:7px 8px;text-align:left;font-size:8px;text-transform:uppercase">Registrado por</th>
        </tr>
      </thead>
      <tbody>${filasMov}</tbody>
    </table>`:
    `<div style="background:#f8fafc;border:1px dashed #cbd5e1;border-radius:8px;padding:14px;text-align:center;color:#94a3b8;font-size:8.5px">Sin movimientos en este período</div>`}
  </div>
  <div style="background:#1e3a5f;padding:8px 28px;display:flex;justify-content:space-between;margin-top:20px">
    <span style="color:#93c5fd;font-size:7.5px">Sistema de Hostería · Hospital San Lorenzo — Documento confidencial</span>
    <span style="color:#93c5fd;font-size:7.5px">${almNombre} · ${fechaHoy}</span>
  </div>
</div>`
      }).join('')

      const html = `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"/>
<style>*{margin:0;padding:0;box-sizing:border-box;}body{font-family:'Segoe UI',Arial,sans-serif;color:#1e293b;background:#fff;}
@page{size:letter landscape;margin:10mm} @media print{thead{display:table-header-group}tr{break-inside:avoid}body{-webkit-print-color-adjust:exact;print-color-adjust:exact;}}</style>
</head><body>
<div style="width:100%;background:linear-gradient(135deg,#1e3a5f 0%,#1d4ed8 60%,#0891b2 100%);display:flex;flex-direction:column;justify-content:center;align-items:center;padding:12px;break-after:auto">
  <div style="font-size:24px;margin-bottom:4px">🏥</div>
  <div style="color:#fff;font-size:18px;font-weight:800;text-align:center;margin-bottom:6px">SISTEMA DE LIMPIEZA HOSPITALARIA</div>
  <div style="color:#93c5fd;font-size:15px;text-align:center;margin-bottom:32px">Reporte de Inventario</div>
  <div style="width:80px;height:4px;background:#60a5fa;border-radius:2px;margin:0 auto 28px"></div>
  <div style="background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:8px 16px;text-align:center;max-width:100%">
    <div style="color:#93c5fd;font-size:10px;text-transform:uppercase;letter-spacing:2px;margin-bottom:3px">Período</div>
    <div style="color:#fff;font-size:14px;font-weight:700;margin-bottom:14px">${periodoTxt}</div>
    <div style="color:#93c5fd;font-size:10px;text-transform:uppercase;letter-spacing:2px;margin-bottom:3px">Fecha de generación</div>
    <div style="color:#fff;font-size:14px;font-weight:700;margin-bottom:14px">${fechaHoy}</div>
    <div style="display:inline-block;background:rgba(255,255,255,.15);color:#e0f2fe;border:1px solid rgba(255,255,255,.3);border-radius:20px;padding:5px 18px;font-size:11px;font-weight:600">📦 ${Object.keys(almacenesMap).length} almacenes incluidos</div>
  </div>
</div>
${seccionAlm}
</body></html>`

      const win = window.open('', '_blank')
      win.document.write(html)
      win.document.close()
      win.onload = () => setTimeout(() => win.print(), 800)
    } catch(e) {
      console.error('Error generando PDF:', e)
      notify('Error al generar el PDF')
    } finally {
      setDescargando(false)
    }
  }


  return (
    <div>
      {modalFacturas && <ModalFacturasPendientes almacenId={almacenId} onClose={()=>setModalFacturas(false)} onDone={()=>{setModalFacturas(false);cargar()}}/>}
      {modalCategorias && user?.rol === 'admin' && (
        <ModalCategorias
          categorias={categorias}
          almacenId={almacenId}
          almacenes={almacenes}
          onClose={() => setModalCategorias(false)}
          onChanged={cargar}
        />
      )}
      {modalItem && (
        <ModalItem
          item={modalItem === 'nuevo' ? null : modalItem}
          categorias={categorias}
          almacenId={almacenId}
          onClose={()=>setModalItem(null)}
          onDone={()=>{ setModalItem(null); cargar() }}
        />
      )}
      {itemAdjuntos&&<div className="fixed inset-0 z-[70] bg-black/70 flex items-center justify-center p-3" role="dialog" aria-modal="true"><div className="w-full max-w-4xl max-h-[90dvh] overflow-y-auto"><div className="flex justify-end mb-2"><button className="btn-secondary" onClick={()=>setItemAdjuntos(null)}><X size={17}/> Cerrar</button></div><DocumentosAdjuntos entidad="inventario_item" entidadId={itemAdjuntos.id}/></div></div>}
      {modalMov && <ModalMovimiento initialType={movementType} item={modalMov} onClose={()=>{setModalMov(null);setMovementType(null)}} onDone={()=>{ setModalMov(null); setMovementType(null); cargar() }}/>}
      {modalHist && (
        <ModalHistorial
          item={modalHist === 'global' ? null : modalHist}
          almacenId={modalHist === 'global' ? almacenId : null}
          onClose={() => setModalHist(null)}
        />
      )}

      <section className="mb-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <PageHeader icon={HeaderIcon} title={<>Inventario {almacenActual ? `de ${almacenActual.nombre}` : 'general'}</>} eyebrow="Hostería · Gestión de existencias" className="hsl-header-joined"><div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap lg:justify-end">
              <Link to="/inventario/dashboard" className="btn-secondary"><LayoutGrid size={16}/> Dashboard</Link>
              <button type="button" onClick={() => cargar()} disabled={loadingItems} className="btn-secondary"><RefreshCw size={16} className={loadingItems?'animate-spin':''}/> Actualizar</button>
              <button type="button" onClick={()=>setModalItem('nuevo')} className="btn-primary"><Plus size={17}/> Nuevo artículo</button>
            </div></PageHeader>
        <div className="grid grid-cols-2 gap-px bg-slate-200 dark:bg-slate-700 lg:grid-cols-4">
          {[
            { label:'Artículos registrados', value:items.length, Icon:Package, tone:'text-blue-600 dark:text-blue-400' },
            { label:'Existencias normales', value:items.filter(i=>!i.stock_bajo).length, Icon:CheckCircle2, tone:'text-emerald-600 dark:text-emerald-400' },
            { label:'Bajo mínimo', value:items.filter(i=>i.stock_bajo).length, Icon:AlertTriangle, tone:'text-amber-600 dark:text-amber-400' },
            { label:'Categorías', value:new Set(items.map(i=>i.categoria_id)).size, Icon:Layers3, tone:'text-violet-600 dark:text-violet-400' },
          ].map(({label,value,Icon,tone})=>(
            <StatCard key={label} label={label} value={value} icon={Icon} tone={tone} className="hsl-inventory-stat"/>
          ))}
        </div>
      </section>

      <div className="mb-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {almacenes.map(a => {
          const Icon = /cocina/i.test(a.nombre)?UtensilsCrossed:/lavander/i.test(a.nombre)?Shirt:/limpieza|aseo/i.test(a.nombre)?SprayCan:/sastrer/i.test(a.nombre)?Shirt:Warehouse
          return <button type="button" key={a.id} onClick={() => { setAlmacenId(a.id);setPickType(null);setPickId('');setItems([]);setSearch('');setFiltroEstado('todos');setFiltroTipo('');setFiltroClasificacion('');setSeleccionados([]) }}
             aria-pressed={almacenId===a.id} className={`flex min-w-0 items-center gap-3 rounded-2xl border px-3 py-3 text-left transition sm:px-4 sm:py-4 ${almacenId===a.id?'border-blue-500 bg-blue-50 text-blue-800 shadow-sm ring-1 ring-blue-300 dark:bg-blue-900/30 dark:text-blue-100 dark:border-blue-500':'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:shadow-sm dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>
               <Icon className="shrink-0" size={21}/><span className="min-w-0 truncate text-sm font-bold">{a.nombre}</span>
          </button>
        })}
      </div>

      <section className="border-b border-slate-200 dark:border-slate-700 pb-4 mb-4 space-y-3"><h2 className="font-semibold text-sm">Operaciones</h2><div className="hsl-inventory-actions flex flex-wrap gap-2">
      {esCocina ? <Link className="btn-primary inline-flex gap-2 items-center" to="/cocina/solicitudes"><PackagePlus size={18}/> Entrada por pedido</Link> : <button type="button" disabled={loadingItems||!items.length} className="btn-primary inline-flex gap-2 items-center" onClick={()=>{setPickId('');setPickType('entrada')}}><PackagePlus size={18}/> Nueva entrada</button>}
      <button type="button" disabled={loadingItems||!items.length} className="btn-secondary inline-flex gap-2 items-center" onClick={()=>{setPickId('');setPickType('salida')}}><PackageMinus size={18}/> Nueva salida</button>
      <Link className="btn-secondary inline-flex gap-2 items-center" to={`/inventario/movimientos?almacen_id=${almacenId}`}><History size={18}/> Movimientos</Link>
      {user?.rol==='admin'&&<Link className="btn-secondary inline-flex gap-2 items-center" to="/inventario/apertura"><ClipboardList size={18}/> Carga inicial</Link>}
      </div>{!items.length&&!loadingItems&&<p className="text-sm text-slate-600 dark:text-slate-300">Sin artículos disponibles.</p>}
      {pickType&&<div className="space-y-2"><label className="label" htmlFor="movement-item">Artículo para {pickType}</label><select id="movement-item" className="input w-full" value={pickId} onChange={e=>setPickId(e.target.value)}><option value="">Seleccionar artículo</option>{items.map(i=><option key={i.id} value={i.id}>{i.nombre} · {i.stock_actual} {i.unidad}</option>)}</select><div className="flex flex-wrap gap-2"><button className="btn-secondary" onClick={()=>setPickType(null)}>Cancelar</button><button className="btn-primary" disabled={!pickId} onClick={()=>{const i=items.find(x=>String(x.id)===pickId&&Number(x.almacen_id)===Number(almacenId));if(i){setMovementType(pickType);setModalMov(i);setPickType(null)}}}>Continuar</button></div></div>}</section>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        
        <button type="button" onClick={()=>setModalFacturas(true)} className="btn-secondary btn-sm inline-flex items-center gap-2"><ReceiptText size={16}/> Facturas pendientes</button>
        {user?.rol === 'admin' && <button type="button" onClick={()=>setModalCategorias(true)} className="btn-secondary btn-sm inline-flex items-center gap-2"><FolderCog size={16}/> Administrar categorías</button>}
        <div className="flex flex-wrap items-center gap-3">
          {puedeVer('inventario_reportes')&&puedeVer('inventario')&&<Link to={`/inventario/reportes?almacen_id=${encodeURIComponent(almacenId||'')}`} className="btn-secondary btn-sm inline-flex shrink-0 items-center gap-2"><FileSpreadsheet size={16}/> Reportes de inventarios</Link>}

        </div>
      </div>

      {errorCarga && <div role="alert" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300"><span>{errorCarga}</span><button type="button" onClick={cargar} className="btn-secondary btn-sm">Reintentar</button></div>}
      {stockBajo.length>0 && <div className="mb-5 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/20"><AlertTriangle size={21} className="mt-0.5 shrink-0 text-amber-600"/><div className="min-w-0"><p className="font-bold text-amber-800 dark:text-amber-300">Atención: {stockBajo.length} artículos están en su nivel mínimo o por debajo.</p><div className="mt-2 flex flex-wrap gap-2">{stockBajo.slice(0,10).map(i=><span key={i.id} className="rounded-lg border border-amber-200 bg-white/80 px-2.5 py-1 text-xs text-amber-800 dark:bg-slate-900 dark:text-amber-200 dark:border-amber-800">{i.nombre} · {i.stock_actual} {i.unidad}</span>)}{stockBajo.length>10&&<span className="text-xs text-amber-700">y {stockBajo.length-10} más</span>}</div></div></div>}

      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-700 dark:bg-slate-800">
        <div className="border-b border-slate-100 p-4 dark:border-slate-700 sm:p-5 lg:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900 dark:text-white">Catálogo de artículos</h2><p className="text-sm text-slate-500 dark:text-slate-400">{filtrados.length} resultados de {items.length} artículos</p></div><div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-700"><button type="button" onClick={()=>setVista('tabla')} aria-pressed={vista==='tabla'} title="Vista de tabla" className={`rounded-lg p-2 ${vista==='tabla'?'bg-white text-blue-700 shadow dark:bg-slate-600 dark:text-blue-200':'text-slate-500 dark:text-slate-300'}`}><List size={17}/></button><button type="button" onClick={()=>setVista('tarjetas')} aria-pressed={vista==='tarjetas'} title="Vista de tarjetas" className={`rounded-lg p-2 ${vista==='tarjetas'?'bg-white text-blue-700 shadow dark:bg-slate-600 dark:text-blue-200':'text-slate-500 dark:text-slate-300'}`}><LayoutGrid size={17}/></button></div></div>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            <div className="relative"><Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><input aria-label="Buscar artículos" className="input w-full pl-10" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar artículo o categoría..."/></div>
            <select aria-label="Filtrar por tipo" className="input w-full" value={filtroTipo} onChange={e=>setFiltroTipo(e.target.value)}><option value="">Todos los tipos</option><option value="producto">Productos</option><option value="equipo">Equipos</option></select>
            {esCocina && <select aria-label="Filtrar por clasificación de Cocina" className="input w-full" value={filtroClasificacion} onChange={e=>{setFiltroClasificacion(e.target.value);setSeleccionados([])}}>
              <option value="">Todas las clasificaciones</option><option value="perecederos">Perecederos</option><option value="abarroteria">Abarrotería</option><option value="pendiente">Pendiente de clasificar</option>
            </select>}
            <select aria-label="Filtrar por nivel de existencias" className="input w-full" value={filtroEstado} onChange={e=>setFiltroEstado(e.target.value)}><option value="todos">Todos los niveles</option><option value="bajo">Bajo mínimo</option><option value="ok">Existencias normales</option></select>
          </div>
          {esCocina && <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-3 text-sm dark:border-blue-900 dark:bg-blue-950/30">
            <span className="font-semibold text-blue-900 dark:text-blue-100">Clasificación de Cocina:</span>
            <span className="text-slate-600 dark:text-slate-300">{items.filter(i=>!i.clasificacion_cocina).length} pendientes · {seleccionados.length} seleccionados</span>
            <button type="button" className="btn-secondary btn-sm inline-flex gap-1 items-center" onClick={()=>setSeleccionados(filtrados.slice(0,250).map(i=>i.id))} disabled={!filtrados.length}><CheckCircle2 size={15}/> Seleccionar resultados (máx. 250)</button>
            <button type="button" className="btn-secondary btn-sm inline-flex gap-1 items-center" onClick={()=>setSeleccionados([])} disabled={!seleccionados.length}><X size={15}/> Limpiar selección</button>
            <button type="button" className="btn-primary btn-sm inline-flex gap-1 items-center" onClick={()=>clasificarSeleccionados('perecederos')} disabled={!seleccionados.length||clasificando}><Save size={15}/> Perecederos</button>
            <button type="button" className="btn-primary btn-sm inline-flex gap-1 items-center" onClick={()=>clasificarSeleccionados('abarroteria')} disabled={!seleccionados.length||clasificando}><Save size={15}/> Abarrotería</button>
          </div>}
        </div>
        {loadingItems ? <div className="p-14 text-center text-slate-500 dark:text-slate-300"><RefreshCw className="mx-auto mb-3 animate-spin"/> Cargando inventario…</div> : !filtrados.length ? <div className="flex flex-col items-center gap-3 px-4 py-16 text-center text-slate-500 dark:text-slate-300"><Package size={38} className="text-slate-300"/><p className="font-semibold">No hay artículos para mostrar</p><p className="text-sm">Probá con otros filtros o agregá un artículo nuevo.</p><button type="button" onClick={()=>{setSearch('');setFiltroEstado('todos');setFiltroTipo('');setFiltroClasificacion('');setSeleccionados([])}} className="btn-secondary btn-sm">Limpiar filtros</button></div> : <>
          {vista==='tarjetas' ? <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 sm:p-6">{filtrados.map(i=><article key={i.id} className="flex min-w-0 flex-col rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:shadow-sm dark:border-slate-700"><div className="flex gap-3">{selectorClasificacion(i)}<div className="h-fit rounded-xl bg-blue-50 p-2.5 text-blue-600 dark:bg-blue-900/30"><Package size={20}/></div><div className="min-w-0 flex-1"><h3 className="break-words font-bold text-slate-800 dark:text-white">{i.nombre}</h3><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{i.categoria_nombre}{esCocina && ` · ${i.clasificacion_cocina==='perecederos'?'Perecederos':i.clasificacion_cocina==='abarroteria'?'Abarrotería':'Pendiente de clasificar'}`}</p></div></div><div className="mt-4 flex items-end justify-between gap-2"><div><p className="text-xs text-slate-500 dark:text-slate-400">Disponible</p><p className={`text-xl font-extrabold ${i.stock_bajo?'text-red-600':'text-slate-900 dark:text-white'}`}>{i.stock_actual} <span className="text-xs font-medium text-slate-500 dark:text-slate-300">{i.unidad}</span></p></div><p className="text-xs text-slate-500 dark:text-slate-300">Mín: {i.stock_minimo}</p></div><p className={`mt-3 w-fit rounded-full px-2.5 py-1 text-xs font-semibold ${i.stock_bajo?'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200':'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'}`}>{i.stock_bajo?'Bajo mínimo':'Disponible'}</p><div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-700"><button type="button" onClick={()=>{setMovementType(null);setModalMov(i)}} className="btn-primary btn-sm inline-flex items-center gap-1"><ArrowUpCircle size={15}/> Entrada / salida</button><Link to={`/inventario/movimientos?almacen_id=${almacenId}&item_id=${i.id}`} className="btn-secondary btn-sm" title="Historial completo" aria-label={`Historial de ${i.nombre}`}><History size={15}/></Link><button type="button" onClick={()=>setItemAdjuntos(i)} className="btn-secondary btn-sm" title="Documentos del artículo" aria-label={`Adjuntos de ${i.nombre}`}><PaperclipIcon size={15}/></button><button type="button" onClick={()=>setModalItem(i)} className="btn-secondary btn-sm" title="Editar"><Pencil size={15}/></button>{user?.rol==='admin'&&<button type="button" onClick={()=>eliminar(i.id)} className="btn-danger btn-sm" title="Eliminar"><Trash2 size={15}/></button>}</div></article>)}</div> : <>
            <div className="grid gap-3 p-4 md:hidden">{filtrados.map(i=><article key={i.id} className="rounded-xl border border-slate-200 p-4 dark:border-slate-700"><div className="flex items-start justify-between gap-2"><div className="min-w-0">{selectorClasificacion(i)}<h3 className="font-bold text-slate-800 dark:text-white">{i.nombre}</h3><p className="text-xs text-slate-500 dark:text-slate-300">{i.categoria_nombre}{esCocina && ` · ${i.clasificacion_cocina==='perecederos'?'Perecederos':i.clasificacion_cocina==='abarroteria'?'Abarrotería':'Pendiente de clasificar'}`}</p></div><span className={`shrink-0 rounded-full px-2 py-1 text-xs font-semibold ${i.stock_bajo?'bg-amber-100 text-amber-800':'bg-emerald-100 text-emerald-800'}`}>{i.stock_bajo?'Bajo mínimo':'Normal'}</span></div><div className="my-3 flex items-baseline gap-2"><span className="text-xl font-extrabold text-slate-900 dark:text-white">{i.stock_actual}</span><span className="text-xs text-slate-500 dark:text-slate-300">{i.unidad} · mínimo {i.stock_minimo}</span></div><div className="flex flex-wrap gap-2"><button onClick={()=>{setMovementType(null);setModalMov(i)}} className="btn-primary btn-sm inline-flex gap-1 items-center"><PackagePlus size={15}/> Entrada / salida</button><Link to={`/inventario/movimientos?almacen_id=${almacenId}&item_id=${i.id}`} className="btn-secondary btn-sm" title="Historial completo" aria-label={`Historial de ${i.nombre}`}><History size={16}/></Link><button type="button" onClick={()=>setItemAdjuntos(i)} className="btn-secondary btn-sm" title="Documentos del artículo" aria-label={`Adjuntos de ${i.nombre}`}><PaperclipIcon size={15}/></button><button onClick={()=>setModalItem(i)} className="btn-secondary btn-sm" title="Editar"><Pencil size={16}/></button>{user?.rol==='admin'&&<button onClick={()=>eliminar(i.id)} className="btn-danger btn-sm" title="Eliminar"><Trash2 size={16}/></button>}</div></article>)}</div>
            <div className="hidden overflow-x-auto md:block"><table className="w-full min-w-[800px] text-sm"><thead className="bg-slate-50 dark:bg-slate-700/50"><tr>{['Artículo','Categoría',...(esCocina?['Clasificación']:[]),'Disponibles','Mínimo','Estado','Acciones'].map(t=><th key={t} className={`px-4 py-3 text-xs font-bold uppercase tracking-wide text-slate-500 dark:text-slate-300 ${['Disponibles','Mínimo','Estado'].includes(t)?'text-center':t==='Acciones'?'text-right':'text-left'}`}>{t}</th>)}</tr></thead><tbody className="divide-y divide-slate-100 dark:divide-slate-700">{filtrados.map(i=><tr key={i.id} className="hover:bg-slate-50 dark:hover:bg-slate-700/30"><td className="max-w-sm px-4 py-4"><div className="flex gap-2 items-start">{selectorClasificacion(i)}<div><p className="font-semibold text-slate-800 dark:text-white">{i.nombre}</p>{i.descripcion&&<p className="mt-1 truncate text-xs text-slate-400">{i.descripcion}</p>}</div></div></td><td className="px-4 py-4 text-slate-600 dark:text-slate-300">{i.categoria_nombre}</td>{esCocina && <td className="px-4 py-4 text-xs font-medium text-slate-600 dark:text-slate-300">{i.clasificacion_cocina==='perecederos'?'Perecederos':i.clasificacion_cocina==='abarroteria'?'Abarrotería':'Pendiente'}</td>}<td className={`px-4 py-4 text-center font-extrabold tabular-nums ${i.stock_bajo?'text-red-600':'text-slate-800 dark:text-white'}`}>{i.stock_actual} <span className="text-xs font-normal text-slate-500 dark:text-slate-300">{i.unidad}</span></td><td className="px-4 py-4 text-center text-slate-500 dark:text-slate-300">{i.stock_minimo}</td><td className="px-4 py-4 text-center"><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${i.stock_bajo?'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200':'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'}`}>{i.stock_bajo?'Bajo mínimo':'Normal'}</span></td><td className="px-4 py-4"><div className="flex justify-end gap-1.5"><button type="button" onClick={()=>{setMovementType(null);setModalMov(i)}} className="btn-primary btn-sm inline-flex items-center gap-1.5" title="Registrar entrada o salida"><PackagePlus size={14}/> Entrada / salida</button><Link to={`/inventario/movimientos?almacen_id=${almacenId}&item_id=${i.id}`} className="btn-secondary btn-sm" title="Historial completo" aria-label={`Historial de ${i.nombre}`}><History size={15}/></Link><button type="button" onClick={()=>setItemAdjuntos(i)} className="btn-secondary btn-sm" title="Documentos del artículo" aria-label={`Adjuntos de ${i.nombre}`}><PaperclipIcon size={15}/></button><button type="button" onClick={()=>setModalItem(i)} className="btn-secondary btn-sm" title="Editar"><Pencil size={15}/></button>{user?.rol==='admin'&&<button type="button" onClick={()=>eliminar(i.id)} className="btn-danger btn-sm" title="Eliminar"><Trash2 size={15}/></button>}</div></td></tr>)}</tbody></table></div>
          </>}
        </>}
      </section>
    </div>
  )
}
