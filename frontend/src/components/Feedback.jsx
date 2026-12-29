import React, { useEffect, useRef, useState } from 'react'
import { CheckCircle2, AlertCircle, Info, X, HelpCircle, ShieldCheck, Save } from 'lucide-react'

// Bus de mensajes desacoplado de los formularios. No utiliza diálogos nativos del navegador.
const listeners = new Set()
function emit(item) { for (const cb of listeners) cb(item) }
export function notify(text, type = 'error') { emit({ kind:'toast', text:String(text), type }) }
export function askConfirm(text) { return new Promise(resolve => emit({ kind:'confirm', text:String(text), resolve })) }
export function askText(text) { return new Promise(resolve => emit({ kind:'prompt', text:String(text), resolve })) }

export default function Feedback() {
  const [toasts,setToasts] = useState([])
  const [dialog,setDialog] = useState(null)
  const [value,setValue] = useState('')
  const dialogRef = useRef(null)
  const settledRef = useRef(false)
  useEffect(()=>{
    const handler=item=>{
      if(item.kind==='toast')setToasts(old=>[...old.slice(-3),{...item,id:Date.now()+Math.random()}])
      else { settledRef.current = false; setDialog(item); setValue('') }
    }
    listeners.add(handler)
    return ()=>listeners.delete(handler)
  },[])
  useEffect(()=>{
    if(!toasts.length)return
    const timer=setTimeout(()=>setToasts(t=>t.slice(1)),5000)
    return ()=>clearTimeout(timer)
  },[toasts])
  const close=result=>{
    if (settledRef.current) return
    settledRef.current = true
    dialog?.resolve(result)
    setDialog(null)
  }
  useEffect(()=>{
    const element = dialogRef.current
    if (!dialog || !element) return
    if (!element.open) element.showModal()
    return ()=>{ if (element.open) element.close() }
  },[dialog])
  return <>
    <div className="fixed right-4 top-4 z-[9999] w-[min(380px,calc(100vw-32px))] space-y-2" role="status" aria-live="polite">
      {toasts.map(t=><div key={t.id} className={`flex items-start gap-3 rounded-xl shadow-xl border px-4 py-3 text-sm ${t.type==='success'?'bg-emerald-50 border-emerald-300 text-emerald-800':'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-slate-100'}`}>
        {t.type==='success'?<CheckCircle2 size={20}/>:t.type==='error'?<AlertCircle size={20} className="text-red-600"/>:<Info size={20}/>}
        <span className="flex-1">{t.text}</span><button type="button" onClick={()=>setToasts(a=>a.filter(x=>x.id!==t.id))} aria-label="Cerrar mensaje"><X size={17}/></button>
      </div>)}
    </div>
    {dialog&&<dialog ref={dialogRef} onCancel={e=>{e.preventDefault();close(dialog.kind==='prompt'?null:false)}} className="w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 p-6 shadow-2xl border border-slate-200 dark:border-slate-700 backdrop:bg-slate-950/65" aria-labelledby="dialog-title" aria-describedby="dialog-message">
        <div className="flex items-center gap-3 mb-3"><span className="rounded-xl p-2.5 bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300"><ShieldCheck size={25}/></span><h2 id="dialog-title" className="font-bold text-lg">{dialog.kind==='prompt'?'Completar información':'Confirmar operación'}</h2></div>
        <p id="dialog-message" className="text-slate-600 dark:text-slate-200 mb-4">{dialog.text}</p>
        {dialog.kind==='prompt'&&<textarea autoFocus value={value} onChange={e=>setValue(e.target.value)} className="w-full border rounded-lg p-3 dark:bg-slate-900" aria-label="Respuesta" rows={3}/>}
        <div className="flex justify-end gap-2 mt-5"><button type="button" autoFocus={dialog.kind!=='prompt'} onClick={()=>close(dialog.kind==='prompt'?null:false)} className="btn-secondary inline-flex items-center gap-2"><X size={16}/> Cancelar</button><button type="button" onClick={()=>close(dialog.kind==='prompt'?value:true)} className="btn-primary inline-flex items-center gap-2"><CheckCircle2 size={16}/> Confirmar</button></div>
      </dialog>}
  </>
}
