import {lazy,Suspense,useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {FileText,X,ChefHat,WashingMachine,Scissors,CalendarDays,UserCheck,UserX,ClipboardCheck} from 'lucide-react'
import {useAuth} from '../context/AuthContext'
import './moduleReport.css'

const ReadOnlyReport=lazy(()=>import('../pages/CentroReportes').then(m=>({default:m.ReadOnlyReport})))
const ReporteLimpieza=lazy(()=>import('../pages/Reporte'))
const reports={
 limpieza:{name:'Limpieza',icon:ClipboardCheck,permission:'checklist'},
 cocina:{name:'Pedidos de Cocina',icon:ChefHat,permission:'pedidos_cocina'},
 lavanderia:{name:'Lavandería',icon:WashingMachine,permission:'operaciones_servicio'},
 sastreria:{name:'Sastrería',icon:Scissors,permission:'operaciones_servicio'},
 roles:{name:'Roles mensuales',icon:CalendarDays,permission:'roles_excel'},
 asistencia:{name:'Asistencia',icon:UserCheck,permission:'asistencia'},
 ausentismo:{name:'Ausentismo',icon:UserX,permission:'ausentismo'}
}
function ModuleReportDialog({type,config,initial,onClose}){
 const dialog=useRef(null),closeButton=useRef(null),titleId=useId(),Icon=config.icon;
 useEffect(()=>{const el=dialog.current;const previous=document.activeElement;el.showModal();closeButton.current?.focus();return()=>{if(el.open)el.close();if(previous?.isConnected)previous.focus()}},[])
 return createPortal(<dialog ref={dialog} className="hsl-module-report-dialog hsl-report-theme" aria-labelledby={titleId} onCancel={e=>{e.preventDefault();onClose()}}>
 <header className="hsl-module-report-header"><div className="hsl-module-report-title"><Icon size={23} aria-hidden="true"/><h2 id={titleId}>Reportes de {config.name}</h2></div><button ref={closeButton} type="button" className="btn-secondary btn-sm" onClick={onClose} aria-label="Cerrar reportes"><X size={18} aria-hidden="true"/> Cerrar</button></header>
 <div className="hsl-module-report-body hsl-center"><Suspense fallback={<div className="card p-5" role="status">Cargando reporte…</div>}>{type==='limpieza'?<ReporteLimpieza embedded initial={initial}/>:<ReadOnlyReport type={type} title={config.name} icon={Icon} initial={initial}/>}</Suspense></div>
 </dialog>,document.body)
}
export default function ModuleReportButton({type,initial={}}){
 const {puedeVer}=useAuth(),[open,setOpen]=useState(false),[snapshot,setSnapshot]=useState({});const config=reports[type];
 const allowed=!!config&&puedeVer('reportes')&&puedeVer(config.permission);
 useEffect(()=>{if(!allowed)setOpen(false)},[allowed]);
 if(!allowed)return null;
 return <><button type="button" className="btn-secondary hsl-module-report-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={()=>{setSnapshot({...initial});setOpen(true)}}><FileText size={17} aria-hidden="true"/> Reportes</button>{open&&<ModuleReportDialog type={type} config={config} initial={snapshot} onClose={()=>setOpen(false)}/>}</>
}
