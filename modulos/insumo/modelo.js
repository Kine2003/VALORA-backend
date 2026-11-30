import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'insumo',
  seccion: 'inventario',
  claves: ['id_insumo'],
  visibles: ['id_insumo', 'codigo', 'nombre', 'unidad_base', 'stock_minimo', 'requiere_vencimiento', 'activo', 'alergenos_declarados', 'costo_unitario'],
  editables: ['codigo', 'nombre', 'unidad_base', 'stock_minimo', 'requiere_vencimiento', 'activo', 'alergenos_declarados', 'costo_unitario'],
  alta: true,
  baja: 'desactivar',
  equipo: {
    COMPRAS_LOGISTICA: ['codigo', 'nombre', 'unidad_base', 'stock_minimo', 'requiere_vencimiento', 'activo', 'alergenos_declarados'],
    HSE: [],
    NUTRICIONISTA: ['alergenos_declarados'],
    GERENTE_NEGOCIOS: [],
    JEFE_OPERACIONES: [],
  },
  visiblesEquipo: ['nombre', 'codigo', 'unidad_base', 'activo', 'requiere_vencimiento', 'alergenos_declarados'],
  altasEquipo: ['COMPRAS_LOGISTICA'],
  opciones: {
    unidad_base: ['G', 'ML', 'UNIDAD'],
  },
  bloqueo: 7250419,
  async antesDeGuardar({ db, fila, valores }) {
    if (!fila || !valores.unidad_base || valores.unidad_base === fila.unidad_base) return;
    const { rows: [uso] } = await db.query(
      'SELECT EXISTS(SELECT 1 FROM lote_insumo WHERE id_insumo=$1) OR EXISTS(SELECT 1 FROM composicion_opcion WHERE id_insumo=$1) AS usado',
      [fila.id_insumo]
    );
    if (uso.usado) throw error('La unidad de un ingrediente con recetas o movimientos no se puede cambiar.', 409);
  },
});
