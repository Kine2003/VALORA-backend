import { readFile } from "node:fs/promises";
import pg from "pg";
import { configuracionMigracion } from "./datos/postgres.js";
import { crearPrisma } from "./datos/prisma.js";
import { completarRecetario } from "./datos/recetario.js";
import { TIPOS_COMIDA, validarProductos } from "./lib/cart.js";
import { hashearClave } from "./lib/passwords.js";
import { validarCatalogo } from "./lib/validar-catalogo.js";

async function leerCatalogo(archivo) {
  return JSON.parse(await readFile(new URL("./data/" + archivo, import.meta.url), "utf8"));
}

async function sembrarAdministrador(db, correo, hash) {
  const rol = await db.rol.findUniqueOrThrow({ where: { codigo: "ADMINISTRADOR" } });
  const alta = await db.usuario.createMany({
    data: [{ nombre: "Administrador Válora", correo, password_hash: hash, correo_verificado: 1 }],
    skipDuplicates: true,
  });
  const usuario = await db.usuario.findUniqueOrThrow({ where: { correo }, select: { id_usuario: true } });
  const asignacion = { id_usuario: usuario.id_usuario, id_rol: rol.id_rol };
  if (alta.count) {
    await db.usuario_rol.create({ data: asignacion });
  } else if (!await db.usuario_rol.findUnique({ where: { id_usuario_id_rol: asignacion } })) {
    throw new Error("ADMIN_CORREO pertenece a una cuenta existente sin el rol de administrador.");
  }
}

const correo = (process.env.ADMIN_CORREO || "").trim().toLowerCase();
const clave = process.env.ADMIN_PASSWORD || "";
if (correo || clave) {
  if (correo.length > 254 || !/^(?:[a-z0-9][a-z0-9._-]*|[^\s@]+@[^\s@]+\.[^\s@]+)$/iu.test(correo) || clave.length < 8 || clave.length > 128) {
    throw new Error("Configura ADMIN_CORREO y ADMIN_PASSWORD (entre 8 y 128 caracteres) para crear el administrador.");
  }
}
const servicios = validarCatalogo(await leerCatalogo("servicios.json"));
const paquetes = validarProductos(await leerCatalogo("productos.json"));
const hash = clave ? await hashearClave(clave) : null;
const pool = new pg.Pool(configuracionMigracion());
const prisma = crearPrisma(pool);
try {
  await prisma.$transaction(async db => {
    await db.tipo_comida.createMany({
      data: Object.entries(TIPOS_COMIDA).map(([codigo, nombre]) => ({ codigo, nombre })),
      skipDuplicates: true,
    });
    await db.rol.createMany({
      data: [{ codigo: "ADMINISTRADOR", nombre: "Administrador" }, { codigo: "CLIENTE", nombre: "Cliente" }],
      skipDuplicates: true,
    });
    if (hash) await sembrarAdministrador(db, correo, hash);
    const comidas = await db.tipo_comida.findMany({ select: { codigo: true, id_tipo_comida: true } });
    const idComida = new Map(comidas.map(fila => [fila.codigo, fila.id_tipo_comida]));
    const incluidosServicio = [];
    const filasServicios = Object.entries(servicios).map(([id_servicio, { incluye, ...servicio }]) => {
      incluye.forEach((descripcion, i) => incluidosServicio.push({ id_servicio, orden: i + 1, descripcion }));
      return { id_servicio, ...servicio };
    });
    await db.servicio.createMany({ data: filasServicios, skipDuplicates: true });
    await db.servicio_incluye.createMany({ data: incluidosServicio, skipDuplicates: true });

    const incluidosPaquete = [], ofertas = [], opciones = [];
    const filasPaquetes = paquetes.map(paquete => {
      const id_paquete = paquete.id;
      paquete.incluye.forEach((descripcion, i) => incluidosPaquete.push({ id_paquete, orden: i + 1, descripcion }));
      for (const oferta of paquete.ofertas) {
        const id_tipo_comida = idComida.get(oferta.tipoComida);
        ofertas.push({
          id_paquete, id_tipo_comida, precio_base_centavos: oferta.precioCentavos,
          min_personas: oferta.minPersonas, max_personas: oferta.maxPersonas, vigente_desde: new Date("2000-01-01T00:00:00Z"),
        });
        for (const [tipo, lista] of [["MENU", oferta.menus], ["EXTRA", oferta.extras]]) {
          for (const opcion of lista) opciones.push({
            id_opcion: opcion.id, id_paquete, id_tipo_comida, codigo: opcion.codigo, tipo, nombre: opcion.nombre,
            precio_adicional_centavos: opcion.extraCentavos ?? opcion.precioCentavos,
          });
        }
      }
      return { id_paquete, id_servicio: paquete.servicioId, nombre: paquete.nombre, descripcion: paquete.descripcion,
        imagen: paquete.imagen, imagen_alt: paquete.imagenAlt, etiqueta: paquete.etiqueta };
    });
    await db.paquete.createMany({ data: filasPaquetes, skipDuplicates: true });
    await db.paquete_incluye.createMany({ data: incluidosPaquete, skipDuplicates: true });
    await db.paquete_tipo_comida.createMany({ data: ofertas, skipDuplicates: true });
    await db.opcion_paquete.createMany({ data: opciones, skipDuplicates: true });
  }, { timeout: 60_000 });
  await completarRecetario(pool);
  console.log("Catálogo de Válora cargado en PostgreSQL.");
} finally {
  await prisma.$disconnect();
  await pool.end();
}
