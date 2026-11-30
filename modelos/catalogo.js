import { consultarServicios, consultarProductos, listarCatalogoAdmin } from "../repositorios/catalogo.js";
import { desglosarReceta } from "../lib/precio-receta.js";

export function opcionesConPrecios(oferta, opciones) {
  const precioBase = Number(oferta.precio_base_centavos);
  const menus = [], extras = [];
  for (const opcion of opciones) {
    const receta = desglosarReceta(opcion, opcion.ingredientes);
    const esMenu = opcion.tipo === 'MENU';
    let precio = opcion.precio_manual_centavos ?? (Number(opcion.precio_adicional_centavos) + (esMenu ? precioBase : 0));
    if (opcion.modo_precio === 'RECETA') {
      if (receta.importePorPorcion === null) continue;
      precio = Number(receta.importePorPorcion.replace('.', ''));
    }
    const { id, codigo, nombre } = opcion;
    (esMenu ? menus : extras).push({ id, codigo, nombre, receta, precioCentavos: precio });
  }
  const base = menus.length ? Math.min(...menus.map(m => m.precioCentavos)) : precioBase;
  return { precioCentavos: base, menus: menus.map(({ precioCentavos, ...m }) => ({ ...m, extraCentavos: precioCentavos - base })), extras };
}

export async function servicios(prisma) {
  const filas = await consultarServicios(prisma);
  return {
    version: 3,
    servicios: Object.fromEntries(filas.map(({ id_servicio, servicio_incluye, ...servicio }) => [
      id_servicio, { ...servicio, incluye: servicio_incluye.map(item => item.descripcion) },
    ])),
  };
}

export async function productos(db) {
  const { paquetes, incluidos, ofertas, opciones } = await consultarProductos(db);
  return {
    version: 2,
    moneda: "USD",
    demostracion: true,
    productos: paquetes.map(paquete => ({
      ...paquete,
      incluye: incluidos.filter(item => item.id === paquete.id).map(item => item.descripcion),
      ofertas: ofertas.filter(oferta => oferta.id_paquete === paquete.id).map(oferta => {
        const seleccion = opciones.filter(opcion => opcion.id_paquete === paquete.id && opcion.tipoComida === oferta.tipoComida);
        return {
          tipoComida: oferta.tipoComida,
          ...opcionesConPrecios(oferta, seleccion),
          minPersonas: Number(oferta.min_personas),
          maxPersonas: Number(oferta.max_personas),
        };
      }).filter(oferta => oferta.menus.length > 0),
    })).filter(paquete => paquete.ofertas.length > 0),
  };
}

export async function catalogoAdmin(db) {
  const { paquetes, ofertas } = await listarCatalogoAdmin(db);
  return {
    productos: paquetes.map(paquete => ({
      id: paquete.id,
      servicioId: paquete.servicioId,
      nombre: paquete.nombre,
      descripcion: paquete.descripcion,
      imagen: paquete.imagen,
      imagenAlt: paquete.imagenAlt,
      etiqueta: paquete.etiqueta,
      activo: Boolean(paquete.activo),
      mostrarInicio: Boolean(paquete.mostrarInicio),
      ordenInicio: Number(paquete.ordenInicio),
      ofertas: ofertas
        .filter(oferta => oferta.id_paquete === paquete.id)
        .map(oferta => ({
          tipoComida: oferta.tipoComida,
          precioCentavos: Number(oferta.precio_base_centavos),
          minPersonas: Number(oferta.min_personas),
          maxPersonas: Number(oferta.max_personas),
        })),
    })),
  };
}
