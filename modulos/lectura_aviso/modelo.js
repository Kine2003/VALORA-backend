export function registrarLecturas(db, idUsuario, ids, consultaVisible) {
  // La consulta proviene del modelo de avisos y aplica los permisos del solicitante.
  return db.query(`INSERT INTO lectura_aviso(id_usuario,aviso)
    SELECT $1::bigint,visibles.id FROM (`+consultaVisible+`) visibles
    WHERE visibles.id=ANY($2::text[]) ON CONFLICT DO NOTHING`,[idUsuario,ids]);
}
