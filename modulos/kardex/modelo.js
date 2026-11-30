import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'kardex',
  seccion: 'inventario',
  claves: ['id_kardex'],
  visibles: ['id_kardex', 'id_lote', 'id_solicitud', 'id_usuario', 'id_recepcion', 'id_detalle_compra', 'tipo', 'cantidad', 'motivo', 'fecha'],
  editables: [],
  alta: false,
  baja: null,
});
