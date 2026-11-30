import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'factura',
  seccion: 'finanzas',
  claves: ['id_factura'],
  visibles: ['id_factura', 'numero', 'id_cliente', 'id_emitido_por', 'fecha_emision', 'estado', 'razon_social_fact', 'identificacion_fact', 'direccion_fact', 'correo_fact', 'moneda', 'observaciones'],
  editables: ['numero', 'id_cliente', 'razon_social_fact', 'identificacion_fact', 'direccion_fact', 'correo_fact', 'observaciones'],
  alta: true,
  baja: 'eliminar',
  bajaSoloAdmin: true,
  equipo: {
    CONTADORA: ['numero', 'id_cliente', 'razon_social_fact', 'identificacion_fact', 'direccion_fact', 'correo_fact', 'observaciones'],
  },
  altasEquipo: ['CONTADORA'],
  bloqueo: 892032,
  antesDeGuardar({ fila, valores, usuario }) {
    if (fila && fila.estado !== 'BORRADOR') throw error('Una factura emitida se anula desde Facturación.', 409);
    if (!fila) {
      valores.id_emitido_por = usuario.id;
      valores.estado = 'BORRADOR';
    }
  },
});
