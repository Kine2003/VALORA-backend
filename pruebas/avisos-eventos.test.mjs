import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import test from "node:test";
import { crearServidor } from "../servidor.js";
import { crearEmisorAvisos } from "../modulos/aviso_pedido/eventos.js";

class ClientePostgresFalso extends EventEmitter {
  instrucciones = [];
  liberado = false;

  async query(sql) {
    this.instrucciones.push(sql);
  }

  release(destruir = false) {
    this.liberado = destruir;
  }
}

class RespuestaSseFalsa extends EventEmitter {
  chunks = [];
  headers = {};
  destroyed = false;
  writableEnded = false;

  writeHead(status, headers) {
    this.status = status;
    this.headers = headers;
  }

  flushHeaders() {}

  write(chunk) {
    this.chunks.push(chunk);
    return true;
  }

  end() {
    this.writableEnded = true;
    this.emit("close");
  }
}

test("el canal comparte LISTEN, entrega avisos y libera las conexiones", async () => {
  const clientes = [];
  const emisor = crearEmisorAvisos({
    async connect() {
      const cliente = new ClientePostgresFalso();
      clientes.push(cliente);
      return cliente;
    },
  });
  const primera = new RespuestaSseFalsa();
  const segunda = new RespuestaSseFalsa();

  await Promise.all([emisor.suscribir(primera), emisor.suscribir(segunda)]);

  assert.equal(clientes.length, 1);
  assert.deepEqual(clientes[0].instrucciones, ["LISTEN valora_avisos"]);
  assert.equal(primera.status, 200);
  assert.equal(primera.headers["Content-Type"], "text/event-stream; charset=utf-8");

  clientes[0].emit("notification", { channel: "otro_canal", payload: "ignorar" });
  assert.equal(primera.chunks.filter((chunk) => chunk.includes("event: aviso")).length, 0);

  clientes[0].emit("notification", { channel: "valora_avisos", payload: "nuevo" });
  assert.equal(primera.chunks.filter((chunk) => chunk.includes("event: aviso")).length, 1);
  assert.equal(segunda.chunks.filter((chunk) => chunk.includes("event: aviso")).length, 1);

  primera.emit("close");
  const chunksTrasCerrar = primera.chunks.length;
  clientes[0].emit("notification", { channel: "valora_avisos", payload: "nuevo" });
  assert.equal(primera.chunks.length, chunksTrasCerrar);
  assert.equal(segunda.chunks.filter((chunk) => chunk.includes("event: aviso")).length, 2);

  segunda.emit("close");
  emisor.cerrar();
  assert.equal(clientes[0].liberado, true);
});

test("el endpoint SSE exige administrador y mantiene abierta la respuesta", async (t) => {
  const originAnterior = process.env.APP_ORIGIN;
  let suscripciones = 0;
  const server = crearServidor({
    async obtenerSesion(token) {
      if (token === "admin") return { id: "1", roles: ["ADMINISTRADOR"] };
      if (token === "equipo") return { id: "2", roles: ["OPERACIONES"] };
      return null;
    },
    async suscribirAvisos(response) {
      suscripciones += 1;
      response.writeHead(200, {
        "Content-Type": "text/event-stream; charset=utf-8",
      });
      response.write("retry: 3000\n: conectado\n\n");
    },
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  process.env.APP_ORIGIN = origin;
  t.after(async () => {
    if (originAnterior === undefined) delete process.env.APP_ORIGIN;
    else process.env.APP_ORIGIN = originAnterior;
    await new Promise((resolve) => server.close(resolve));
  });

  const endpoint = origin + "/api/v1/admin/avisos/eventos";
  const headers = { Origin: origin };
  const noAutenticado = await fetch(endpoint, { headers });
  assert.equal(noAutenticado.status, 401);
  const equipo = await fetch(endpoint, {
    headers: { ...headers, Cookie: "valora_access=equipo" },
  });
  assert.equal(equipo.status, 403);
  assert.equal(suscripciones, 0);

  const controller = new AbortController();
  const admin = await fetch(endpoint, {
    headers: { ...headers, Cookie: "valora_access=admin" },
    signal: controller.signal,
  });
  assert.equal(admin.status, 200);
  assert.equal(admin.headers.get("content-type"), "text/event-stream; charset=utf-8");
  const reader = admin.body.getReader();
  const { value } = await reader.read();
  assert.match(new TextDecoder().decode(value), /: conectado/u);
  assert.equal(suscripciones, 1);
  await reader.cancel();
  controller.abort();
});
