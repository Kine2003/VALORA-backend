import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'contrato',
  seccion: 'pedidos',
  claves: ['id_contrato'],
  visibles: ['id_contrato', 'codigo', 'id_cliente', 'fecha_inicio', 'fecha_fin', 'estado', 'entrega', 'direccion_servicio', 'id_registrado_por', 'observaciones', 'creado_en'],
  editables: ['codigo', 'id_cliente', 'fecha_inicio', 'fecha_fin', 'estado', 'entrega', 'direccion_servicio', 'observaciones'],
  alta: true,
  baja: null,
  opciones: {
    estado: ['BORRADOR', 'VIGENTE', 'SUSPENDIDO', 'FINALIZADO', 'CANCELADO'],
    entrega: ['RETIRO', 'DOMICILIO'],
  },
  antesDeGuardar({ fila, valores, usuario }) {
    if (!fila) valores.id_registrado_por = usuario.id;
  },
});
