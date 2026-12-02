import { error } from '../validacion.js';
import { registrarLecturas } from '../lectura_aviso/modelo.js';
import { modelos } from '../index.js';

export async function destinoInventario(db, tipo, id) {
  if (tipo === 'i') {
    const {rows:[fila]} = await db.query('SELECT tipo, referencia, fecha, datos, resultado FROM operacion_cocina WHERE id_operacion=$1',[id]);
    if (!fila) throw error('No se encontró la operación.',404);
    return {titulo:fila.tipo.replaceAll('_',' '), registro:fila, compraId:fila.resultado?.idCompra ?? null};
  }
  const {rows:[aviso]} = await db.query(`SELECT recurso,clave,accion,creado_en FROM auditoria_admin WHERE id_auditoria=$1 AND recurso IN ('insumo','compra','detalle_compra','recepcion_compra','proveedor','proveedor_insumo','kardex','lote_insumo')`,[id]);
  if (!aviso) throw error('No se encontró el movimiento.',404);
  const modelo = modelos.get(aviso.recurso);
  const fila = await modelo.obtener(db,modelo.claves.map(k=>aviso.clave[k]),modelo.visibles);
  return {titulo:aviso.recurso.replaceAll('_',' '), registro:fila ?? aviso};
}

export function avisar(db, id, mensaje) {
  return db.query('INSERT INTO aviso_pedido(id_solicitud,mensaje) VALUES($1,$2)', [id,mensaje]);
}

function avisosVisibles(administrador) {
  const pedidos = `SELECT 'p-'||a.id_aviso AS id, 'PEDIDOS' AS tipo, a.mensaje, a.creado_en AS "creadoEn",
      a.id_solicitud::text AS "pedidoId", a.resumen->>'motivo' AS motivo, a.resumen,NULL::text AS "compraId"
    FROM aviso_pedido a JOIN solicitud s USING(id_solicitud) JOIN cliente c USING(id_cliente)`;
  if (!administrador) return pedidos+' WHERE c.id_usuario=$1';
  return pedidos+` UNION ALL
    SELECT 'a-'||a.id_auditoria,'INVENTARIO','Pedido pagado. Falta para cocina: '||(a.clave->>'faltantes'),
      a.creado_en,s.id_solicitud::text,s.motivo,NULL,NULL FROM auditoria_admin a JOIN solicitud s ON s.id_solicitud::text=(a.clave->>'pedidoId')
      WHERE a.recurso='faltante_pedido'
    UNION ALL SELECT 'i-'||id_operacion,'INVENTARIO',initcap(lower(tipo))||' registrada. Referencia '||referencia||'.',
      fecha,NULL,NULL,NULL,CASE WHEN tipo='COMPRA' AND resultado ? 'factura' THEN resultado->>'idCompra' END FROM operacion_cocina
    UNION ALL SELECT 'a-'||id_auditoria,'INVENTARIO',
      CASE accion WHEN 'POST' THEN 'Alta de ' WHEN 'DELETE' THEN 'Baja de ' ELSE 'Actualización de ' END
        ||replace(recurso,'_',' ')||COALESCE(' ('||
        (SELECT string_agg(replace(key,'id_','')||' '||value,', ' ORDER BY key) FROM jsonb_each_text(clave))||')','')||'.',
      creado_en,NULL,NULL,NULL,NULL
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
