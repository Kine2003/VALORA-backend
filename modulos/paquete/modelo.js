import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'paquete',
  seccion: 'cocina',
  claves: ['id_paquete'],
  visibles: ['id_paquete', 'id_servicio', 'nombre', 'descripcion', 'imagen', 'imagen_alt', 'etiqueta', 'activo', 'mostrar_inicio', 'orden_inicio', 'actualizado_en'],
  editables: ['id_paquete', 'id_servicio', 'nombre', 'descripcion', 'imagen', 'imagen_alt', 'etiqueta', 'activo', 'mostrar_inicio', 'orden_inicio'],
  alta: true,
  baja: 'desactivar',
  equipo: {
    VENTAS_MARKETING: ['nombre', 'descripcion', 'imagen', 'imagen_alt', 'etiqueta', 'activo', 'mostrar_inicio', 'orden_inicio'],
  },
  bloqueo: 7250419,
});
