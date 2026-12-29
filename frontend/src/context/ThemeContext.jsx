import { createContext, useContext, useState, useEffect } from 'react'
import { useAuth } from './AuthContext'

const ThemeCtx = createContext(null)

export function ThemeProvider({ children }) {
  const {user}=useAuth()
  const prefKey=user?`hsl-appearance:${user.rol==='empleado'?'empleado':'usuario'}:${user.id}`:null
  const defaults={palette:'classic',glow:'subtle',motion:true}
  const [stored,setStored]=useState({key:null,value:defaults})
  const pref=stored.key===prefKey?stored.value:defaults
  useEffect(()=>{
    let value=defaults
    if(prefKey)try{const raw=JSON.parse(localStorage.getItem(prefKey)||'null');if(raw)value={palette:['classic','blue','violet'].includes(raw.palette)?raw.palette:'classic',glow:['none','subtle','strong'].includes(raw.glow)?raw.glow:'subtle',motion:raw.motion!==false}}catch{}
    setStored({key:prefKey,value})
  },[prefKey])
  const setAppearance=next=>{const value={...pref,...next};setStored({key:prefKey,value});if(prefKey)try{localStorage.setItem(prefKey,JSON.stringify(value))}catch{}}
  useEffect(()=>{const root=document.documentElement;root.dataset.hslPalette=pref.palette;root.dataset.hslGlow=pref.glow;root.dataset.hslMotion=pref.motion?'on':'off'},[pref.palette,pref.glow,pref.motion])
  const [dark, setDark] = useState(() => {
    const saved = localStorage.getItem('theme')
    if (saved) return saved === 'dark'
    return window.matchMedia('(prefers-color-scheme: dark)').matches
  })

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('theme', dark ? 'dark' : 'light')
  }, [dark])

  return <ThemeCtx.Provider value={{ dark, appearance:pref, setAppearance, toggle: () => setDark(d => !d) }}>{children}</ThemeCtx.Provider>
}

export const useTheme = () => useContext(ThemeCtx)
