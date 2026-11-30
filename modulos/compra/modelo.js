import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'compra',
  seccion: 'inventario',
  claves: ['id_compra'],
  visibles: ['id_compra', 'numero', 'id_proveedor', 'id_creado_por', 'fecha', 'fecha_entrega_prevista', 'estado', 'observaciones'],
  editables: ['observaciones', 'fecha_entrega_prevista'],
  alta: false,
  baja: null,
});
