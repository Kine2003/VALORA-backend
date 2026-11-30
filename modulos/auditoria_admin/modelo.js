export async function auditar(db,usuario,tabla,accion,clave) {
  await db.query('INSERT INTO auditoria_admin(id_usuario,recurso,accion,clave) VALUES($1,$2,$3,$4)',[usuario.id,tabla,accion,JSON.stringify(clave)]);
}
