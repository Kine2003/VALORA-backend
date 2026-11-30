import { ROLES_EQUIPO } from '../../lib/equipo.js';
import { hashearClave } from '../../lib/passwords.js';
import { transaccion } from '../../datos/postgres.js';
import { auditar } from '../auditoria_admin/modelo.js';
import { error, objeto, validarValor } from '../validacion.js';

export async function crearCuentaAdmin(pool,datos,usuario) {
  if(!usuario.roles.includes('ADMINISTRADOR'))throw error('Requiere administración.',403);
  if(!objeto(datos)||typeof datos.password!=='string'||datos.password.length<15||datos.password.length>128)throw error('La contraseña debe tener entre 15 y 128 caracteres.');
  const nombre=validarValor({nombre:'nombre',tipo:'text',longitud:120,requerido:true},datos.nombre);
  const correo=validarValor({nombre:'correo',tipo:'text',longitud:254,requerido:true,login:true},datos.correo);
  const roles=datos.roles;
  if(!Array.isArray(roles)||!roles.length||roles.length>5||roles.some(r=>!['USUARIO','ADMINISTRADOR','CATALOGO','OPERACIONES','FINANZAS',...ROLES_EQUIPO.map(x=>x.codigo)].includes(r)))throw error('Selecciona roles válidos.');
  const hash=await hashearClave(datos.password);
  return transaccion(pool,async db=>{
    const {rows:[fila]}=await db.query('INSERT INTO usuario(nombre,correo,password_hash) VALUES($1,$2,$3) RETURNING id_usuario,nombre,correo',[nombre,correo,hash]);
    for (const rol of new Set(roles)) {
      const asignacion = await db.query('INSERT INTO usuario_rol(id_usuario,id_rol) SELECT $1,id_rol FROM rol WHERE codigo=$2 AND activo=1', [fila.id_usuario, rol]);
      if (!asignacion.rowCount) throw error('Uno de los roles seleccionados está inactivo.', 409);
    }
    await auditar(db,usuario,'usuario','CREAR_CUENTA',{id_usuario:fila.id_usuario});return {usuario:fila};
  });
}
