import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'rol',
  seccion: 'personas',
  claves: ['id_rol'],
  visibles: ['id_rol', 'codigo', 'nombre', 'descripcion', 'activo'],
  editables: ['nombre', 'descripcion', 'activo'],
  alta: false,
  baja: 'desactivar',
  bloqueo: 892031,
  controlaAcceso: true,
});
