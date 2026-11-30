export async function consumirLimite(db, clave, maximo = 10) {
  await db.query(
    "DELETE FROM limite_autenticacion WHERE clave IN (SELECT clave FROM limite_autenticacion WHERE ventana<NOW()-INTERVAL '1 day' LIMIT 100)",
  );
  const { rows } = await db.query(
    `INSERT INTO limite_autenticacion(clave) VALUES($1) ON CONFLICT(clave) DO UPDATE SET intentos=CASE WHEN limite_autenticacion.ventana<NOW()-INTERVAL '10 minutes' THEN 1 ELSE limite_autenticacion.intentos+1 END, ventana=CASE WHEN limite_autenticacion.ventana<NOW()-INTERVAL '10 minutes' THEN NOW() ELSE limite_autenticacion.ventana END RETURNING intentos`,
    [clave],
  );
  return rows[0].intentos <= maximo;
}
