// Títulos académicos/profesionales: no confundir con el nombre legal del firmante.
const LITERAL = new Set(['','Mtr.','Ing.','Lic.','Dr.','Dra.','Arq.','Abg.','Prof.','Profa.','M.Sc.','Ph.D.'])
function normalizarTratamiento(value='') {
  const t = String(value || '').trim()
  if (LITERAL.has(t)) return t
  if (t.length <= 24 && /^[\p{L}]{1,10}(?:\.[\p{L}]{1,10}){0,2}\.$/u.test(t)) return t
  throw new Error('Tratamiento inválido. Usá abreviaturas profesionales con punto, como Mtr. o Ing.')
}
const nombreConTratamiento = (tratamiento,nombre) => [normalizarTratamiento(tratamiento), String(nombre || '').trim()].filter(Boolean).join(' ')
module.exports = { normalizarTratamiento, nombreConTratamiento }
