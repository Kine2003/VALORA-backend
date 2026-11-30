export async function operacionPrevia(db, referencia, datos) {
  const { rows: [operacion] } = await db.query(
    'SELECT tipo,resultado,datos=$2::jsonb AS igual FROM operacion_cocina WHERE referencia=$1',
    [referencia, JSON.stringify(datos)]
  );
  return operacion;
}

export async function registrarOperacion(db, referencia, tipo, usuario, datos, resultado) {
  await db.query(
    'INSERT INTO operacion_cocina(referencia,tipo,id_usuario,datos,resultado) VALUES($1,$2,$3,$4,$5)',
    [referencia, tipo, usuario, JSON.stringify(datos), JSON.stringify(resultado)]
  );
}
