import assert from "node:assert/strict";
import pg from "pg";

process.loadEnvFile(new URL("../.env", import.meta.url));
const configuracion = {
  host: "127.0.0.1",
  port: 5432,
  database: "valora_operacion_pruebas",
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
};
const escucha = new pg.Client(configuracion);
const escritura = new pg.Client(configuracion);
const propietario = new pg.Client({
  ...configuracion,
  user: process.env.MIGRATION_DB_USER || process.env.DB_USER,
  password: process.env.MIGRATION_DB_PASSWORD || process.env.DB_PASSWORD,
});
let idAviso;
let idAuditoria;
let verificado = false;

function esperarNotificacion(cliente) {
  let timer;
  let recibir;
  const resultado = new Promise((resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error("PostgreSQL no emitió el aviso esperado."));
    }, 5000);
    recibir = resolve;
    cliente.once("notification", recibir);
  }).then(
    (notificacion) => ({ notificacion }),
    (error) => ({ error }),
  );
  return {
    resultado,
    cancelar() {
      clearTimeout(timer);
      cliente.removeListener("notification", recibir);
    },
  };
}

await Promise.all([escucha.connect(), escritura.connect(), propietario.connect()]);
try {
  await escucha.query("LISTEN valora_avisos");
  const { rows: [solicitud] } = await escritura.query(
    "SELECT id_solicitud FROM solicitud ORDER BY id_solicitud LIMIT 1",
  );
  assert(solicitud, "El test de base de datos necesita una solicitud existente.");

  let espera = esperarNotificacion(escucha);
  try {
    const aviso = await escritura.query(
      "INSERT INTO aviso_pedido(id_solicitud,mensaje) VALUES($1,$2) RETURNING id_aviso",
      [solicitud.id_solicitud, "Prueba de notificación en tiempo real."],
    );
    idAviso = aviso.rows[0].id_aviso;
    const resultado = await espera.resultado;
    if (resultado.error) throw resultado.error;
    assert.equal(resultado.notificacion.channel, "valora_avisos");
  } finally {
    espera.cancelar();
  }

  espera = esperarNotificacion(escucha);
  try {
    const auditoria = await escritura.query(
      `INSERT INTO auditoria_admin(id_usuario,recurso,accion)
       SELECT id_usuario,'insumo','PRUEBA_SSE'
       FROM usuario ORDER BY id_usuario LIMIT 1 RETURNING id_auditoria`,
    );
    assert(auditoria.rows[0], "El test de base de datos necesita una cuenta existente.");
    idAuditoria = auditoria.rows[0].id_auditoria;
    const resultado = await espera.resultado;
    if (resultado.error) throw resultado.error;
    assert.equal(resultado.notificacion.channel, "valora_avisos");
  } finally {
    espera.cancelar();
  }

  verificado = true;
} finally {
  try {
    if (idAviso) await escritura.query("DELETE FROM aviso_pedido WHERE id_aviso=$1", [idAviso]);
    if (idAuditoria)
      await propietario.query("DELETE FROM auditoria_admin WHERE id_auditoria=$1", [idAuditoria]);
  } finally {
    await escucha.end();
    await escritura.end();
    await propietario.end();
  }
}

if (verificado) {
  console.log("PostgreSQL emite avisos al registrar pedidos y movimientos de inventario.");
}
