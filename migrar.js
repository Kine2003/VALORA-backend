import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { configuracionMigracion, configuracionPostgres } from "./datos/postgres.js";
import { baseline, verificarBaseHeredada } from "./prisma/verificar-base.mjs";

const cli = fileURLToPath(new URL("./build/index.js", import.meta.resolve("prisma/package.json")));
function prisma(...args) {
  const proceso = spawnSync(process.execPath, [cli, "migrate", ...args], { stdio: "inherit" });
  if (proceso.error) throw proceso.error;
  if (proceso.status !== 0) throw new Error("Prisma Migrate no completó " + args[0]);
}

const config = configuracionMigracion();
const db = new pg.Client(config);
await db.connect();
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

  // Algunos roles locales reciben privilegios DML por defecto sobre las tablas nuevas.
  if (config.user !== configuracionPostgres.user) {
    const rol = pg.escapeIdentifier(configuracionPostgres.user);
    await db.query("REVOKE ALL ON TABLE public._prisma_migrations FROM PUBLIC, " + rol);
  }
} finally {
  await db.end();
}
