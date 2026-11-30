import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { configuracionMigracion, configuracionPostgres } from "./datos/postgres.js";
import { baseline, verificarBaseHeredada } from "./prisma/verificar-base.mjs";
import { completarRecetario } from "./datos/recetario.js";

const cli = fileURLToPath(new URL("./build/index.js", import.meta.resolve("prisma/package.json")));
function prisma(...args) {
  const proceso = spawnSync(process.execPath, [cli, "migrate", ...args], { stdio: "inherit" });
  if (proceso.error) throw proceso.error;
  if (proceso.status !== 0) throw new Error("Prisma Migrate no completó " + args[0]);
}

const config = configuracionMigracion();
const pool = new pg.Pool(config);
const db = await pool.connect();
try {
  await db.query("SELECT pg_advisory_lock(8911023)");
  const { rows: [estado] } = await db.query(`
    SELECT to_regclass('public._prisma_migrations') IS NOT NULL AS historial,
           to_regclass('public.servicio') IS NOT NULL AS heredada
  `);
  if (!estado.historial && estado.heredada) {
    await verificarBaseHeredada(db);
    prisma("resolve", "--applied", baseline);
  }
  prisma("deploy");
  await completarRecetario(pool);

  // Algunos roles locales reciben privilegios DML por defecto sobre las tablas nuevas.
  if (config.user !== configuracionPostgres.user) {
    const rol = pg.escapeIdentifier(configuracionPostgres.user);
    await db.query("REVOKE ALL ON TABLE public._prisma_migrations FROM PUBLIC, " + rol);
    await db.query("GRANT SELECT, INSERT, UPDATE ON public.cambio_pedido TO " + rol);
    await db.query("GRANT SELECT, INSERT ON public.aviso_pedido TO " + rol);
    await db.query("GRANT SELECT, INSERT, UPDATE ON public.factura_pedido TO " + rol);
    await db.query("GRANT USAGE ON SEQUENCE public.factura_pedido_id_factura_seq TO " + rol);
    await db.query("GRANT SELECT, INSERT ON public.lectura_aviso TO " + rol);
    await db.query("GRANT USAGE ON SEQUENCE public.cambio_pedido_id_cambio_seq, public.aviso_pedido_id_aviso_seq TO " + rol);
  }
} finally {
  db.release(true);
  await pool.end();
}
