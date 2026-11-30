import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { productos } from "../modelos/catalogo.js";
import { calcularTotales, crearLinea } from "../lib/cart.js";
import { guardarPedido, cotizar } from "../servicios/solicitudes.js";
import { pagarOrdenCliente, solicitudesCuenta } from "../servicios/admin.js";

// Prueba con PostgreSQL real. La transacción exterior revierte todos los datos creados.
process.loadEnvFile(new URL("../.env", import.meta.url));
const pool = new pg.Pool({ host: "127.0.0.1", port: 5432, database: "valora_operacion_pruebas",
  user: process.env.DB_USER, password: process.env.DB_PASSWORD });
const db = await pool.connect();
let savepoint = 0;
const entorno = {
  async connect() {
    const nombre = "caso_" + ++savepoint;
    return {
      query(sql, params) {
        const instrucciones = { BEGIN: "SAVEPOINT " + nombre, COMMIT: "RELEASE SAVEPOINT " + nombre, ROLLBACK: "ROLLBACK TO SAVEPOINT " + nombre };
        return db.query(instrucciones[sql] ?? sql, params);
      },
      release() {}
    };
  }
};
try {
  assert.equal((await db.query("SELECT current_database() AS nombre")).rows[0].nombre, "valora_operacion_pruebas");
  await db.query("BEGIN");
  const contacto = { nombre: "Cliente Prueba", correo: randomUUID()+"@example.invalid", empresa:"Demo", telefono:"0000000000",
    fecha:"2031-05-12",hora:"12:00",entrega:"retiro",direccion:"",notas:"" };
  const { rows:[usuario] } = await db.query("INSERT INTO usuario(nombre,correo,password_hash,activo) VALUES($1,$2,'cuenta-sin-login',0) RETURNING id_usuario AS id", [contacto.nombre,contacto.correo]);
  const producto = (await productos(db)).productos[0];
  const oferta = producto.ofertas[0];
  const linea = crearLinea(producto, { tipoComida:oferta.tipoComida, menuId:oferta.menus[0].id, personas:oferta.minPersonas });
  const {id:cotizacion} = await cotizar(entorno,{...contacto,servicio:producto.servicioId,mensaje:"Solicitamos una cotización para este evento."},usuario.id);
  for (const metodo of ["EFECTIVO","TARJETA","TRANSFERENCIA"]) {
    const {id} = await guardarPedido(entorno, contacto, [linea], usuario.id);
    const antes = (await solicitudesCuenta(db,usuario)).solicitudes.find(s => s.id === String(id));
    assert.equal(antes.totalCentavos,calcularTotales([linea],[producto],"retiro").totalCentavos);
    await assert.rejects(pagarOrdenCliente(db,{id:"-1"},id,metodo));
    await db.query("UPDATE solicitud SET estado='EN_PROCESO' WHERE id_solicitud=$1",[id]);
    const pago = await pagarOrdenCliente(db,usuario,id,metodo);
    assert.equal(pago.simulado,true);
    assert.equal(pago.estado,"EN_PROCESO");
    assert.equal(pago.estadoPago,metodo === "EFECTIVO" ? "PENDIENTE_PAGO" : "SIMULADO");
    if (metodo !== "EFECTIVO") await assert.rejects(pagarOrdenCliente(db,usuario,id,metodo));
  }
  assert((await solicitudesCuenta(db,usuario)).solicitudes.some(s => s.id===String(cotizacion)));
  console.log("Cotización, tres pedidos, importes del catálogo, titularidad, tres métodos y repetición verificados en PostgreSQL.");
} finally {
  await db.query("ROLLBACK");
  db.release();
  await pool.end();
}
