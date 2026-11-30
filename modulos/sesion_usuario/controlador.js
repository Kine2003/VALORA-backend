import modelo from './modelo.js';
import { crearControladorTabla } from '../controlador-tabla.js';

export default crearControladorTabla(modelo);

export function revocar(api, _datos, _peticion, usuario, [id]) {
  return api.revocarSesionAdmin(id, usuario);
}
