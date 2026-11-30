import usuario from './usuario/rutas.js';
import cliente from './cliente/rutas.js';
import rol from './rol/rutas.js';
import usuario_rol from './usuario_rol/rutas.js';
import sesion_usuario from './sesion_usuario/rutas.js';
import servicio from './servicio/rutas.js';
import servicio_incluye from './servicio_incluye/rutas.js';
import paquete from './paquete/rutas.js';
import paquete_incluye from './paquete_incluye/rutas.js';
import tipo_comida from './tipo_comida/rutas.js';
import paquete_tipo_comida from './paquete_tipo_comida/rutas.js';
import opcion_paquete from './opcion_paquete/rutas.js';
import composicion_opcion from './composicion_opcion/rutas.js';
import contrato from './contrato/rutas.js';
import solicitud from './solicitud/rutas.js';
import servicio_contratado from './servicio_contratado/rutas.js';
import detalle_solicitud from './detalle_solicitud/rutas.js';
import servicio_dia from './servicio_dia/rutas.js';
import extra_solicitud from './extra_solicitud/rutas.js';
import proveedor from './proveedor/rutas.js';
import proveedor_insumo from './proveedor_insumo/rutas.js';
import compra from './compra/rutas.js';
import detalle_compra from './detalle_compra/rutas.js';
import recepcion_compra from './recepcion_compra/rutas.js';
import insumo from './insumo/rutas.js';
import lote_insumo from './lote_insumo/rutas.js';
import kardex from './kardex/rutas.js';
import factura from './factura/rutas.js';
import detalle_factura from './detalle_factura/rutas.js';

export const rutasGestion = [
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
].flat();
