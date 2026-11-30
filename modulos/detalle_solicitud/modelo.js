import { avisarEdicionParcial, protegerEdicionParcial } from '../../servicios/cambios-pedido.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'detalle_solicitud',
  seccion: 'pedidos',
  claves: ['id_detalle'],
  visibles: ['id_detalle', 'id_solicitud', 'id_menu', 'personas', 'precio_base_centavos', 'precio_menu_centavos', 'notas'],
  editables: ['notas'],
  async antesDeGuardar({db,fila,valores}) {
    await protegerEdicionParcial(db,fila.id_solicitud,valores,true);
  },
  despuesDeGuardar({db,fila,guardada}) {
    return avisarEdicionParcial(db,fila.id_solicitud,fila,guardada);
  },
  alta: false,
  baja: null,
});
