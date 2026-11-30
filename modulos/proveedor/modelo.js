import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'proveedor',
  seccion: 'inventario',
  claves: ['id_proveedor'],
  visibles: ['id_proveedor', 'identificacion', 'razon_social', 'contacto', 'telefono', 'correo', 'direccion', 'activo'],
  editables: ['identificacion', 'razon_social', 'contacto', 'telefono', 'correo', 'direccion', 'activo'],
  alta: true,
  baja: 'desactivar',
  equipo: {
    COMPRAS_LOGISTICA: ['identificacion', 'razon_social', 'contacto', 'telefono', 'correo', 'direccion', 'activo'],
  },
  altasEquipo: ['COMPRAS_LOGISTICA'],
  bloqueo: 7250419,
});
