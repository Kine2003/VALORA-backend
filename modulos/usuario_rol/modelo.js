import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'usuario_rol',
  seccion: 'personas',
  claves: ['id_usuario', 'id_rol'],
  visibles: ['id_usuario', 'id_rol', 'asignado_en'],
  editables: ['id_usuario', 'id_rol'],
  alta: true,
  baja: 'eliminar',
  bloqueo: 892031,
  controlaAcceso: true,
});
