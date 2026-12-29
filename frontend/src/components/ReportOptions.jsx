export function GraphOption({checked,onChange,disabled=false}){
 return <label className="hsl-graph-field"><span className="label" aria-hidden="true">Opciones</span><span className="hsl-graph-option"><input type="checkbox" checked={checked} onChange={e=>onChange(e.target.checked)} disabled={disabled}/><span>Incluir gráficas</span></span></label>
}
