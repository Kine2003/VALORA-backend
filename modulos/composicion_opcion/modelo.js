import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'composicion_opcion',
  seccion: 'cocina',
  claves: ['id_opcion', 'id_insumo'],
  visibles: ['id_opcion', 'id_insumo', 'cantidad_por_persona'],
  editables: [],
  alta: false,
  baja: null,
  bloqueo: 7250419,
});
