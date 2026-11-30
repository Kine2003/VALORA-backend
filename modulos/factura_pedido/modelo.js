export async function facturasVisibles(db, pedido, usuario, administrador) {
  const {rows} = await db.query(`SELECT f.* FROM solicitud s JOIN cliente c USING(id_cliente)
    LEFT JOIN factura_pedido f USING(id_solicitud)
    WHERE s.tipo='PEDIDO' AND s.id_solicitud=$1 AND (c.id_usuario=$2 OR $3)
    ORDER BY f.id_factura DESC`,[pedido,usuario,administrador]);
  return rows;
}
