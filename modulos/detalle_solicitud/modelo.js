import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'detalle_solicitud',
  seccion: 'pedidos',
  claves: ['id_detalle'],
  visibles: ['id_detalle', 'id_solicitud', 'id_menu', 'personas', 'precio_base_centavos', 'precio_menu_centavos', 'notas'],
  editables: ['notas'],
  alta: false,
  baja: null,
});
