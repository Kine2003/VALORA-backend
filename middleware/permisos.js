import { esCargo, permiteEquipo } from '../lib/equipo.js';
import { leerToken } from '../lib/autorizacion.js';
import { error } from '../modulos/validacion.js';

const rolesGestion = ['ADMINISTRADOR', 'CATALOGO', 'OPERACIONES', 'FINANZAS'];
const rolesSolicitudes = ['ADMINISTRADOR', 'OPERACIONES', 'VENTAS_MARKETING', 'JEFE_OPERACIONES'];
const rolesArea = {
  cocina: ['CATALOGO','OPERACIONES'],
  inventario: ['OPERACIONES'],
  operaciones: ['OPERACIONES'],
  pedidos: ['OPERACIONES','FINANZAS'],
};

export async function autorizarRuta(ruta, peticion, api) {
  const token = leerToken(peticion);
  const usuario = token && api.obtenerSesion ? await api.obtenerSesion(token) : null;
  if (!ruta.autenticado && !ruta.soloAdmin && !ruta.equipo) return usuario;
  if (!usuario) throw error('Inicia sesión para continuar.', 401);
  const tieneRol = permitidos => permitidos.some(rol => usuario.roles.includes(rol));
  if (usuario.roles.includes('ADMINISTRADOR')) return usuario;
  if (ruta.soloAdmin) throw error('Esta sección requiere una cuenta de administrador.', 403);
  if (ruta.ventas) {
    if (!tieneRol(rolesSolicitudes)) throw error('No tienes permiso para cambiar solicitudes.', 403);
    return usuario;
  }
  if (ruta.cargo && !esCargo(usuario)) throw error('No tienes permiso para esta operación.', 403);
  if (ruta.capacidad && !permiteEquipo(usuario, ruta.capacidad)) throw error('No tienes permiso para esta operación.', 403);
  if (ruta.area && !tieneRol(rolesArea[ruta.area])) throw error('No tienes permiso para esta operación.', 403);
  if (ruta.equipo && !tieneRol(rolesGestion) && !(esCargo(usuario) && (ruta.tablas || ruta.capacidad))) {
    throw error('Esta sección requiere permisos de gestión.', 403);
  }
  return usuario;
}
