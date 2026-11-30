import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'tipo_comida',
  seccion: 'cocina',
  claves: ['id_tipo_comida'],
  visibles: ['id_tipo_comida', 'codigo', 'nombre', 'activo'],
  editables: ['codigo', 'nombre', 'activo'],
  alta: true,
  baja: 'desactivar',
  opciones: {
    codigo: ['DESAYUNO', 'ALMUERZO', 'MERIENDA'],
  },
  bloqueo: 7250419,
});
