import { PRECIO_ENTREGA_CENTAVOS, formatoMoneda } from '../lib/cart.js';
import { limiteDePago } from '../lib/plazo-pedido.js';
import { transaccion } from '../datos/postgres.js';
import { listarSolicitudes } from '../repositorios/admin.js';
import { insertarLineas, buscarTipoComida, existeServicio } from '../repositorios/solicitudes.js';
import { calcularPedido } from './solicitudes.js';
import { error } from '../modulos/validacion.js';
import { registrarCambio, resolverCambio } from '../modulos/cambio_pedido/modelo.js';
import { avisar } from '../modulos/aviso_pedido/modelo.js';
import { auditar } from '../modulos/auditoria_admin/modelo.js';

export function cancelarVencidos(db) {
  return db.query(`UPDATE solicitud SET estado='CANCELADA'
    WHERE tipo='PEDIDO' AND limite_pago<=clock_timestamp() AND estado_pago NOT IN ('PAGADO','SIMULADO')
    AND estado NOT IN ('CANCELADA','RECHAZADA','ENTREGADA')`);
}

function comprobarVersion(version,actual) {
  if (version !== undefined && version !== actual) throw error('La solicitud cambió. Recarga los datos antes de guardar.',409);
}

async function bloquearPedido(db,id,titular) {
  const {rowCount} = await db.query(`SELECT s.id_solicitud FROM solicitud s JOIN cliente c USING(id_cliente)
    WHERE s.id_solicitud=$1 AND s.tipo='PEDIDO' AND ($2::bigint IS NULL OR c.id_usuario=$2) FOR UPDATE OF s`,[id,titular]);
  if (!rowCount) throw error('El pedido no está disponible.',404);
  const [actual] = await listarSolicitudes(db,1,id);
  if (!actual.editable) throw error('El pedido está finalizado, vencido, facturado o ya consumió inventario.',409);
  return actual;
}

export async function protegerEdicionParcial(db,id,valores,esDetalle=false) {
  // El editor genérico de líneas ya bloqueó el detalle. Evita esperar por un pedido que se está reemplazando.
  if (esDetalle) {
    try { await db.query('SELECT id_solicitud FROM solicitud WHERE id_solicitud=$1 FOR UPDATE NOWAIT',[id]); }
    catch (e) { if (e.code==='55P03') throw error('Se está editando este pedido. Intenta nuevamente.',409); throw e; }
  }
  const actual=await bloquearPedido(db,id,null);
  if (actual.cambioPendiente) throw error('Resuelve primero la solicitud de cambio pendiente.',409);
  if (valores.fecha_evento && actual.limitePago) {
    valores.limite_pago=limiteDePago(valores.fecha_evento,new Date(),!['SIMULADO','PAGADO'].includes(actual.estadoPago));
  }
  await avisar(db,id,'El equipo actualizó los datos del pedido.');
}

function conservarPrecios(actual,{lineas,contacto},exigirPlazo) {
  // Una corrección de contacto, horario o indicaciones conserva la tarifa ya aceptada.
  if (lineas.length !== actual.lineas.length) return null;
  const detalles=[];
  for (const [indice,linea] of lineas.entries()) {
    const anterior=actual.lineas[indice];
    const extras=linea.extrasIds??[];
    if (linea.menuId!==anterior.menuId || linea.productoId!==anterior.productoId ||
        linea.tipoComida!==anterior.tipoComida || linea.personas!==anterior.personas ||
        !Array.isArray(extras) || extras.length!==anterior.extrasIds.length ||
        new Set(extras).size!==extras.length || !extras.every(id=>anterior.extrasIds.includes(id))) return null;
    if (linea.notas!=null && (typeof linea.notas!=='string' || linea.notas.length>180)) throw error('Las indicaciones del paquete admiten hasta 180 caracteres.');
    detalles.push({oferta:{precioCentavos:anterior.precioBaseCentavos},
      menu:{id:anterior.menuId,extraCentavos:anterior.precioMenuCentavos},extras:anterior.extras});
  }
  const entregaCentavos=contacto.entrega==='domicilio'?PRECIO_ENTREGA_CENTAVOS:0;
  const totalCentavos=actual.lineas.reduce((total,linea)=>total+linea.totalCentavos,entregaCentavos);
  return {detalles,totales:{entregaCentavos,totalCentavos},limitePago:limiteDePago(contacto.fecha,new Date(),exigirPlazo),
    resumen:actual.lineas.map(linea=>linea.paquete+' · '+linea.menu+' · '+formatoMoneda(linea.totalCentavos))
      .concat('Total: '+formatoMoneda(totalCentavos)).join('\n')};
}

async function recalcular(db,actual,datos) {
  const pagado = ['SIMULADO','PAGADO'].includes(actual.estadoPago);
  const exigirPlazo = !pagado && Boolean(actual.limitePago);
  const calculo = conservarPrecios(actual,datos,exigirPlazo) ?? await calcularPedido(db,datos.contacto,datos.lineas,exigirPlazo);
  calculo.requierePago = pagado && calculo.totales.totalCentavos !== actual.totalCentavos;
  if (calculo.requierePago && actual.limitePago &&
      (new Date(actual.limitePago) <= new Date() || calculo.limitePago <= new Date())) {
    throw error('El plazo de pago venció. Solo se pueden aprobar cambios que conserven el importe pagado.',409);
  }
  return calculo;
}

