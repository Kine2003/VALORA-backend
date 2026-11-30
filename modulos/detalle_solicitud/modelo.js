import { avisarEdicionParcial, protegerEdicionParcial } from '../../servicios/cambios-pedido.js';
import { error } from '../validacion.js';
import { avisar } from '../aviso_pedido/modelo.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'detalle_solicitud',
  seccion: 'pedidos',
  claves: ['id_detalle'],
  visibles: ['id_detalle', 'id_solicitud', 'id_menu', 'personas', 'precio_base_centavos', 'precio_menu_centavos', 'notas'],
  editables: ['notas'],
  async antesDeGuardar({db,fila,valores,metodo}) {
    await protegerEdicionParcial(db,fila.id_solicitud,valores,true);
    if (metodo !== 'DELETE') return;
    const {rows:[pedido]}=await db.query('SELECT estado_pago FROM solicitud WHERE id_solicitud=$1',[fila.id_solicitud]);
    if (['SIMULADO','PAGADO'].includes(pedido.estado_pago)) throw error('Para modificar un pedido pagado, usa el editor del pedido y revisa el nuevo importe.',409);
    const restantes=await db.query('SELECT 1 FROM detalle_solicitud WHERE id_solicitud=$1 AND id_detalle<>$2 LIMIT 1',[fila.id_solicitud,fila.id_detalle]);
    if (!restantes.rowCount) throw error('El pedido necesita al menos un paquete. Para retirar el pedido completo, cancélalo desde Solicitudes.',409);
    await db.query('DELETE FROM extra_solicitud WHERE id_detalle=$1',[fila.id_detalle]);
    await db.query('UPDATE solicitud SET mensaje=mensaje WHERE id_solicitud=$1',[fila.id_solicitud]);
    await avisar(db,fila.id_solicitud,'El equipo retiró el paquete '+fila.id_menu+' del pedido. Puedes revisar el total actualizado en Mis pedidos.');
  },
  despuesDeGuardar({db,fila,guardada}) {
    return avisarEdicionParcial(db,fila.id_solicitud,fila,guardada);
  },
  alta: false,
  baja: 'eliminar',
  bajaSoloAdmin: true,
});
