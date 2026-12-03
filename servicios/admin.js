import { avisar } from '../modulos/aviso_pedido/modelo.js';
import { cancelarVencidos } from './cambios-pedido.js';
import { ESTADOS, cambiarEstadoSolicitud, listarClientes, listarSolicitudes, resumenSolicitudes, solicitudesDeCliente } from "../repositorios/admin.js";
import { pagarSolicitudCliente } from "../repositorios/admin.js";
import { SolicitudInvalida } from "../modelos/solicitud-invalida.js";
import { actualizarPaquete, borrarPaquete, crearPaquete } from "../repositorios/catalogo.js";
import { catalogoAdmin } from "../modelos/catalogo.js";
import { transaccion } from '../datos/postgres.js';
import { validarValor,auditar } from './gestion.js';
import { decimal, formato } from '../lib/cocina.js';

export async function resumenAdmin(pool) {
  await cancelarVencidos(pool);
  const [resumen, recientes] = await Promise.all([
    resumenSolicitudes(pool),
    listarSolicitudes(pool, 5),
  ]);
  return { ...resumen, recientes };
}

export async function solicitudesAdmin(pool, id = null) {
  await cancelarVencidos(pool);
  if (id !== null) {
    const [solicitud] = await listarSolicitudes(pool, 1, id);
    if (!solicitud) throw Object.assign(new SolicitudInvalida("Solicitud no encontrada."), {estado:404});
    return {solicitud};
  }
  return { solicitudes: await listarSolicitudes(pool) };
}

export async function clientesAdmin(pool) {
  return { clientes: await listarClientes(pool) };
}

export async function solicitudesCuenta(pool, usuario) {
  await cancelarVencidos(pool);
  return {
    solicitudes: await solicitudesDeCliente(pool, {
      idUsuario: usuario.id,
      correo: usuario.correo,
    }),
  };
}

export async function actualizarEstado(pool, id, estado, usuario) {
  await cancelarVencidos(pool);
  const identificador = String(id ?? "");
  if (!/^\d+$/u.test(identificador)) throw new SolicitudInvalida("La solicitud indicada no es válida.");
  const codigo = String(estado ?? "").trim().toUpperCase();
  if (!ESTADOS.includes(codigo)) throw new SolicitudInvalida("Selecciona un estado válido para la solicitud.");
  const fila = await transaccion(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(7250419)');
    const {rows:[actual]}=await db.query('SELECT estado,tipo,inventario_descontado_en FROM solicitud WHERE id_solicitud=$1 FOR UPDATE',[identificador]);
    if(!actual)return null;
    if(['ENTREGADA','CANCELADA','RECHAZADA'].includes(actual.estado)&&actual.estado!==codigo)throw new SolicitudInvalida('Una solicitud finalizada conserva su estado.');
    if(actual.tipo==='PEDIDO' && ['EN_PROCESO','ENTREGADA'].includes(codigo) && !actual.inventario_descontado_en) {
      await descontarInventarioPedido(db,identificador,usuario.id);
    }
    const resultado=await cambiarEstadoSolicitud(db,identificador,codigo,usuario.id);
    if(actual.tipo==='COTIZACION' && actual.estado!==codigo) await avisar(db,identificador,'El estado de la cotización cambió a '+codigo.toLowerCase().replaceAll('_',' ')+'.');
    await auditar(db,usuario,'solicitud','ESTADO',{id_solicitud:identificador,anterior:actual.estado,nuevo:codigo});return resultado;
  });
  if (!fila) throw new SolicitudInvalida("La solicitud ya no existe.");
  return { id: String(fila.id_solicitud), estado: fila.estado };
}

