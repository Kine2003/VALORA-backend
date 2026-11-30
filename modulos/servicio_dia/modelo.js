import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'servicio_dia',
  seccion: 'pedidos',
  claves: ['id_servicio_contratado', 'dia_semana'],
  visibles: ['id_servicio_contratado', 'dia_semana'],
  editables: ['id_servicio_contratado', 'dia_semana'],
  alta: true,
  baja: 'eliminar',
});
