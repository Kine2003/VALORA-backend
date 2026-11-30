import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "prisma/config";

if (existsSync(".env")) process.loadEnvFile(".env");
const { configuracionMigracion } = await import("./datos/postgres.js");
const config = configuracionMigracion();
const url = new URL("postgresql://localhost/");
url.hostname = config.host.includes(":") ? "[" + config.host + "]" : config.host;
url.port = String(config.port);
url.pathname = "/" + encodeURIComponent(config.database);
url.username = encodeURIComponent(config.user);
url.password = encodeURIComponent(config.password ?? "");
url.searchParams.set("schema", "public");
if (config.ssl) {
  url.searchParams.set("sslmode", "require");
  url.searchParams.set("sslaccept", "strict");
  if (config.ssl.ca) {
    const directorio = mkdtempSync(join(tmpdir(), "valora-prisma-ca-"));
    const certificado = join(directorio, "ca.pem");
    writeFileSync(certificado, config.ssl.ca, { mode: 0o600 });
    url.searchParams.set("sslcert", certificado);
    process.on("exit", () => rmSync(directorio, { recursive: true, force: true }));
  }
} else {
  url.searchParams.set("sslmode", "disable");
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations", seed: "node --env-file-if-exists=.env sembrar.js" },
  datasource: { url: url.toString() },
});
