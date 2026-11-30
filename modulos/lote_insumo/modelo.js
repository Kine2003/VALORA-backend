import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'lote_insumo',
  seccion: 'inventario',
  claves: ['id_lote'],
  visibles: ['id_lote', 'id_insumo', 'codigo_lote', 'id_proveedor', 'fecha_ingreso', 'fecha_vencimiento', 'bloqueado'],
  editables: ['bloqueado'],
  alta: false,
  baja: 'bloquear',
  bajaSoloAdmin: true,
  equipo: {
    HSE: [],
    GERENTE_NEGOCIOS: [],
    JEFE_OPERACIONES: [],
  },
  visiblesEquipo: ['codigo_lote', 'id_insumo', 'fecha_ingreso', 'fecha_vencimiento', 'bloqueado'],
  bloqueo: 7250419,
});