async function aplicar(db,id,{contacto,lineas},calculo) {
  const {rowCount} = await db.query(`UPDATE solicitud SET fecha_evento=$2,hora_evento=$3,entrega=$4,direccion=$5,mensaje=$6,
    costo_entrega_centavos=$7,contacto_pedido=$8,limite_pago=CASE WHEN limite_pago IS NULL THEN NULL ELSE $9::timestamptz END
    ,estado_pago=CASE WHEN $10 THEN 'PENDIENTE_PAGO' ELSE estado_pago END,
    metodo_pago=CASE WHEN $10 THEN NULL ELSE metodo_pago END,
    pagado_en=CASE WHEN $10 THEN NULL ELSE pagado_en END,referencia_pago=CASE WHEN $10 THEN NULL ELSE referencia_pago END
    WHERE id_solicitud=$1 AND (limite_pago IS NULL OR limite_pago>clock_timestamp() OR (NOT $10 AND estado_pago IN ('SIMULADO','PAGADO')))`,
    [id,contacto.fecha,contacto.hora,contacto.entrega.toUpperCase(),contacto.entrega==='domicilio'?contacto.direccion:null,
     contacto.notas||null,calculo.totales.entregaCentavos,contacto,calculo.limitePago,calculo.requierePago]);
  if (!rowCount) throw error('El plazo de pago ha vencido.',409);
  await db.query('DELETE FROM extra_solicitud e USING detalle_solicitud d WHERE e.id_detalle=d.id_detalle AND d.id_solicitud=$1',[id]);
  await db.query('DELETE FROM detalle_solicitud WHERE id_solicitud=$1',[id]);
  await insertarLineas(db,id,calculo.detalles,lineas);
  if (calculo.requierePago) await avisar(db,id,'El importe del pedido cambió. Registra un nuevo pago simulado antes del plazo.');
}

export async function cambiarPedido(pool,id,datos,usuario,directo=false) {
  if (directo && !usuario.roles.includes('ADMINISTRADOR')) throw error('Se requiere una cuenta de administrador.',403);
  await cancelarVencidos(pool);
  return transaccion(pool,async db=>{
    const actual = await bloquearPedido(db,id,directo?null:usuario.id);
    comprobarVersion(datos.version,actual.version);
    if (actual.cambioPendiente) throw error('Ya hay una solicitud de cambio pendiente para este pedido.',409);
    const calculo = await recalcular(db,actual,datos);
    const propuesta = {...datos,totalCentavos:calculo.totales.totalCentavos,resumen:calculo.resumen};
    const cambio = await registrarCambio(db,id,actual,propuesta,usuario.id,directo);
    if (directo) await aplicar(db,id,datos,calculo);
    await avisar(db,id,directo?'La administración actualizó el pedido.':'El cliente solicitó cambios. La administración los revisará.');
    await auditar(db,usuario,'solicitud',directo?'EDICION':'PROPUESTA',{id_solicitud:id,id_cambio:cambio.id});
    return cambio;
  });
}

export async function revisarCambio(pool,id,cambio,aprobar,usuario) {
  if (!usuario.roles.includes('ADMINISTRADOR')) throw error('Se requiere una cuenta de administrador.',403);
  await cancelarVencidos(pool);
  return transaccion(pool,async db=>{
    const actual = await bloquearPedido(db,id,null);
    const propuesta = actual.cambioPendiente;
    if (propuesta?.id !== cambio) throw error('Esta propuesta ya no está pendiente.',409);
    if (aprobar) {
      const calculo = await recalcular(db,actual,propuesta);
      if (calculo.resumen !== propuesta.resumen) throw error('El catálogo cambió. Rechaza la propuesta para que el cliente revise el nuevo importe.',409);
      await aplicar(db,id,propuesta,calculo);
    }
    const estado = aprobar?'APROBADO':'RECHAZADO';
    const resultado = await resolverCambio(db,id,cambio,estado,usuario.id);
    await avisar(db,id,aprobar?'La administración aprobó los cambios del pedido.':'La administración rechazó los cambios del pedido.');
    await auditar(db,usuario,'solicitud',estado,{id_solicitud:id,id_cambio:cambio});
    return resultado;
  });
}

export function editarCotizacion(pool,id,datos,usuario) {
  if (!usuario.roles.includes('ADMINISTRADOR')) throw error('Se requiere una cuenta de administrador.',403);
  return transaccion(pool,async db=>{
    if (!await existeServicio(db,datos.servicio)) throw error('El servicio ya no está disponible.');
    const tipo = datos.tipoComida ? await buscarTipoComida(db,datos.tipoComida) : null;
    if (datos.tipoComida && !tipo) throw error('El tipo de comida ya no está disponible.');
    const {rows:[antes]} = await db.query("SELECT *,xmin::text AS version FROM solicitud WHERE id_solicitud=$1 AND tipo='COTIZACION' FOR UPDATE",[id]);
    if (!antes) throw error('La cotización no existe.',404);
    comprobarVersion(datos.version,antes.version);
    await db.query(`UPDATE solicitud SET id_servicio=$2,id_tipo_comida=$3,fecha_evento=$4,personas=$5,
      mensaje=$6,contacto_pedido=$7,id_gestionado_por=$8 WHERE id_solicitud=$1`,
      [id,datos.servicio,tipo,datos.fecha||null,datos.personas||null,datos.mensaje,datos,usuario.id]);
    await auditar(db,usuario,'solicitud','COTIZACION_EDITADA',{id_solicitud:id,anterior:antes});
    await avisar(db,id,'La administración actualizó la cotización.');
    return {id};
  });
}
