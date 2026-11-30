import modelo from './modelo.js';
import { crearControladorTabla } from '../controlador-tabla.js';

export default crearControladorTabla(modelo);

export function cambiarEstado(api, _datos, _peticion, usuario, [id, accion]) {
  return api.cambiarFactura(id, accion, usuario);
}
