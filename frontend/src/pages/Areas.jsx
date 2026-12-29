import { AlertTriangle as HslAlertTriangle } from 'lucide-react'
import { LayoutGrid as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { notify } from '../components/Feedback'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { LayoutGrid, Plus, Pencil, Trash2, ChevronDown, ChevronUp, ListChecks, EyeOff } from 'lucide-react'

export default function Areas() {
  const [areas, setAreas]     = useState([])
  const [loading, setLoading] = useState(true)
  const [abierto, setAbierto] = useState(null)

  const [modalArea, setModalArea] = useState(null) // {} nuevo | {id,...} editar
  const [formArea, setFormArea]   = useState({ nombre:'', orden:0 })
  const [errorArea, setErrorArea] = useState('')

  const [modalItem, setModalItem] = useState(null) // { area_id, item? }
  const [formItem, setFormItem]   = useState({ descripcion:'', orden:0 })
  const [errorItem, setErrorItem] = useState('')

  const [confirmBorrar, setConfirmBorrar] = useState(null) // { tipo:'area'|'item', id, nombre }
  const [saving, setSaving] = useState(false)

  const cargar = async () => {
    setLoading(true)
    try { const r = await api.get('/areas?todos=1'); setAreas(r.data) }
    finally { setLoading(false) }
  }
  useEffect(() => { cargar() }, [])

  const abrirNuevaArea = () => { setFormArea({ nombre:'', orden: areas.length }); setErrorArea(''); setModalArea({}) }
  const abrirEditarArea = a => { setFormArea({ nombre:a.nombre, orden:a.orden }); setErrorArea(''); setModalArea(a) }

  const guardarArea = async () => {
    if (!formArea.nombre.trim()) return setErrorArea('El nombre es obligatorio')
    setSaving(true); setErrorArea('')
    try {
      if (modalArea.id) await api.put(`/areas/${modalArea.id}`, formArea)
      else await api.post('/areas', formArea)
      setModalArea(null); cargar()
    } catch(e) { setErrorArea(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  const abrirNuevoItem = area_id => { setFormItem({ descripcion:'', orden:0 }); setErrorItem(''); setModalItem({ area_id }) }
  const abrirEditarItem = (area_id, item) => { setFormItem({ descripcion:item.descripcion, orden:item.orden, activo:item.activo }); setErrorItem(''); setModalItem({ area_id, item }) }

  const guardarItem = async () => {
    if (!formItem.descripcion.trim()) return setErrorItem('La descripción es obligatoria')
    setSaving(true); setErrorItem('')
    try {
      if (modalItem.item) await api.put(`/items-checklist/${modalItem.item.id}`, { ...formItem, activo: formItem.activo ?? true })
      else await api.post('/items-checklist', { ...formItem, area_id: modalItem.area_id })
      setModalItem(null); cargar()
    } catch(e) { setErrorItem(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  const confirmarBorrado = async () => {
    setSaving(true)
    try {
      if (confirmBorrar.tipo === 'area') await api.delete(`/areas/${confirmBorrar.id}`)
      else await api.delete(`/items-checklist/${confirmBorrar.id}`)
      setConfirmBorrar(null); cargar()
    } catch(e) { notify(e.response?.data?.error || 'No se pudo eliminar'); setConfirmBorrar(null) }
    finally { setSaving(false) }
  }

  return (
    <div>
      {modalArea && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">{modalArea.id ? 'Editar área' : 'Nueva área'}</h3>
            <div className="space-y-3">
              <div>
                <label className="label">Nombre</label>
                <input className="input" value={formArea.nombre} placeholder="Ingresar nombre del área"
                  onChange={e=>setFormArea({...formArea,nombre:e.target.value})} autoFocus/>
              </div>
              <div>
                <label className="label">Orden</label>
                <input className="input" type="number" value={formArea.orden}
                  onChange={e=>setFormArea({...formArea,orden:parseInt(e.target.value)||0})}/>
              </div>
              {errorArea && <p className="text-xs text-red-500">{errorArea}</p>}
            </div>
            <div className="flex gap-2 justify-end mt-5">
              <button onClick={()=>setModalArea(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={guardarArea} disabled={saving} className="btn-primary btn-sm">{saving?'Guardando...':'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {modalItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">{modalItem.item ? 'Editar ítem' : 'Nuevo ítem del checklist'}</h3>
            <div className="space-y-3">
              <div>
                <label className="label">Descripción</label>
                <input className="input" value={formItem.descripcion} placeholder="Describir actividad"
                  onChange={e=>setFormItem({...formItem,descripcion:e.target.value})} autoFocus/>
              </div>
              <div>
                <label className="label">Orden</label>
                <input className="input" type="number" value={formItem.orden}
                  onChange={e=>setFormItem({...formItem,orden:parseInt(e.target.value)||0})}/>
              </div>
              {modalItem.item && (
                <label className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                  <input type="checkbox" checked={formItem.activo ?? true} onChange={e=>setFormItem({...formItem,activo:e.target.checked})}/>
                  Activo (aparece en el checklist diario)
                </label>
              )}
              {errorItem && <p className="text-xs text-red-500">{errorItem}</p>}
            </div>
            <div className="flex gap-2 justify-end mt-5">
              <button onClick={()=>setModalItem(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={guardarItem} disabled={saving} className="btn-primary btn-sm">{saving?'Guardando...':'Guardar'}</button>
            </div>
          </div>
        </div>
      )}

      {confirmBorrar && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar "{confirmBorrar.nombre}"?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              {confirmBorrar.tipo === 'item'
                ? 'Si ya tiene historial de checklist, se desactivará en vez de borrarse (para no perder el historial).'
                : 'No se puede deshacer.'}
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmBorrar(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={confirmarBorrado} disabled={saving} className="btn-danger btn-sm">{saving?'Eliminando...':'Sí, eliminar'}</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Áreas del checklist" eyebrow="Control de limpieza" className="mb-6"><button onClick={abrirNuevaArea} className="btn-primary flex items-center gap-2"><Plus size={16}/> Nueva área</button></PageHeader>

      {loading && <div className="text-center text-slate-400 text-sm py-12">Cargando...</div>}
      {!loading && !areas.length && <div className="card p-8 text-center text-slate-400 text-sm">No hay áreas registradas todavía.</div>}

      <div className="space-y-3">
        {areas.map(a => (
          <div key={a.id} className="card overflow-hidden">
            <div className="flex items-center gap-3 px-5 py-3.5 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/20"
              onClick={() => setAbierto(abierto === a.id ? null : a.id)}>
              <div className="w-9 h-9 rounded-lg bg-cyan-50 dark:bg-cyan-900/20 text-[#0b4f9e] dark:text-cyan-400 flex items-center justify-center shrink-0">
                <LayoutGrid size={16}/>
              </div>
              <div className="flex-1">
                <p className="font-medium text-sm text-slate-800 dark:text-white">{a.nombre}</p>
                <p className="text-xs text-slate-400">{a.items.length} ítem{a.items.length!==1?'s':''}</p>
              </div>
              <button onClick={e=>{e.stopPropagation(); abrirEditarArea(a)}} className="btn-secondary btn-sm"><Pencil size={13}/></button>
              <button onClick={e=>{e.stopPropagation(); setConfirmBorrar({tipo:'area', id:a.id, nombre:a.nombre})}} className="btn-danger btn-sm"><Trash2 size={13}/></button>
              {abierto === a.id ? <ChevronUp size={16} className="text-slate-400"/> : <ChevronDown size={16} className="text-slate-400"/>}
            </div>

            {abierto === a.id && (
              <div className="border-t border-slate-100 dark:border-slate-700 px-5 py-3 space-y-2">
                {a.items.map(it => (
                  <div key={it.id} className={`flex items-center gap-3 p-2.5 rounded-lg ${it.activo ? 'bg-slate-50 dark:bg-slate-700/30' : 'bg-slate-50/50 dark:bg-slate-800/30 opacity-60'}`}>
                    <ListChecks size={14} className="text-slate-400 shrink-0"/>
                    <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{it.descripcion}</span>
                    {!it.activo && <span className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400"><EyeOff size={11}/> Inactivo</span>}
                    <button onClick={()=>abrirEditarItem(a.id, it)} className="btn-secondary btn-sm"><Pencil size={12}/></button>
                    <button onClick={()=>setConfirmBorrar({tipo:'item', id:it.id, nombre:it.descripcion})} className="btn-danger btn-sm"><Trash2 size={12}/></button>
                  </div>
                ))}
                <button onClick={()=>abrirNuevoItem(a.id)} className="text-xs text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 mt-1">
                  <Plus size={12}/> Agregar ítem
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
