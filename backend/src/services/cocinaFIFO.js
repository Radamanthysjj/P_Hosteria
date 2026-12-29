/** Descuenta capas PEPS dentro de la misma transacción que el movimiento. */
async function descontarCapas(cx,itemId,qty,movimientoId) {
  let resto=Math.round(Number(qty)*100)/100
  const [capas]=await cx.query('SELECT id,cantidad_restante,precio_unitario FROM cocina_capas_costo WHERE item_id=? AND cantidad_restante>0 ORDER BY id FOR UPDATE',[itemId])
  const disponible=capas.reduce((v,c)=>v+Number(c.cantidad_restante),0)
  // Stock anterior a la incorporación del módulo: sin factura/precio histórico verificable.
  // No se inventan costos para completar la valoración.
  if(disponible+0.00001<resto) throw Object.assign(new Error('Existen existencias antiguas sin costo histórico registrado. Regularice la valoración inicial antes de efectuar esta salida.'),{status:409})
  for(const capa of capas){
    if(resto<=0)break
    const tomar=Math.min(resto,Number(capa.cantidad_restante))
    await cx.query('UPDATE cocina_capas_costo SET cantidad_restante=cantidad_restante-? WHERE id=?',[tomar,capa.id])
    await cx.query('INSERT INTO cocina_salidas_costo(movimiento_id,capa_id,cantidad,costo_unitario) VALUES (?,?,?,?)',[movimientoId,capa.id,tomar,capa.precio_unitario])
    resto=Math.round((resto-tomar)*100)/100
  }
}
module.exports={descontarCapas}
