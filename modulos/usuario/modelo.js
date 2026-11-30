import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'usuario',
  seccion: 'personas',
  claves: ['id_usuario'],
  visibles: ['id_usuario', 'nombre', 'correo', 'activo', 'correo_verificado', 'creado_en', 'ultimo_acceso'],
  editables: ['nombre', 'correo', 'activo'],
  alta: false,
  baja: 'desactivar',
  bloqueo: 892031,
  controlaAcceso: true,
});
