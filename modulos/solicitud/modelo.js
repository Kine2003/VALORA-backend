import { avisarEdicionParcial, protegerEdicionParcial } from '../../servicios/cambios-pedido.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'solicitud',
  seccion: 'pedidos',
  claves: ['id_solicitud'],
  visibles: ['id_solicitud', 'id_cliente', 'id_servicio', 'id_tipo_comida', 'id_gestionado_por', 'id_solicitud_origen', 'tipo', 'estado', 'fecha_evento', 'hora_evento', 'personas', 'entrega', 'direccion', 'mensaje', 'id_servicio_contratado', 'costo_entrega_centavos', 'estado_pago', 'metodo_pago', 'pagado_en', 'referencia_pago', 'creado_en', 'inventario_descontado_en'],
  editables: ['fecha_evento', 'hora_evento', 'direccion', 'mensaje'],
  async antesDeGuardar({db,fila,valores}) {
    if (fila.tipo==='PEDIDO') await protegerEdicionParcial(db,fila.id_solicitud,valores);
  },
  despuesDeGuardar({db,fila,guardada}) {
    return avisarEdicionParcial(db,fila.id_solicitud,fila,guardada);
  },
  alta: false,
  baja: null,
  equipo: {
    VENTAS_MARKETING: ['fecha_evento', 'hora_evento', 'direccion', 'mensaje'],
    GERENTE_NEGOCIOS: [],
    JEFE_OPERACIONES: [],
  },
  visiblesEquipo: ['estado', 'fecha_evento', 'hora_evento', 'personas', 'entrega'],
  opciones: {
    estado: ['NUEVA', 'EN_REVISION', 'COTIZADA', 'CONFIRMADA', 'EN_PROCESO', 'ENTREGADA', 'RECHAZADA', 'CANCELADA'],
    entrega: ['RETIRO', 'DOMICILIO'],
  },
});
