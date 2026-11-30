import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'proveedor_insumo',
  seccion: 'inventario',
  claves: ['id_proveedor', 'id_insumo'],
  visibles: ['id_proveedor', 'id_insumo', 'precio_referencia_base', 'plazo_entrega_dias', 'compra_minima_base', 'activo'],
  editables: ['id_proveedor', 'id_insumo', 'precio_referencia_base', 'plazo_entrega_dias', 'compra_minima_base', 'activo'],
  alta: true,
  baja: 'desactivar',
  equipo: {
    COMPRAS_LOGISTICA: ['id_proveedor', 'id_insumo', 'precio_referencia_base', 'plazo_entrega_dias', 'compra_minima_base', 'activo'],
  },
  altasEquipo: ['COMPRAS_LOGISTICA'],
  bloqueo: 7250419,
});
