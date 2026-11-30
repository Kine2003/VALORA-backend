import modelo from './modelo.js';
import { crearControladorTabla } from '../controlador-tabla.js';

export default crearControladorTabla(modelo);

export function crearCuenta(api, datos, _peticion, usuario) {
  return api.crearCuentaAdmin(datos, usuario);
}
