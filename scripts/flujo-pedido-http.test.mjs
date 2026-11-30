import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID, randomBytes } from "node:crypto";
import pg from "pg";
import { crearServidor, serviciosDeAplicacion } from "../servidor.js";
import { crearLinea } from "../lib/cart.js";

process.loadEnvFile(new URL("../.env", import.meta.url));
process.env.JWT_SECRET = randomBytes(48).toString("base64url");
const db = new pg.Client({host:"127.0.0.1", port:5432, database:"valora_operacion_pruebas", user:process.env.DB_USER, password:process.env.DB_PASSWORD});
await db.connect();
await db.query("BEGIN");
let contador = 0;
const conexion = {
  query: db.query.bind(db),
  async connect() {
    const nombre = "operacion_" + ++contador;
    const instrucciones = {BEGIN:"SAVEPOINT " + nombre, COMMIT:"RELEASE SAVEPOINT " + nombre, ROLLBACK:"ROLLBACK TO SAVEPOINT " + nombre};
    return {query:(sql, args) => db.query(instrucciones[sql] ?? sql, args), release() {}};
  }
};
const server = crearServidor(serviciosDeAplicacion(conexion, {}));
try {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origen = "http://127.0.0.1:" + server.address().port;
  process.env.APP_ORIGIN = origen;
  async function api(ruta, cookie, metodo = "GET", datos) {
    const respuesta = await fetch(origen + "/api/v1/" + ruta, { method:metodo,
      headers:{ Origin:origen, "Content-Type":"application/json", ...(cookie && {Cookie:cookie}) },
      body:datos === undefined ? undefined : JSON.stringify(datos) });
    const cuerpo = await respuesta.json();
    assert(respuesta.ok, ruta + " (" + respuesta.status + ") " + (cuerpo.error || ""));
    return {cuerpo, cookie:respuesta.headers.getSetCookie().map(c => c.split(";")[0]).join("; ")};
  }
  async function cuenta() {
    const datos = {nombre:"Cuenta Prueba", correo:randomUUID()+"@example.invalid", telefono:"0999999999", password:randomBytes(24).toString("hex")};
    return api("auth/registro", "", "POST", datos);
  }
  const cliente = await cuenta();
  const admin = await cuenta();
  await db.query("INSERT INTO usuario_rol(id_usuario,id_rol) SELECT $1,id_rol FROM rol WHERE codigo='ADMINISTRADOR'",[admin.cuerpo.usuario.id]);
  const {productos} = (await api("productos")).cuerpo;
  const p = productos[0], o = p.ofertas[0];
  const contacto = {motivo:"Almuerzo de aniversario",nombre:"Cliente Prueba",correo:cliente.cuerpo.usuario.correo,telefono:"0999999999",fecha:"2032-11-30",hora:"12:00",entrega:"retiro",direccion:"",notas:""};
  const lineas = [crearLinea(p,{tipoComida:o.tipoComida,menuId:o.menus[0].id,personas:o.minPersonas})];
  for (const motivo of [undefined, "  ", "a".repeat(121)]) {
    await assert.rejects(api("pedidos",cliente.cookie,"POST",{contacto:{...contacto,motivo},lineas}),/\(400\).*nombre/);
  }
  const pedido = (await api("pedidos",cliente.cookie,"POST",{contacto,lineas})).cuerpo;
  const orden = "ordenes/" + pedido.id;
  const inicial = (await api("cuenta/avisos",cliente.cookie)).cuerpo;
  assert(inicial.noLeidos >= 1);
  const recibido = inicial.avisos.find(a => String(a.pedidoId) === String(pedido.id));
  assert.equal(recibido.motivo, contacto.motivo);
  await assert.rejects(api("admin/avisos/leidos",cliente.cookie,"POST",{ids:[recibido.id]}),/\(403\)/);
  await assert.rejects(api("cuenta/avisos/leidos","","POST",{ids:[recibido.id]}),/\(401\)/);
  await api("cuenta/avisos/leidos",cliente.cookie,"POST",{ids:[recibido.id]});
  assert((await api("cuenta/avisos",cliente.cookie)).cuerpo.avisos.find(a=>a.id===recibido.id).leido);
  await api("cuenta/"+orden+"/cambios",cliente.cookie,"POST",{contacto:{...contacto,hora:"13:00"},lineas});
  const cambio = (await db.query("SELECT id_cambio FROM cambio_pedido WHERE id_solicitud=$1 AND estado='PENDIENTE'",[pedido.id])).rows[0];
  const horaPedido = async () => String((await db.query("SELECT hora_evento FROM solicitud WHERE id_solicitud=$1",[pedido.id])).rows[0].hora_evento).slice(0,5);
  assert.equal(await horaPedido(),"12:00");
  await api("admin/"+orden+"/cambios/"+cambio.id_cambio+"/aprobar",admin.cookie,"POST",{});
  assert.equal(await horaPedido(),"13:00");
  await api("cuenta/"+orden+"/pago",cliente.cookie,"POST",{metodo:"TRANSFERENCIA"});
  const {facturas} = (await api("cuenta/"+orden+"/facturas",cliente.cookie)).cuerpo;
  assert.equal(facturas.length,1);
  assert(Number(facturas[0].totalCentavos)>0);
  await api("admin/facturas-pedido/"+facturas[0].id,admin.cookie,"PATCH",{cliente:"Cliente Corregido",motivo:"Corrección de nombre solicitada por el cliente"});
  assert.equal((await api("cuenta/"+orden+"/facturas",cliente.cookie)).cuerpo.facturas[0].cliente,"Cliente Corregido");
  const {avisos} = (await api("cuenta/avisos",cliente.cookie)).cuerpo;
  assert(avisos.some(a => /pago simulado/i.test(a.mensaje)));
  assert((await api("admin/avisos",admin.cookie)).cuerpo.avisos.length);
  const otro = (await api("pedidos",cliente.cookie,"POST",{contacto,lineas})).cuerpo;
  await db.query("UPDATE solicitud SET limite_pago=now()-interval '1 minute' WHERE id_solicitud=ANY($1)",[[pedido.id,otro.id]]);
  await api("salud");
  const historial = (await api("cuenta/solicitudes",cliente.cookie)).cuerpo.solicitudes;
  assert.equal(historial.find(s => s.id === String(otro.id)).estado, "CANCELADA");
  assert.notEqual(historial.find(s => s.id === String(pedido.id)).estado, "CANCELADA");
  await api("salud");
  const repetidos = await db.query("SELECT COUNT(*)::int AS n FROM aviso_pedido WHERE id_solicitud=$1 AND mensaje ILIKE '%plazo%'", [otro.id]);
  assert.equal(repetidos.rows[0].n, 1);
  console.log("HTTP y PostgreSQL: registro, pedido, aprobación, pago, cancelación del impago y avisos comprobados.");
} finally {
  if (server.listening) await new Promise(resolve => server.close(resolve));
  await db.query("ROLLBACK");
  await db.end();
}
