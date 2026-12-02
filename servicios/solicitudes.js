import { limiteDePago } from '../lib/plazo-pedido.js';
import { calcularLinea, calcularTotales, crearResumenPedido } from "../lib/cart.js";
import { transaccion } from "../datos/postgres.js";
import { productos } from "../modelos/catalogo.js";
import { SolicitudInvalida } from "../modelos/solicitud-invalida.js";
import { existeServicio, buscarTipoComida, crearCliente, insertarCotizacion, insertarPedido } from "../repositorios/solicitudes.js";

export function cotizar(pool, datos, usuarioId = null) {
  return transaccion(pool, async db => {
    if (!await existeServicio(db, datos.servicio)) {
      throw new SolicitudInvalida("El servicio seleccionado ya no está disponible.");
    }
    const idComida = datos.tipoComida ? await buscarTipoComida(db, datos.tipoComida) : null;
    if (datos.tipoComida && idComida === null) {
      throw new SolicitudInvalida("El tipo de comida ya no está disponible.");
    }
    const cliente = await crearCliente(db, datos, usuarioId);
    const id = await insertarCotizacion(db, cliente, idComida, datos);
    await db.query('SELECT registrar_alta_solicitud($1)', [id]);
    return { id };
  });
}

export async function calcularPedido(db, contacto, lineas, exigirPlazo = true) {
  const limitePago = limiteDePago(contacto.fecha, new Date(), exigirPlazo);
  const catalogo = (await productos(db)).productos;
  try {
    const totales = calcularTotales(lineas, catalogo, contacto.entrega);
    const detalles = lineas.map(linea => calcularLinea(linea, catalogo));
    return { totales, detalles, limitePago, resumen: crearResumenPedido(lineas, catalogo, contacto) };
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    throw new SolicitudInvalida("Revisa los paquetes, menús y cantidades del pedido. El catálogo pudo cambiar.");
  }
}

export function guardarPedido(pool, contacto, lineas, usuarioId = null, totalEsperado) {
  return transaccion(pool, async db => {
    const { totales, detalles, resumen, limitePago } = await calcularPedido(db, contacto, lineas);

    if (totalEsperado !== undefined && totalEsperado !== totales.totalCentavos) {
      throw Object.assign(new SolicitudInvalida("Cambió el precio del carrito. Revisa el nuevo total antes de confirmar."), {estado:409});
    }
    const cliente = await crearCliente(db, contacto, usuarioId);
    const id = await insertarPedido(db, cliente, contacto, totales.entregaCentavos, detalles, lineas, limitePago);
    await db.query('SELECT registrar_alta_solicitud($1)', [id]);
    return { id, totalCentavos: totales.totalCentavos, motivo: contacto.motivo ?? null, resumen };
  });
}
