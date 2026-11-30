import modelo from './modelo.js';
import controlador, { cambiarEstado } from './controlador.js';
import { rutasTabla } from '../rutas-tabla.js';

export default [
  ...rutasTabla(modelo, controlador),
  [/^\/admin\/facturas\/(\d+)\/(emitir|anular)$/u,{metodo:'POST',equipo:true,capacidad:'finanzas',ejecutar:cambiarEstado}],
];
