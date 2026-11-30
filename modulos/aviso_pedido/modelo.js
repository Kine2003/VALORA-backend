import { error } from '../validacion.js';
import { registrarLecturas } from '../lectura_aviso/modelo.js';

export function avisar(db, id, mensaje) {
  return db.query('INSERT INTO aviso_pedido(id_solicitud,mensaje) VALUES($1,$2)', [id,mensaje]);
}

function avisosVisibles(administrador) {
  const pedidos = `SELECT 'p-'||a.id_aviso AS id, 'PEDIDOS' AS tipo, a.mensaje, a.creado_en AS "creadoEn",
      a.id_solicitud::text AS "pedidoId", a.resumen->>'motivo' AS motivo, a.resumen
    FROM aviso_pedido a JOIN solicitud s USING(id_solicitud) JOIN cliente c USING(id_cliente)`;
  if (!administrador) return pedidos+' WHERE c.id_usuario=$1';
  return pedidos+` UNION ALL
    SELECT 'i-'||id_operacion,'INVENTARIO',initcap(lower(tipo))||' registrada. Referencia '||referencia||'.',
      fecha,NULL,NULL,NULL FROM operacion_cocina
    UNION ALL SELECT 'a-'||id_auditoria,'INVENTARIO',
      CASE accion WHEN 'POST' THEN 'Alta de ' WHEN 'DELETE' THEN 'Baja de ' ELSE 'Actualización de ' END
        ||replace(recurso,'_',' ')||COALESCE(' ('||
        (SELECT string_agg(replace(key,'id_','')||' '||value,', ' ORDER BY key) FROM jsonb_each_text(clave))||')','')||'.',
      creado_en,NULL,NULL,NULL
    FROM auditoria_admin WHERE recurso IN ('insumo','compra','detalle_compra','recepcion_compra','proveedor','proveedor_insumo','kardex','lote_insumo')`;
}

export async function leerAvisos(db, idUsuario, administrador = false) {
  const {rows} = await db.query(`SELECT avisos.*, lectura.aviso IS NOT NULL AS leido,
      (count(*) FILTER (WHERE lectura.aviso IS NULL) OVER ())::int AS pendientes
    FROM (`+avisosVisibles(administrador)+`) avisos
    LEFT JOIN lectura_aviso lectura ON lectura.id_usuario=$1 AND lectura.aviso=avisos.id
    ORDER BY leido, "creadoEn" DESC, id DESC LIMIT 200`,[idUsuario]);
  return {avisos:rows.map(({pendientes,...aviso})=>aviso), noLeidos:rows[0]?.pendientes ?? 0};
}

export async function marcarAvisosLeidos(db, idUsuario, ids, administrador = false) {
  if (!Array.isArray(ids) || ids.length > 200 || ids.some(id => typeof id !== 'string' || !/^[pia]-[1-9]\d{0,18}$/u.test(id))) {
    throw error('Selecciona hasta 200 avisos válidos.');
  }
  await registrarLecturas(db,idUsuario,ids,avisosVisibles(administrador));
  return {leidos:true};
}
