import usuario from './usuario/modelo.js';
import cliente from './cliente/modelo.js';
import rol from './rol/modelo.js';
import usuario_rol from './usuario_rol/modelo.js';
import sesion_usuario from './sesion_usuario/modelo.js';
import servicio from './servicio/modelo.js';
import servicio_incluye from './servicio_incluye/modelo.js';
import paquete from './paquete/modelo.js';
import paquete_incluye from './paquete_incluye/modelo.js';
import tipo_comida from './tipo_comida/modelo.js';
import paquete_tipo_comida from './paquete_tipo_comida/modelo.js';
import opcion_paquete from './opcion_paquete/modelo.js';
import composicion_opcion from './composicion_opcion/modelo.js';
import contrato from './contrato/modelo.js';
import solicitud from './solicitud/modelo.js';
import servicio_contratado from './servicio_contratado/modelo.js';
import detalle_solicitud from './detalle_solicitud/modelo.js';
import servicio_dia from './servicio_dia/modelo.js';
import extra_solicitud from './extra_solicitud/modelo.js';
import proveedor from './proveedor/modelo.js';
import proveedor_insumo from './proveedor_insumo/modelo.js';
import compra from './compra/modelo.js';
import detalle_compra from './detalle_compra/modelo.js';
import recepcion_compra from './recepcion_compra/modelo.js';
import insumo from './insumo/modelo.js';
import lote_insumo from './lote_insumo/modelo.js';
import kardex from './kardex/modelo.js';
import factura from './factura/modelo.js';
import detalle_factura from './detalle_factura/modelo.js';

export const modelos = new Map([
  usuario,
  cliente,
  rol,
  usuario_rol,
  sesion_usuario,
  servicio,
  servicio_incluye,
  paquete,
  paquete_incluye,
  tipo_comida,
  paquete_tipo_comida,
  opcion_paquete,
  composicion_opcion,
  contrato,
  solicitud,
  servicio_contratado,
  detalle_solicitud,
  servicio_dia,
  extra_solicitud,
  proveedor,
  proveedor_insumo,
  compra,
  detalle_compra,
  recepcion_compra,
  insumo,
  lote_insumo,
  kardex,
  factura,
  detalle_factura,
].map(modelo => [modelo.nombre, modelo]));
