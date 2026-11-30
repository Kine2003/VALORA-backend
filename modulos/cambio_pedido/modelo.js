export async function registrarCambio(db, id, anterior, propuesta, actor, directo) {
  const {rows:[fila]} = await db.query(`
    INSERT INTO cambio_pedido(id_solicitud,anterior,propuesta,id_actor,estado,id_revisor,resuelto_en)
    VALUES($1,$2,$3,$4,CASE WHEN $5 THEN 'DIRECTO' ELSE 'PENDIENTE' END,
           CASE WHEN $5 THEN $4::bigint END, CASE WHEN $5 THEN now() END)
    RETURNING id_cambio::text AS id, estado`, [id, anterior, propuesta, actor, directo]);
  return fila;
}

export async function resolverCambio(db, id, cambio, estado, revisor) {
  const {rows:[fila]} = await db.query(`UPDATE cambio_pedido SET estado=$3, id_revisor=$4,resuelto_en=now()
    WHERE id_solicitud=$1 AND id_cambio=$2 AND estado='PENDIENTE'
    RETURNING id_cambio::text AS id, estado`, [id,cambio,estado,revisor]);
  return fila;
}
