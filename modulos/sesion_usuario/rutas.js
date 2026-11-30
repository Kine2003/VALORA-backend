import modelo from './modelo.js';
import controlador, { revocar } from './controlador.js';
import { rutasTabla } from '../rutas-tabla.js';

export default [
  ...rutasTabla(modelo, controlador),
  [/^\/admin\/sesiones\/(\d+)\/revocar$/u,{metodo:'POST',soloAdmin:true,ejecutar:revocar}],
];
