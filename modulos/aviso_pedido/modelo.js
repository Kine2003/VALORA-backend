export function avisar(db, id, mensaje) {
  return db.query('INSERT INTO aviso_pedido(id_solicitud,mensaje) VALUES($1,$2)', [id,mensaje]);
}

export async function leerAvisos(db, idUsuario = null) {
  const pedidos = `SELECT 'p-'||a.id_aviso AS id, 'PEDIDOS' AS tipo, a.mensaje, a.creado_en AS "creadoEn",
      a.id_solicitud::text AS "pedidoId"
    FROM aviso_pedido a JOIN solicitud s USING(id_solicitud) JOIN cliente c USING(id_cliente)
    WHERE $1::bigint IS NULL OR c.id_usuario=$1`;
  const inventario = `SELECT 'i-'||id_operacion,'INVENTARIO',initcap(lower(tipo))||' registrada. Referencia '||referencia||'.', fecha,NULL
    FROM operacion_cocina
    UNION ALL SELECT 'a-'||id_auditoria,'INVENTARIO',
      CASE accion WHEN 'POST' THEN 'Alta de ' WHEN 'DELETE' THEN 'Baja de ' ELSE 'Actualización de ' END
        ||replace(recurso,'_',' ')||'.',creado_en,NULL
    FROM auditoria_admin WHERE recurso IN ('insumo','compra','detalle_compra','recepcion_compra','proveedor','proveedor_insumo','kardex','lote_insumo')`;
  const union = idUsuario === null ? pedidos + ' UNION ALL ' + inventario : pedidos;
  const {rows} = await db.query('SELECT * FROM (' + union + ') avisos ORDER BY "creadoEn" DESC,id DESC LIMIT 200',[idUsuario]);
  return {avisos:rows};
}
