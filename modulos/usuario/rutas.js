import modelo from './modelo.js';
import controlador, { crearCuenta } from './controlador.js';
import { rutasTabla } from '../rutas-tabla.js';

export default [
  ...rutasTabla(modelo, controlador),
  ['/admin/usuarios',{metodo:'POST',soloAdmin:true,estado:201,ejecutar:crearCuenta}],
];
