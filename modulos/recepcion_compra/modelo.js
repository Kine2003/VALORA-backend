import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'recepcion_compra',
  seccion: 'inventario',
  claves: ['id_recepcion'],
  visibles: ['id_recepcion', 'id_compra', 'id_recibido_por', 'fecha', 'numero_guia', 'observaciones'],
  editables: [],
  alta: false,
  baja: null,
});
