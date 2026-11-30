import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'detalle_compra',
  seccion: 'inventario',
  claves: ['id_detalle_compra'],
  visibles: ['id_detalle_compra', 'id_compra', 'id_insumo', 'cantidad_base', 'precio_unitario_base'],
  editables: [],
  alta: false,
  baja: null,
});
