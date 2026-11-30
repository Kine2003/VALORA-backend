import { readFile } from "node:fs/promises";

export const baseline = "20261129000000_valora";

// pg_dump puede expresar la conversión varchar[] → text[] en cada literal de la lista.
function normalizarConversiones(sql) {
  return sql.replace(/\(ARRAY\[((?:'[A-Z_]+'::character varying(?:, )?)+)\]\)::text\[\]/gu,
    (_, valores) => "ARRAY[" + valores.split(", ").map(valor => "(" + valor + ")::text").join(", ") + "]");
}

// Cada consulta se ejecuta con la misma ruta de búsqueda que la definición que inspecciona.
async function objetos(db, esquema) {
  const temporal = esquema === "pg_temp";
  await db.query(temporal ? "SET LOCAL search_path TO pg_catalog, pg_temp" : "SET LOCAL search_path TO pg_catalog, public, pg_temp");
  const { rows } = await db.query(`
    WITH objetos AS (
      SELECT oid, relname, relkind FROM pg_class
      WHERE relnamespace = CASE WHEN $1::boolean THEN pg_my_temp_schema() ELSE 'public'::regnamespace::oid END
    )
    SELECT 'columna ' || c.relname || '.' || a.attname AS nombre,
           concat_ws('|',format_type(a.atttypid,a.atttypmod),a.attnotnull,a.attidentity,a.attgenerated,
                     pg_get_expr(d.adbin,d.adrelid)) AS definicion
    FROM objetos c JOIN pg_attribute a ON a.attrelid=c.oid
    LEFT JOIN pg_attrdef d ON d.adrelid=c.oid AND d.adnum=a.attnum
    WHERE c.relkind='r' AND a.attnum>0 AND NOT a.attisdropped
    UNION ALL
    SELECT 'restricción ' || c.relname || '.' || k.conname, pg_get_constraintdef(k.oid) || '|' || k.convalidated
    FROM objetos c JOIN pg_constraint k ON k.conrelid=c.oid WHERE k.contype IN ('p','u','c','f')
    UNION ALL
    SELECT 'índice ' || c.relname, pg_get_indexdef(c.oid) || '|' || i.indisvalid
    FROM objetos c JOIN pg_index i ON i.indexrelid=c.oid
    UNION ALL
    SELECT 'vista ' || relname, pg_get_viewdef(oid) FROM objetos WHERE relkind='v'
  `, [temporal]);
  const referencias = temporal ? /\bpg_temp(?:_\d+)?\./gu : /\bpublic\./gu;
  return new Map(rows.map(row => [row.nombre, normalizarConversiones(row.definicion.replace(referencias, ""))]));
}

export async function verificarBaseHeredada(db) {
  const sql = await readFile(new URL(`./migrations/${baseline}/migration.sql`, import.meta.url), "utf8");
  await db.query("BEGIN");
  try {
    // pg_temp permite reconstruir la referencia con permisos TEMP sin leer ni copiar datos de clientes.
    await db.query("CREATE TEMP TABLE valora_referencia_temporal (id integer); SET LOCAL search_path TO pg_temp");
    await db.query(sql.replace(/^BEGIN;\s*/u, "").replace(/COMMIT;\s*$/u, ""));
    // Materializa pg_temp y elimina la tabla auxiliar antes de comparar.
    await db.query("DROP TABLE pg_temp.valora_referencia_temporal");
    const referencia = await objetos(db, "pg_temp");
    const actual = await objetos(db, "public");
    const diferencias = [];
    for (const [nombre, esperado] of referencia) {
      if (actual.get(nombre) !== esperado) diferencias.push(nombre);
    }
    if (diferencias.length) {
      throw new Error("La base existente difiere de la migración inicial. Revisa " + diferencias.join(", "));
    }
  } finally {
    await db.query("ROLLBACK");
  }
}
