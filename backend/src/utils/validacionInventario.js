// Validación de documentos y recepciones; no reemplaza las reglas de autorización.
const proveedorValido = value => {
  const s=String(value||'').trim()
  return s.length>=2 && s.length<=150 && /[\p{L}]/u.test(s) && /^[\p{L}\p{M}\p{N} .,&'()\/-]+$/u.test(s)
}
const referenciaValida = value => /^[\p{L}\p{N}][\p{L}\p{N} ._\/-]{0,79}$/u.test(String(value||'').trim())
const facturaValida = value => /^\d+(?:-\d+)*$/.test(String(value||'').trim()) && String(value||'').trim().length<=80
const fechaValida = value => {
  const s = String(value || '')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const d = new Date(`${s}T12:00:00Z`)
  return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0,10) === s
}
function validarEntrada({proveedor,num_factura,referencia_recepcion,fecha_factura}) {
  if (!proveedorValido(proveedor)) return 'Proveedor inválido: revisá la razón social o nombre comercial'
  if (num_factura && !facturaValida(num_factura)) return 'Número de factura: solo números y guiones'
  if (referencia_recepcion && !referenciaValida(referencia_recepcion)) return 'Referencia de recepción inválida'
  if (!String(num_factura||'').trim() && !String(referencia_recepcion||'').trim())
    return 'Sin factura, registrá el número de guía o acta de recepción'
  if (num_factura && !fechaValida(fecha_factura)) return 'La fecha de factura es obligatoria cuando hay factura'
  if (!num_factura && fecha_factura) return 'No se puede registrar una fecha de factura pendiente'
  return ''
}
module.exports = { proveedorValido, referenciaValida, facturaValida, fechaValida, validarEntrada }
