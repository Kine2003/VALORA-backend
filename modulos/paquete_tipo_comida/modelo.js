import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'paquete_tipo_comida',
  seccion: 'cocina',
  claves: ['id_paquete', 'id_tipo_comida'],
  visibles: ['id_paquete', 'id_tipo_comida', 'precio_base_centavos', 'min_personas', 'max_personas', 'vigente_desde', 'vigente_hasta', 'activo'],
  editables: ['id_paquete', 'id_tipo_comida', 'precio_base_centavos', 'min_personas', 'max_personas', 'vigente_desde', 'vigente_hasta', 'activo'],
  alta: true,
  baja: 'desactivar',
  bloqueo: 7250419,
});
