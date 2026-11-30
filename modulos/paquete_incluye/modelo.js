import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'paquete_incluye',
  seccion: 'cocina',
  claves: ['id_paquete', 'orden'],
  visibles: ['id_paquete', 'orden', 'descripcion'],
  editables: ['id_paquete', 'orden', 'descripcion'],
  alta: true,
  baja: 'eliminar',
  bloqueo: 7250419,
});
