import { AlertTriangle as HslAlertTriangle } from 'lucide-react'
import { CalendarOff as HeaderIcon } from 'lucide-react'
import {PageHeader} from '../components/PanelUI'
import { useState, useEffect } from 'react'
import api from '../lib/api'
import { CalendarOff, Plus, Trash2, Pencil } from 'lucide-react'
import MiniCalendar from '../components/MiniCalendar'

export default function Feriados() {
  const hoy = new Date()
  const [anio, setAnio]       = useState(hoy.getFullYear())
  const [feriados, setFeriados] = useState([])
  const [loading, setLoading]   = useState(true)
  const [form, setForm]         = useState({ fecha:'', descripcion:'' })
  const [error, setError]       = useState('')
  const [saving, setSaving]     = useState(false)
  const [confirmId, setConfirmId] = useState(null)
  const [editId, setEditId] = useState(null)

  const cargar = async () => {
    setLoading(true)
    try {
      const r = await api.get(`/feriados?anio=${anio}`)
      setFeriados(r.data)
    } finally { setLoading(false) }
  }

  useEffect(() => { cargar() }, [anio])

  const agregar = async () => {
    if (!form.fecha || !form.descripcion.trim()) { setError('Fecha y descripción son obligatorias'); return }
    setSaving(true); setError('')
    try {
      if (editId) await api.put(`/feriados/${editId}`, { fecha: form.fecha, descripcion: form.descripcion.trim() })
      else await api.post('/feriados', { fecha: form.fecha, descripcion: form.descripcion.trim() })
      setForm({ fecha:'', descripcion:'' }); setEditId(null)
      await cargar()
    } catch(e) { setError(e.response?.data?.error || 'Error al guardar el feriado') }
    finally { setSaving(false) }
  }

  const abrirEditar = f => { setForm({ fecha:String(f.fecha).slice(0,10), descripcion:f.descripcion }); setEditId(f.id); setError('') }
  const cancelarEdicion = () => { setForm({ fecha:'', descripcion:'' }); setEditId(null); setError('') }

  const eliminar = async id => {
    await api.delete(`/feriados/${id}`)
    setConfirmId(null)
    cargar()
  }

  return (
    <div>
      {confirmId && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="card p-6 w-full max-w-sm shadow-2xl">
            <div className="text-3xl mb-3"><HslAlertTriangle className="hsl-inline-icon" aria-hidden="true" focusable="false"/></div>
            <h3 className="font-bold text-slate-800 dark:text-white mb-2">¿Eliminar feriado?</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mb-5">Ese día dejará de excluirse del conteo de vacaciones.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={()=>setConfirmId(null)} className="btn-secondary btn-sm">Cancelar</button>
              <button onClick={()=>eliminar(confirmId)} className="btn-danger btn-sm">Sí, eliminar</button>
            </div>
          </div>
        </div>
      )}

      <PageHeader icon={HeaderIcon} title="Feriados" eyebrow="Administración" className="mb-6"><MiniCalendar mode="year" value={anio} onSelect={setAnio}/></PageHeader>

      <div className="card p-5 mb-5">
        <p className="text-xs text-slate-600 dark:text-slate-300 mb-3">Los feriados se excluyen del conteo de días hábiles de vacaciones, permisos e incapacidades.</p>
        <h3 className="font-semibold text-slate-700 dark:text-slate-200 mb-4 flex items-center gap-2">
          <Plus size={16}/> {editId ? 'Editar feriado' : 'Agregar feriado'}
        </h3>
        <div className="flex gap-3 flex-wrap items-end">
          <div className="flex-1 min-w-40">
            <label className="label">Fecha</label>
            <input className="input" type="date" value={form.fecha} onChange={e=>setForm({...form,fecha:e.target.value})}/>
          </div>
          <div className="flex-[2] min-w-48">
            <label className="label">Descripción</label>
            <input className="input" placeholder="Ingresar descripción del feriado" value={form.descripcion}
              onChange={e=>setForm({...form,descripcion:e.target.value})} onKeyDown={e=>e.key==='Enter'&&agregar()}/>
          </div>
          <button onClick={agregar} disabled={saving} className="btn-primary btn-sm shrink-0">
            {saving ? 'Guardando...' : (editId ? 'Guardar cambios' : 'Agregar')}
          </button>
          {editId && <button onClick={cancelarEdicion} className="btn-secondary btn-sm shrink-0">Cancelar</button>}
        </div>
        {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
      </div>

      <div className="card overflow-hidden">
        <div className="divide-y divide-slate-50 dark:divide-slate-700/50">
          {loading && <div className="py-12 text-center text-slate-400 text-sm">Cargando...</div>}
          {!loading && !feriados.length && (
            <div className="py-12 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
              <CalendarOff size={28} className="opacity-40"/>
              No hay feriados registrados para {anio}
            </div>
          )}
          {feriados.map(f => (
            <div key={f.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-700/30 transition-colors">
              <div className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
                <CalendarOff size={16}/>
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium text-sm text-slate-800 dark:text-white">{f.descripcion}</div>
                <div className="text-xs text-slate-400">
                  {new Date(f.fecha+'T12:00:00').toLocaleDateString('es-HN', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}
                </div>
              </div>
              <button onClick={()=>abrirEditar(f)} className="btn-secondary btn-sm flex items-center gap-1.5 shrink-0">
                <Pencil size={13} strokeWidth={2}/>
              </button>
              <button onClick={()=>setConfirmId(f.id)} className="btn-danger btn-sm flex items-center gap-1.5 shrink-0">
                <Trash2 size={13} strokeWidth={2}/>
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
