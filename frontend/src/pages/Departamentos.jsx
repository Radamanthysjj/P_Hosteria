import { AlertTriangle as HslAlertTriangle } from 'lucide-react'
import { Building as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { Building, Plus, Pencil, Trash2 } from 'lucide-react'

export default function Departamentos() {
  const [deps, setDeps]       = useState([])
  const [loading, setLoading] = useState(true)
  const [modal, setModal]     = useState(false)
  const [editId, setEditId]   = useState(null)
  const [form, setForm]       = useState({ nombre:'', descripcion:'' })
  const [error, setError]     = useState('')
  const [saving, setSaving]   = useState(false)
  const [confirmId, setConfirmId] = useState(null)

  const cargar = async () => {
    setLoading(true)
    try {
      const r = await api.get('/departamentos')
      setDeps(r.data)
    } finally { setLoading(false) }
  }

  useEffect(() => { cargar() }, [])

  const abrirNuevo = () => { setForm({ nombre:'', descripcion:'' }); setEditId(null); setError(''); setModal(true) }
  const abrirEditar = d => { setForm({ nombre:d.nombre, descripcion:d.descripcion||'' }); setEditId(d.id); setError(''); setModal(true) }

  const guardar = async () => {
    if (!form.nombre.trim()) { setError('El nombre es obligatorio'); return }
    setSaving(true); setError('')
    try {
      if (editId) await api.put(`/departamentos/${editId}`, form)
      else await api.post('/departamentos', form)
      setModal(false)
      await cargar()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar') }
    finally { setSaving(false) }
  }

  const eliminar = async id => {
    await api.delete(`/departamentos/${id}`)
    setConfirmId(null)
    cargar()
  }

  return (
    <div>
      {modal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-md shadow-2xl">
            <h3 className="font-bold text-slate-800 dark:text-white mb-4">
              {editId ? 'Editar departamento' : 'Nuevo departamento'}
            </h3>
            <div className="space-y-3">
              <div>
                <label className="label">Nombre</label>
                <input className="input" value={form.nombre} placeholder="Ingresar departamento"
                  onChange={e=>setForm({...form,nombre:e.target.value})} autoFocus/>
              </div>
              <div>
                <label className="label">Descripción (opcional)</label>
                <input className="input" value={form.descripcion} placeholder="Ingresar descripción del departamento"
                  onChange={e=>setForm({...form,descripcion:e.target.value})}/>
              </div>
              {error && <p className="text-xs text-red-500">{error}</p>}
            </div>
            <div className="flex gap-2 justify-end mt-5">
              <button onClick={()=>setModal(false)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={guardar} disabled={saving} className="btn-primary btn-sm">
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar departamento?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">
              El personal ya asignado a este departamento conserva su historial, pero dejará de aparecer disponible para nuevas asignaciones.
            </p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmId(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={()=>eliminar(confirmId)} className="btn-danger btn-sm">Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Departamentos" eyebrow="Administración" className="mb-6"><button onClick={abrirNuevo} className="btn-primary flex items-center gap-2">
          <Plus size={16}/> Nuevo departamento
        </button></PageHeader>

      <div className="card overflow-hidden">
        <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
          {loading && <div className="py-12 text-center text-slate-400 text-sm">Cargando...</div>}
          {!loading && !deps.length && (
            <div className="py-12 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
              <Building size={28} className="opacity-40"/>
              No hay departamentos registrados
            </div>
          )}
          {deps.map(d => (
            <div key={d.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
              <div className="w-9 h-9 rounded-lg bg-cyan-50 dark:bg-cyan-900/20 text-[#0b4f9e] dark:text-cyan-400 flex items-center justify-center shrink-0">
                <Building size={16}/>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-slate-800 dark:text-white">{d.nombre}</div>
                {d.descripcion && <div className="text-xs text-slate-400 truncate">{d.descripcion}</div>}
              </div>
              <div className="flex gap-2 shrink-0">
                <button onClick={()=>abrirEditar(d)} className="btn-secondary btn-sm flex items-center gap-1.5">
                  <Pencil size={13}/>
                </button>
                <button onClick={()=>setConfirmId(d.id)} className="btn-danger btn-sm flex items-center gap-1.5">
                  <Trash2 size={13}/>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
