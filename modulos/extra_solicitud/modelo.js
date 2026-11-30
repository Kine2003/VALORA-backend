import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'extra_solicitud',
  seccion: 'pedidos',
  claves: ['id_detalle', 'id_extra'],
  visibles: ['id_detalle', 'id_extra', 'precio_centavos'],
  editables: [],
  alta: false,
  baja: null,
});
