import { transaccion } from '../../datos/postgres.js';
import { auditar } from '../auditoria_admin/modelo.js';
import { error } from '../validacion.js';

export async function revocarSesionAdmin(pool,id,usuario) {
  if(!usuario.roles.includes('ADMINISTRADOR'))throw error('Requiere administración.',403);
  if(!/^[1-9]\d{0,15}$/.test(String(id)))throw error('Sesión no válida.');
  return transaccion(pool, async db => {
    const { rows: [sesion] } = await db.query('SELECT familia FROM sesion_usuario WHERE id_sesion=$1 FOR UPDATE', [id]);
    if (!sesion) throw error('Sesión no encontrada.', 404);
    await db.query('UPDATE sesion_usuario SET revocada_en=NOW() WHERE (familia=$1 OR id_sesion=$2) AND revocada_en IS NULL', [sesion.familia,id]);
    await auditar(db, usuario, 'sesion_usuario', 'REVOCAR', { id_sesion: id });
    return { revocada: true };
  });
}
