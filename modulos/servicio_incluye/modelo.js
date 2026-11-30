import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'servicio_incluye',
  seccion: 'cocina',
  claves: ['id_servicio', 'orden'],
  visibles: ['id_servicio', 'orden', 'descripcion'],
  editables: ['id_servicio', 'orden', 'descripcion'],
  alta: true,
  baja: 'eliminar',
  bloqueo: 7250419,
});
