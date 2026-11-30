import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'cliente',
  seccion: 'personas',
  claves: ['id_cliente'],
  visibles: ['id_cliente', 'id_usuario', 'nombre', 'empresa', 'identificacion', 'correo', 'telefono', 'creado_en'],
  editables: ['nombre', 'empresa', 'identificacion', 'correo', 'telefono'],
  alta: true,
  baja: null,
  equipo: {
    VENTAS_MARKETING: ['nombre', 'empresa', 'identificacion', 'correo', 'telefono'],
  },
  altasEquipo: ['VENTAS_MARKETING'],
});