async function descontarInventarioPedido(db, idPedido, idUsuario) {
  const { rows: opciones } = await db.query(`
    WITH porciones AS (
      SELECT d.id_menu AS id_opcion,d.personas
      FROM detalle_solicitud d WHERE d.id_solicitud=$1
      UNION ALL
      SELECT e.id_extra,d.personas
      FROM detalle_solicitud d JOIN extra_solicitud e USING(id_detalle)
      WHERE d.id_solicitud=$1
    )
    SELECT DISTINCT o.id_opcion,o.nombre
    FROM porciones p JOIN opcion_paquete o USING(id_opcion)
    WHERE o.consume_inventario=1
      AND (o.composicion_lista=0 OR NOT EXISTS (
        SELECT 1 FROM composicion_opcion c WHERE c.id_opcion=o.id_opcion
      ))`,[idPedido]);
  if(opciones.length) throw new SolicitudInvalida('La receta de '+opciones.map(o=>o.nombre).join(', ')+' está pendiente; completa sus ingredientes antes de iniciar el pedido.');

  const { rows: demanda } = await db.query(`
    WITH porciones AS (
      SELECT d.id_menu AS id_opcion,d.personas
      FROM detalle_solicitud d WHERE d.id_solicitud=$1
      UNION ALL
      SELECT e.id_extra,d.personas
      FROM detalle_solicitud d JOIN extra_solicitud e USING(id_detalle)
      WHERE d.id_solicitud=$1
    )
    SELECT i.id_insumo::text AS id,i.nombre,i.unidad_base AS unidad,
           SUM(c.cantidad_por_persona*p.personas)::text AS necesario
    FROM porciones p
    JOIN opcion_paquete o USING(id_opcion)
    JOIN composicion_opcion c USING(id_opcion)
    JOIN insumo i USING(id_insumo)
    WHERE o.consume_inventario=1
    GROUP BY i.id_insumo,i.nombre,i.unidad_base
    ORDER BY i.id_insumo`,[idPedido]);

  const planes=[];
  for(const ingrediente of demanda) {
    if(ingrediente.unidad && !['G','ML','UNIDAD'].includes(ingrediente.unidad)) {
      throw new SolicitudInvalida('La unidad del ingrediente '+ingrediente.nombre+' no permite descontar inventario.');
    }
    const necesario=decimal(ingrediente.necesario,6,false,8);
    const { rows: lotes } = await db.query(`
      SELECT l.id_lote::text AS id,
             COALESCE((SELECT SUM(CASE WHEN k.tipo IN ('ENTRADA','AJUSTE_E') THEN k.cantidad ELSE -k.cantidad END)
                       FROM kardex k WHERE k.id_lote=l.id_lote),0)::text AS stock
      FROM lote_insumo l JOIN insumo i USING(id_insumo)
      WHERE l.id_insumo=$1 AND i.activo=1 AND l.bloqueado=0
        AND (l.fecha_vencimiento>=CURRENT_DATE OR (l.fecha_vencimiento IS NULL AND i.requiere_vencimiento=0))
      ORDER BY l.fecha_vencimiento NULLS LAST,l.fecha_ingreso,l.id_lote
      FOR UPDATE OF l`,[ingrediente.id]);
    let restante=necesario;
    const consumos=[];
    for(const lote of lotes) {
      const disponible=decimal(lote.stock,6,true,8);
      if(disponible<=0n) continue;
      const cantidad=disponible<restante?disponible:restante;
      if(cantidad>0n) consumos.push({idLote:lote.id,cantidad});
      restante-=cantidad;
      if(restante===0n) break;
    }
    if(restante>0n) throw new SolicitudInvalida('No hay existencias suficientes de '+ingrediente.nombre+' ('+formato(restante)+' '+ingrediente.unidad+').');
    planes.push(...consumos.map(consumo=>({...consumo,nombre:ingrediente.nombre})));
  }

  for(const consumo of planes) {
    await db.query(`INSERT INTO kardex(id_lote,id_solicitud,id_usuario,tipo,cantidad,motivo)
      VALUES($1,$2,$3,'SALIDA',$4,$5)`,[
      consumo.idLote,idPedido,idUsuario,formato(consumo.cantidad),'Consumo de pedido #'+idPedido+' ('+consumo.nombre+')',
    ]);
  }
  await db.query('UPDATE solicitud SET inventario_descontado_en=CURRENT_TIMESTAMP(6) WHERE id_solicitud=$1 AND inventario_descontado_en IS NULL',[idPedido]);
}

export async function catalogoAdministrable(pool) {
  return catalogoAdmin(pool);
}

function textoPaquete(valor, nombre, minimo, maximo) {
  const texto = typeof valor === "string" ? valor.trim() : "";
  if (texto.length < minimo || texto.length > maximo) {
    throw new SolicitudInvalida(`${nombre} debe tener entre ${minimo} y ${maximo} caracteres.`);
  }
  return texto;
}

