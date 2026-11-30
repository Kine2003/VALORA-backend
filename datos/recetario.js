import { readFile } from 'node:fs/promises';
import { transaccion } from './postgres.js';

// Solo las opciones originales, con su ID y nombre intactos, admiten una receta inicial.
export async function completarRecetario(db) {
  const leer = async archivo => JSON.parse(await readFile(new URL('../data/' + archivo, import.meta.url), 'utf8'));
  const [{ ingredientes, recetas }, catalogo] = await Promise.all([leer('recetas-referencia.json'), leer('productos.json')]);
  const opciones = catalogo.productos.flatMap(p => p.ofertas.flatMap(o => [...o.menus, ...o.extras]));
  return transaccion(db, async cliente => {
    await cliente.query('SELECT pg_advisory_xact_lock(7250419)');
    const { rows: pendientes } = await cliente.query(`SELECT x.id_opcion, x.nombre FROM opcion_paquete x
      WHERE x.receta_origen IS NULL AND x.activo=1 AND x.composicion_lista=0
        AND NOT EXISTS (SELECT 1 FROM composicion_opcion c WHERE c.id_opcion=x.id_opcion)
        AND NOT EXISTS (SELECT 1 FROM operacion_cocina a WHERE a.tipo='RECETA' AND a.datos->>'idOpcion'=x.id_opcion)`);
    const originales = new Map(opciones.map(o => [o.id, o.nombre]));
    const filas = pendientes.filter(x => originales.get(x.id_opcion) === x.nombre && recetas[x.nombre]);
    if (!filas.length) return;
    const claves = [...new Set(filas.flatMap(x => Object.keys(recetas[x.nombre])))];
    const insumos = claves.map(clave => ({ codigo: 'REF-' + clave, ...ingredientes[clave] }));
    await cliente.query(`INSERT INTO insumo(codigo,nombre,unidad_base,costo_unitario,stock_minimo)
      SELECT codigo,nombre,unidad,costo,0 FROM jsonb_to_recordset($1::jsonb) AS i(codigo text,nombre text,unidad text,costo numeric)
      ON CONFLICT(codigo) DO NOTHING`, [JSON.stringify(insumos)]);
    const componentes = filas.flatMap(x => Object.entries(recetas[x.nombre]).map(([clave, cantidad]) => ({
      opcion: x.id_opcion, codigo: 'REF-' + clave, cantidad,
    })));
    await cliente.query(`INSERT INTO composicion_opcion(id_opcion,id_insumo,cantidad_por_persona)
      SELECT c.opcion,i.id_insumo,c.cantidad FROM jsonb_to_recordset($1::jsonb) AS c(opcion text,codigo text,cantidad numeric)
      JOIN insumo i USING(codigo)`, [JSON.stringify(componentes)]);
    await cliente.query("UPDATE opcion_paquete SET receta_origen='REFERENCIA',composicion_lista=1,modo_precio='RECETA' WHERE id_opcion=ANY($1)", [filas.map(x => x.id_opcion)]);
  });
}
