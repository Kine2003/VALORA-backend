import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'detalle_factura',
  seccion: 'finanzas',
  claves: ['id_detalle_factura'],
  visibles: ['id_detalle_factura', 'id_factura', 'id_detalle_solicitud', 'id_solicitud_entrega', 'tipo_linea', 'descripcion', 'cantidad', 'precio_unitario_centavos', 'descuento_centavos', 'tasa_impuesto'],
  editables: ['id_factura', 'id_detalle_solicitud', 'id_solicitud_entrega', 'tipo_linea', 'descripcion', 'cantidad', 'precio_unitario_centavos', 'descuento_centavos', 'tasa_impuesto'],
  alta: true,
  baja: 'eliminar',
  equipo: {
    CONTADORA: ['id_factura', 'id_detalle_solicitud', 'id_solicitud_entrega', 'tipo_linea', 'descripcion', 'cantidad', 'precio_unitario_centavos', 'descuento_centavos', 'tasa_impuesto'],
  },
  altasEquipo: ['CONTADORA'],
  bajasEquipo: ['CONTADORA'],
  opciones: {
    tipo_linea: ['CATERING', 'ENTREGA'],
  },
  bloqueo: 892032,
  async antesDeGuardar({ db, fila, valores }) {
    if (fila && valores.id_factura !== undefined && String(valores.id_factura) !== String(fila.id_factura)) {
      throw error('No se puede trasladar una línea a otra factura.', 409);
    }
    const id = fila?.id_factura ?? valores.id_factura;
    const { rows: [factura] } = await db.query('SELECT estado FROM factura WHERE id_factura=$1 FOR UPDATE', [id]);
    if (factura?.estado !== 'BORRADOR') throw error('Solo se cambian líneas de facturas en borrador.', 409);
  },
});
