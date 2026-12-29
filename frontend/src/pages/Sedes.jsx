import { Building2 as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import {Building2,AlertTriangle,Plus,X} from 'lucide-react'
import { notify } from '../components/Feedback'
import { useState, useEffect } from 'react'
import api from '../lib/api'

export default function Sedes() {
  const [sedes, setSedes]       = useState([])
  const [modal, setModal]       = useState(false)
  const [form, setForm]         = useState({})
  const [confirmId, setConfirmId] = useState(null)

  useEffect(() => { cargar() }, [])
  const cargar = () => api.get('/sedes').then(r=>setSedes(r.data))
  const abrirNuevo  = () => { setForm({}); setModal(true) }
  const abrirEditar = s => { setForm({...s}); setModal(true) }
  const guardar = async () => {
    if (!form.nombre) return notify('El nombre es obligatorio')
    if (form.id) await api.put(`/sedes/${form.id}`, form)
    else await api.post('/sedes', form)
    setModal(false); cargar()
  }
  const eliminar = async id => { await api.delete(`/sedes/${id}`); setConfirmId(null); cargar() }

  return (
    <div>
      {modal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-5">{form.id?'Editar sede':'Nueva sede'}</h3>
            <div className="space-y-4">
              <div><label className="label">Nombre *</label>
                <input className="input" value={form.nombre||''} onChange={e=>setForm({...form,nombre:e.target.value})} placeholder="Ingresar nombre de la sede"/></div>
              <div><label className="label">Dirección</label>
                <input className="input" value={form.direccion||''} onChange={e=>setForm({...form,direccion:e.target.value})} placeholder="Ingresar ubicación de la sede"/></div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button onClick={()=>setModal(false)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={guardar} className="btn-primary btn-sm">Guardar</button>
            </div>
          </div>
        </div>
      )}

      {confirmId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><AlertTriangle className="text-amber-600 dark:text-amber-300" size={28}/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Desactivar esta sede?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">Los datos se conservarán.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmId(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={()=>eliminar(confirmId)} className="btn-danger btn-sm">Sí, desactivar</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Sedes / Hospitales" eyebrow="Administración" className="mb-6"><button onClick={abrirNuevo} className="btn-primary btn-sm"><Plus size={16}/> Nueva sede</button></PageHeader>

      <div className="grid gap-4">
        {sedes.map(s=>(
          <div key={s.id} className="card p-5 flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-600/10 dark:bg-blue-900/30 flex items-center justify-center text-2xl shrink-0"><Building2 size={26} className="text-blue-700 dark:text-blue-300"/></div>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-slate-800 dark:text-white">{s.nombre}</div>
              <div className="text-sm text-slate-400 mt-0.5">{s.direccion||'Sin dirección'}</div>
              <div className="text-xs text-blue-600 dark:text-blue-400 mt-1 font-medium">{s.total_personal} trabajadores activos</div>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={()=>abrirEditar(s)} className="btn-secondary btn-sm">Editar</button>
              <button onClick={()=>setConfirmId(s.id)} className="btn-danger btn-sm" aria-label="Desactivar sede"><X size={16}/></button>
            </div>
          </div>
        ))}
        {!sedes.length&&<div className="card p-12 text-center text-slate-400 text-sm">No hay sedes registradas</div>}
      </div>
    </div>
  )
}
