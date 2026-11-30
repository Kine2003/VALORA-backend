import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'servicio_contratado',
  seccion: 'pedidos',
  claves: ['id_servicio_contratado'],
  visibles: ['id_servicio_contratado', 'id_contrato', 'codigo_linea', 'id_menu_predeterminado', 'hora_inicio', 'hora_fin', 'personas_habituales', 'precio_persona_centavos', 'activo'],
  editables: ['id_contrato', 'codigo_linea', 'id_menu_predeterminado', 'hora_inicio', 'hora_fin', 'personas_habituales', 'precio_persona_centavos', 'activo'],
  alta: true,
  baja: 'desactivar',
  async antesDeGuardar({ db, fila, valores }) {
    if (fila && valores.id_menu_predeterminado === undefined) return;
    const { rows: [opcion] } = await db.query('SELECT tipo,activo FROM opcion_paquete WHERE id_opcion=$1 FOR SHARE', [valores.id_menu_predeterminado]);
    if (opcion?.tipo !== 'MENU' || opcion.activo !== 1) throw error('Selecciona un menú activo para la línea del contrato.');
  },
});
