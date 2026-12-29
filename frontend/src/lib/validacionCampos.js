// Presentación solamente: la validación autoritativa se aplica en el backend.
export const soloDigitos=(v,n)=>String(v||'').replace(/\D/g,'').slice(0,n)
export const identidadValida=v=>/^\d{13}$/.test(soloDigitos(v,14))
export function formatoIdentidad(v) {
  const d=soloDigitos(v,13)
  return [d.slice(0,4),d.slice(4,8),d.slice(8)].filter(Boolean).join('-')
}
export const soloLetras=v=>/^[\p{L}]+(?: [\p{L}]+)*$/u.test(String(v||'').trim())
