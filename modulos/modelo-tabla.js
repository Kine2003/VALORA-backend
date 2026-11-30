const citar = nombre => '"' + nombre + '"';
const lista = campos => campos.map(citar).join(', ');

// Los nombres de tablas y columnas proceden de los modelos registrados al iniciar la API.
export function definirTabla(definicion) {
  const { nombre, claves } = definicion;
  const tabla = citar(nombre);
  const condicion = claves.map((campo, i) => citar(campo) + '=$' + (i + 1)).join(' AND ');
  return {
    ...definicion,
    async listar(db, columnas, pagina, buscar) {
      const patron = buscar.replace(/[\\%_]/g, caracter => '\\' + caracter);
      const valores = buscar ? ['%' + patron + '%'] : [];
      const filtro = buscar ? ' WHERE (' + columnas.map(c => citar(c) + '::text ILIKE $1').join(' OR ') + ')' : '';
      const { rows: [conteo] } = await db.query('SELECT COUNT(*)::int AS total FROM ' + tabla + filtro, valores);
      const { rows } = await db.query(
        'SELECT ' + lista(columnas) + ' FROM ' + tabla + filtro + ' ORDER BY ' + lista(claves) +
        ' LIMIT 25 OFFSET $' + (valores.length + 1), [...valores, (pagina - 1) * 25]
      );
      return { filas: rows, total: conteo.total, pagina, tamano: 25 };
    },
    async obtener(db, identificador, columnas) {
      const { rows } = await db.query('SELECT ' + lista(columnas) + ' FROM ' + tabla + ' WHERE ' + condicion, identificador);
      return rows[0];
    },
    async bloquear(db, identificador) {
      return (await db.query('SELECT ' + lista(definicion.visibles) + ' FROM ' + tabla +
        ' WHERE ' + condicion + ' FOR UPDATE', identificador)).rows[0];
    },
    async crear(db, valores, retorno) {
      const columnas = Object.keys(valores);
      const parametros = columnas.map((_, i) => '$' + (i + 1)).join(', ');
      return (await db.query('INSERT INTO ' + tabla + ' (' + lista(columnas) + ') VALUES (' +
        parametros + ') RETURNING ' + lista(retorno), Object.values(valores))).rows[0];
    },
    async actualizar(db, identificador, valores, retorno) {
      const asignaciones = Object.keys(valores).map((nombre, i) => citar(nombre) + '=$' + (claves.length + i + 1));
      return (await db.query('UPDATE ' + tabla + ' SET ' + asignaciones.join(', ') + ' WHERE ' +
        condicion + ' RETURNING ' + lista(retorno), [...identificador, ...Object.values(valores)])).rows[0];
    },
    async eliminar(db, identificador, retorno) {
      if (definicion.baja === 'cancelar') return this.actualizar(db, identificador, { estado: 'CANCELADO' }, retorno);
      if (definicion.baja === 'anular') return this.actualizar(db, identificador, { estado: 'ANULADA' }, retorno);
      if (definicion.baja === 'bloquear') return this.actualizar(db, identificador, { bloqueado: 1 }, retorno);
      if (definicion.baja === 'desactivar') return this.actualizar(db, identificador, { activo: 0 }, retorno);
      return (await db.query('DELETE FROM ' + tabla + ' WHERE ' + condicion +
        ' RETURNING ' + lista(retorno), identificador)).rows[0];
    },
  };
}
