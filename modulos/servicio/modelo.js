import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'servicio',
  seccion: 'cocina',
  claves: ['id_servicio'],
  visibles: ['id_servicio', 'nombre', 'categoria', 'resumen', 'descripcion', 'etiqueta', 'frase', 'icono', 'estilo', 'activo'],
  editables: ['id_servicio', 'nombre', 'categoria', 'resumen', 'descripcion', 'etiqueta', 'frase', 'icono', 'estilo', 'activo'],
  alta: true,
  baja: 'desactivar',
  bloqueo: 7250419,
});