function validarPaquete(datos, nuevo = false) {
  const id = typeof datos?.id === "string" ? datos.id.trim().toLowerCase() : "";
  if (nuevo && !/^[a-z0-9][a-z0-9-]{2,79}$/u.test(id)) {
    throw new SolicitudInvalida("El identificador debe usar letras minúsculas, números o guiones.");
  }
  const servicioId = textoPaquete(datos?.servicioId, "El servicio", 1, 80);
  const nombre = textoPaquete(datos?.nombre, "El nombre", 3, 160);
  const descripcion = textoPaquete(datos?.descripcion, "La descripción", 10, 2000);
  const imagen = textoPaquete(datos?.imagen, "La URL de imagen", 1, 1000);
  validarValor({nombre:'imagen',tipo:'text',longitud:1000},imagen);
  const imagenAlt = textoPaquete(datos?.imagenAlt, "El texto alternativo", 3, 240);
  const etiqueta = textoPaquete(datos?.etiqueta, "La etiqueta", 2, 80);
  if(![true,false,0,1].includes(datos?.activo)||![true,false,0,1].includes(datos?.mostrarInicio))throw new SolicitudInvalida('La visibilidad y el estado deben ser indicadores válidos.');
  const activo = Number(datos.activo);
  const mostrarInicio = Number(datos.mostrarInicio);
  const ordenInicio = Number.isInteger(datos?.ordenInicio) ? datos.ordenInicio : 100;
  if (ordenInicio < 0 || ordenInicio > 100000) {
    throw new SolicitudInvalida("El orden debe estar entre 0 y 100000.");
  }
  const tipoComida = ["DESAYUNO", "ALMUERZO", "MERIENDA"].includes(datos?.tipoComida) ? datos.tipoComida : null;
  const precioCentavos = Number.isInteger(datos?.precioCentavos) ? datos.precioCentavos : 0;
  const minPersonas = Number.isInteger(datos?.minPersonas) ? datos.minPersonas : 10;
  const maxPersonas = Number.isInteger(datos?.maxPersonas) ? datos.maxPersonas : 500;
  if (![datos?.precioCentavos??0,datos?.minPersonas??10,datos?.maxPersonas??500].every(Number.isSafeInteger) || precioCentavos < 0 || precioCentavos>10000000 || minPersonas < 1 || maxPersonas < minPersonas || maxPersonas>100000) {
    throw new SolicitudInvalida("Revisa el precio y los límites de personas del producto.");
  }
  return { id, servicioId, nombre, descripcion, imagen, imagenAlt, etiqueta, activo, mostrarInicio, ordenInicio,
    tipoComida, precioCentavos, minPersonas, maxPersonas };
}

export async function crearProducto(pool, datos) {
  const paquete = validarPaquete(datos, true);
  try {
    await transaccion(pool,async db=>{await db.query('SELECT pg_advisory_xact_lock(7250419)');return crearPaquete(db,paquete);});
  } catch (error) {
    if (error.message === "SERVICIO_INEXISTENTE") {
      throw new SolicitudInvalida("El servicio seleccionado ya no está disponible.");
    }
    if (error.code === "23505") throw new SolicitudInvalida("Ya existe un producto con ese identificador.");
    throw error;
  }
  return { creado: true, id: paquete.id };
}

export async function editarProducto(pool, id, datos) {
  const identificador = String(id ?? "").trim();
  if (!identificador) throw new SolicitudInvalida("El producto indicado no es válido.");
  const paquete = validarPaquete({ ...datos, id: identificador }, false);
  let fila;
  try {
    fila = await transaccion(pool,async db=>{await db.query('SELECT pg_advisory_xact_lock(7250419)');return actualizarPaquete(db,identificador,paquete);});
  } catch (error) {
    if (error.message === "SERVICIO_INEXISTENTE") {
      throw new SolicitudInvalida("El servicio seleccionado ya no está disponible.");
    }
    throw error;
  }
  if (!fila) throw new SolicitudInvalida("El producto ya no existe.");
  return { id: identificador, activo: Boolean(fila.activo), mostrarInicio: Boolean(fila.mostrarInicio) };
}

export async function eliminarProducto(pool, id) {
  const identificador = String(id ?? "").trim();
  const fila = await transaccion(pool,db=>borrarPaquete(db,identificador));
  if (!fila) throw new SolicitudInvalida("El producto ya no existe.");
  return { id: identificador, activo: false, mostrarInicio: false };
}

export async function pagarOrdenCliente(pool, usuario, id, metodo) {
  await cancelarVencidos(pool);
  const identificador = String(id ?? "");
  if (!/^\d+$/u.test(identificador)) throw new SolicitudInvalida("La orden indicada no es válida.");
  if (!["TRANSFERENCIA", "TARJETA", "EFECTIVO"].includes(String(metodo ?? "").toUpperCase())) {
    throw new SolicitudInvalida("Selecciona un método de pago válido.");
  }
  const metodoNormalizado = String(metodo).toUpperCase();
  const fila = await pagarSolicitudCliente(pool, identificador, usuario.id,
    metodoNormalizado);
  if (!fila) throw new SolicitudInvalida("La orden no está disponible para este pago.");
  return {
    id: String(fila.id_solicitud),
    estado: fila.estado,
    estadoPago: fila.estado_pago,
    simulado: true,
    metodoPago: fila.metodo_pago,
  };
}
