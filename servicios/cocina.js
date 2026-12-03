import { operacionPrevia, registrarOperacion } from '../modulos/operacion_cocina/modelo.js';
import { randomUUID } from 'node:crypto';
import { capacidad, decimal, formato, planificar, porciones } from '../lib/cocina.js';
import { SolicitudInvalida } from '../modelos/solicitud-invalida.js';
import { desglosarReceta } from '../lib/precio-receta.js';

const saldo = `COALESCE((SELECT SUM(CASE WHEN k.tipo IN ('ENTRADA','AJUSTE_E') THEN k.cantidad ELSE -k.cantidad END) FROM kardex k WHERE k.id_lote=l.id_lote),0)`;
const vigentes = `l.bloqueado=0 AND (l.fecha_vencimiento IS NULL OR l.fecha_vencimiento>=CURRENT_DATE) AND
  (l.fecha_vencimiento IS NOT NULL OR EXISTS(SELECT 1 FROM insumo vi WHERE vi.id_insumo=l.id_insumo AND vi.requiere_vencimiento=0))`;
function texto(valor, maximo, nombre) {
  if (typeof valor !== 'string' || !valor.trim() || valor.length > maximo) throw new SolicitudInvalida(`${nombre} inválido.`);
  return valor.trim();
}
function id(valor) {
  if (!/^[1-9]\d{0,17}$/.test(String(valor))) throw new SolicitudInvalida('Identificador inválido.');
  return String(valor);
}
async function transaccion(pool, accion) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    // Serializa las escrituras de inventario y recetas; evita cálculos sobre saldos simultáneos.
    await cliente.query('SELECT pg_advisory_xact_lock(7250419)');
    const resultado = await accion(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    if (error.code === '23505') throw new SolicitudInvalida('El lote o la referencia ya existe.');
    if (error.code === '23503' || error.code === '23514') throw new SolicitudInvalida('Los datos no cumplen las restricciones del inventario.');
    throw error;
  } finally { cliente.release(); }
}
async function auditada(pool, tipo, datos, usuario, accion) {
  const referencia = texto(datos?.referencia, 80, 'Referencia');
  return transaccion(pool, async cliente => {
    const previa = await operacionPrevia(cliente, referencia, datos);
    if (previa) {
      if (previa.tipo !== tipo || !previa.igual) throw new SolicitudInvalida('La referencia pertenece a otra operación.');
      return previa.resultado;
    }
    const resultado = await accion(cliente);
    await registrarOperacion(cliente, referencia, tipo, id(usuario?.id), datos, resultado);
    return resultado;
  });
}

export async function asignarProveedor(pool,datos) {
  const proveedor=id(datos.idProveedor), ingrediente=id(datos.idInsumo);
  return transaccion(pool,async db=>{
    const result=await db.query(`INSERT INTO proveedor_insumo(id_proveedor,id_insumo,compra_minima_base,plazo_entrega_dias)
      SELECT p.id_proveedor,i.id_insumo,0,0 FROM proveedor p CROSS JOIN insumo i WHERE p.id_proveedor=$1 AND i.id_insumo=$2 AND p.activo=1 AND i.activo=1
      ON CONFLICT(id_proveedor,id_insumo) DO UPDATE SET activo=1`,[proveedor,ingrediente]);
    if(!result.rowCount) throw new SolicitudInvalida('Selecciona un proveedor y un ingrediente activos.');
    return {asignado:true};
  });
}

export async function consultarCocina(pool) {
  const ingredientes = (await pool.query(`SELECT i.id_insumo::text AS id,i.nombre,i.costo_unitario::text AS "costoUnitario",i.alergenos_declarados AS alergenos,i.unidad_base AS unidad,i.activo, COALESCE((SELECT SUM(${saldo}) FROM lote_insumo l WHERE l.id_insumo=i.id_insumo AND ${vigentes}),0)::text AS stock FROM insumo i ORDER BY i.nombre,i.id_insumo`)).rows.map(i => ({ ...i, activo: i.activo === 1 }));
  const componentes = (await pool.query('SELECT c.id_opcion,c.id_insumo::text,c.cantidad_por_persona::text AS cantidad FROM composicion_opcion c JOIN insumo i USING(id_insumo) ORDER BY i.nombre,i.id_insumo')).rows;
  const recetas = (await pool.query(`SELECT x.id_opcion,x.nombre,x.alergenos_declarados,x.activo,x.composicion_lista,x.tipo,x.modo_precio,x.factor_venta,x.receta_origen,x.precio_manual_centavos,
    x.precio_adicional_centavos + CASE WHEN x.tipo='MENU' THEN o.precio_base_centavos ELSE 0 END AS tarifa_anterior,
    p.nombre AS paquete,t.nombre AS "tipoComida" FROM opcion_paquete x JOIN paquete_tipo_comida o USING(id_paquete,id_tipo_comida)
    JOIN paquete p USING(id_paquete) JOIN tipo_comida t USING(id_tipo_comida) ORDER BY p.nombre,t.id_tipo_comida,x.nombre`)).rows.map(r => {
    const componentesReceta = componentes.filter(c => c.id_opcion === r.id_opcion).map(c => {
      const ingrediente = ingredientes.find(i => i.id === c.id_insumo);
      return { idInsumo: c.id_insumo, nombre: ingrediente.nombre, unidad: ingrediente.unidad, stock: ingrediente.stock, activo: ingrediente.activo, cantidad: c.cantidad, costoUnitario: ingrediente.costoUnitario };
    });
    const disponibles = capacidad(componentesReceta, r.composicion_lista === 1 && r.activo === 1);
    const desglose = desglosarReceta(r, componentesReceta);
    return { idOpcion: r.id_opcion, nombre: r.nombre, alergenos:r.alergenos_declarados, paquete:r.paquete,tipoComida:r.tipoComida,tipo:r.tipo, activo: r.activo === 1, ingredientes: componentesReceta, capacidad: disponibles, listo: disponibles !== null && BigInt(disponibles) > 0n,
      desglose, factorVenta:r.factor_venta, precioManualCentavos:r.precio_manual_centavos ?? Number(r.tarifa_anterior) };
  });
  const proveedores = (await pool.query('SELECT ARRAY(SELECT pi.id_insumo::text FROM proveedor_insumo pi WHERE pi.id_proveedor=proveedor.id_proveedor AND pi.activo=1) AS insumos,id_proveedor::text AS id,razon_social AS nombre,identificacion,contacto,telefono,correo,direccion FROM proveedor WHERE activo=1 ORDER BY razon_social')).rows;
  const paquetes=(await pool.query('SELECT id_paquete AS id,nombre FROM paquete WHERE activo=1 ORDER BY nombre')).rows;
  const tiposComida=(await pool.query('SELECT id_tipo_comida::text AS id,nombre FROM tipo_comida WHERE activo=1 ORDER BY id_tipo_comida')).rows;
  const lotes = (await pool.query(`SELECT l.id_lote::text AS id,l.id_insumo::text AS "idInsumo",l.codigo_lote AS "codigoLote",${saldo}::text AS stock FROM lote_insumo l WHERE ${vigentes} ORDER BY l.codigo_lote`)).rows;
  const facturasCompra = (await pool.query("SELECT resultado->'factura' AS factura FROM operacion_cocina WHERE tipo='COMPRA' AND resultado ? 'factura' ORDER BY id_operacion DESC LIMIT 200")).rows.map(r=>r.factura);
  const estadisticas = (await pool.query(`WITH ventas AS (
    SELECT d.id_menu AS opcion,d.personas,d.precio_base_centavos+d.precio_menu_centavos AS precio FROM detalle_solicitud d JOIN solicitud s USING(id_solicitud)
    WHERE s.tipo='PEDIDO' AND s.estado_pago IN ('PAGADO','SIMULADO') AND s.estado NOT IN ('CANCELADA','RECHAZADA')
    UNION ALL SELECT e.id_extra,d.personas,e.precio_centavos FROM extra_solicitud e JOIN detalle_solicitud d USING(id_detalle) JOIN solicitud s USING(id_solicitud)
    WHERE s.tipo='PEDIDO' AND s.estado_pago IN ('PAGADO','SIMULADO') AND s.estado NOT IN ('CANCELADA','RECHAZADA')
  ), precios AS (SELECT opcion,SUM(personas*precio)/SUM(personas)/100 AS venta FROM ventas GROUP BY opcion),
  costos AS (SELECT id_opcion,CASE WHEN count(*)=count(costo_unitario) THEN SUM(cantidad_por_persona*costo_unitario) END AS costo
    FROM composicion_opcion JOIN insumo USING(id_insumo) GROUP BY id_opcion)
  SELECT o.id_opcion AS "idOpcion",o.nombre,round(c.costo,2) AS "costoPromedio",round(p.venta,2) AS "precioVentaPromedio",
    round(p.venta-c.costo,2) AS ganancia FROM opcion_paquete o LEFT JOIN precios p ON p.opcion=o.id_opcion LEFT JOIN costos c ON c.id_opcion=o.id_opcion AND o.composicion_lista=1 ORDER BY o.nombre`)).rows;
  return { ingredientes, recetas, proveedores,paquetes,tiposComida,lotes,facturasCompra,estadisticas };
}

export async function crearPlato(pool,datos,usuario) {
  const paquete=texto(datos?.idPaquete,80,'Paquete'),tipoComida=id(datos?.idTipoComida);
  const nombre=texto(datos?.nombre,180,'Nombre del plato');
  if(!['MENU','EXTRA'].includes(datos?.tipo))throw new SolicitudInvalida('Selecciona plato o complemento.');
  if(!Number.isSafeInteger(datos?.precioAdicionalCentavos)||datos.precioAdicionalCentavos<0||datos.precioAdicionalCentavos>10000000)throw new SolicitudInvalida('El precio adicional debe ser un entero en centavos válido.');
  const alergenos=datos.alergenos?texto(datos.alergenos,2000,'Alérgenos'):null;
  return transaccion(pool,async db=>{
    const {rows:[oferta]}=await db.query(`SELECT p.id_paquete,t.codigo FROM paquete p JOIN paquete_tipo_comida o USING(id_paquete) JOIN tipo_comida t USING(id_tipo_comida)
      WHERE p.id_paquete=$1 AND o.id_tipo_comida=$2 AND p.activo=1 AND o.activo=1 AND t.activo=1 FOR UPDATE OF p,o`,[paquete,tipoComida]);
    if(!oferta)throw new SolicitudInvalida('Primero configura una oferta activa de este paquete y tipo de comida en Tablas avanzadas.');
    const codigo=randomUUID(),idOpcion=paquete+'/'+oferta.codigo+'/'+datos.tipo+'/'+codigo;
    const {rows:[conteo]}=await db.query('SELECT COUNT(*)::int AS n FROM opcion_paquete WHERE id_paquete=$1 AND id_tipo_comida=$2 AND tipo=$3 AND activo=1',[paquete,tipoComida,datos.tipo]);
    if(conteo.n>=50)throw new SolicitudInvalida('Esta oferta admite hasta 50 platos de cada tipo; retira uno antes de añadir otro.');
    await db.query(`INSERT INTO opcion_paquete(id_opcion,id_paquete,id_tipo_comida,codigo,tipo,nombre,precio_adicional_centavos,alergenos_declarados)
      VALUES($1,$2,$3,$4,$5,$6,$7,$8)`,[idOpcion,paquete,tipoComida,codigo,datos.tipo,nombre,datos.precioAdicionalCentavos,alergenos]);
    if (datos.ingredientes?.length) await escribirReceta(db,idOpcion,datos);
    await registrarOperacion(db, randomUUID(), 'PLATO', id(usuario.id), {idOpcion,nombre}, {creado:true});
    return {idOpcion,creado:true,recetaPendiente:!datos.ingredientes?.length};
  });
}

export async function guardarReceta(pool, datos, usuario) {
  const opcion = texto(datos?.idOpcion, 200, 'Plato');
  return transaccion(pool, async cliente => {
    const ingredientes=await escribirReceta(cliente,opcion,datos);
    const resultado = { idOpcion: opcion, guardado: true, pendiente: !ingredientes.length };
    await registrarOperacion(cliente, randomUUID(), 'RECETA', id(usuario?.id), datos, resultado);
    return resultado;
  });
}

function cantidadReceta(valor) {
  const fraccion = typeof valor === "string" && /^(\d{1,8})\/(\d{1,8})$/.exec(valor.trim());
  if (!fraccion) return formato(decimal(valor));
  const denominador=BigInt(fraccion[2]);
  if (!denominador) throw new SolicitudInvalida("La fracción debe tener un denominador mayor que cero.");
  return formato((BigInt(fraccion[1])*1000000n + denominador/2n)/denominador);
}

async function escribirReceta(cliente,opcion,datos) {
  if (!Array.isArray(datos?.ingredientes) || datos.ingredientes.length > 200) throw new SolicitudInvalida('Lista de ingredientes inválida.');
  const ingredientes = datos.ingredientes.map(i => ({ id: id(i.idInsumo), cantidad: cantidadReceta(i.cantidad), unidad:i.unidad }));
  if (new Set(ingredientes.map(i => i.id)).size !== ingredientes.length) throw new SolicitudInvalida('Un ingrediente está repetido.');
    if (!(await cliente.query('SELECT id_opcion FROM opcion_paquete WHERE id_opcion=$1 FOR UPDATE', [opcion])).rowCount) throw new SolicitudInvalida('El plato no existe.');
    for (const ingrediente of ingredientes) {
      const insumo = (await cliente.query('SELECT unidad_base FROM insumo WHERE id_insumo=$1 AND activo=1 FOR UPDATE', [ingrediente.id])).rows[0];
      if (!insumo) throw new SolicitudInvalida('Un ingrediente no existe o está inactivo.');
      ingrediente.cantidad = formato((decimal(ingrediente.cantidad)*factorUnidad(insumo.unidad_base,ingrediente.unidad)+500000n)/1000000n);
      decimal(ingrediente.cantidad);
      if (!['G', 'ML', 'UNIDAD'].includes(insumo.unidad_base)) throw new SolicitudInvalida('Revisa la unidad del ingrediente: se admiten G, ML y UNIDAD.');
    }
    await cliente.query('DELETE FROM composicion_opcion WHERE id_opcion=$1', [opcion]);
    for (const ingrediente of ingredientes) await cliente.query('INSERT INTO composicion_opcion VALUES($1,$2,$3)', [opcion, ingrediente.id, ingrediente.cantidad]);
    await cliente.query("UPDATE opcion_paquete SET composicion_lista=$2,receta_origen=COALESCE(receta_origen,'COCINA') WHERE id_opcion=$1", [opcion, ingredientes.length ? 1 : 0]);
  return ingredientes;
}

function factorUnidad(base, unidad = base, contenido) {
  if (unidad === 'PACA') return decimal(contenido);
  const factores = { G:{G:'1',KG:'1000',LB:'453.59237'}, ML:{ML:'1',L:'1000'}, UNIDAD:{UNIDAD:'1',DOCENA:'12'} };
  const factor = factores[base]?.[unidad];
  if (!factor) throw new SolicitudInvalida('La presentación no corresponde a este ingrediente.');
  return decimal(factor);
}

function validarLinea(datos) {
  const insumo = id(datos?.idInsumo);
  const cantidad = formato(decimal(datos?.cantidad, 2, false, 12), 2), precio = formato(decimal(datos?.precioUnitario, 2, true, 8)*100n, 4);
  const lote = datos?.codigoLote ? texto(datos.codigoLote, 100, 'Lote') : randomUUID();
  const contenido = datos?.unidad === 'PACA' ? formato(decimal(datos?.contenido, 2, false, 12), 2) : datos?.contenido;
  const vencimiento = datos?.fechaVencimiento || null;
  const fecha = vencimiento === null ? null : new Date(`${vencimiento}T00:00:00Z`);
  if (vencimiento !== null && (typeof vencimiento !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(vencimiento) || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== vencimiento)) throw new SolicitudInvalida('Fecha de vencimiento inválida.');
  return {insumo,cantidad,precio,lote,vencimiento,unidad:datos.unidad,contenido};
}

export async function registrarCompra(pool, datos, usuario) {
  const proveedor = id(datos?.idProveedor);
  const entradas = datos.lineas === undefined ? [datos] : datos.lineas;
  if (!Array.isArray(entradas) || !entradas.length || entradas.length > 100) throw new SolicitudInvalida('La compra requiere entre 1 y 100 líneas.');
  const lineas = entradas.map(validarLinea);
  return auditada(pool, 'COMPRA', datos, usuario, async cliente => {
    const empresa = (await cliente.query('SELECT razon_social,identificacion FROM proveedor WHERE id_proveedor=$1 AND activo=1 FOR UPDATE',[proveedor])).rows[0];
    if (!empresa) throw new SolicitudInvalida('El proveedor no está activo.');
    const cabecera = (await cliente.query("INSERT INTO compra(numero,id_proveedor,id_creado_por,fecha,estado) VALUES($1,$2,$3,CURRENT_DATE,'RECIBIDA') RETURNING id_compra::text,numero,fecha::text", [`CO-${randomUUID()}`, proveedor, id(usuario?.id)])).rows[0];
    const compra = cabecera.id_compra;
    const recepcion = (await cliente.query('INSERT INTO recepcion_compra(id_compra,id_recibido_por,numero_guia) VALUES($1,$2,$3) RETURNING id_recepcion', [compra, usuario.id, datos.referencia])).rows[0].id_recepcion;
    const factura = {idCompra:compra,numero:cabecera.numero,fecha:cabecera.fecha,proveedor:empresa.razon_social,identificacion:empresa.identificacion,lineas:[]};
    let total = 0n;
    for (const linea of lineas) {
      const {insumo,lote,vencimiento} = linea;
      const ingrediente = (await cliente.query('SELECT * FROM insumo WHERE id_insumo=$1 AND activo=1 FOR UPDATE', [insumo])).rows[0];
      if (!ingrediente) throw new SolicitudInvalida('El ingrediente no existe o está inactivo.');
      if (!['G', 'ML', 'UNIDAD'].includes(ingrediente.unidad_base)) throw new SolicitudInvalida('Revisa la unidad del ingrediente: se admiten G, ML y UNIDAD.');
      if (ingrediente.requiere_vencimiento && !vencimiento) throw new SolicitudInvalida('Este ingrediente requiere fecha de vencimiento.');
      if (vencimiento && !(await cliente.query('SELECT $1::date>=CURRENT_DATE AS valido', [vencimiento])).rows[0].valido) throw new SolicitudInvalida('El lote ya está vencido.');
      const factor = factorUnidad(ingrediente.unidad_base,linea.unidad,linea.contenido);
      const cantidad = formato((decimal(linea.cantidad)*factor+500000n)/1000000n);
      decimal(cantidad);
      const precio = formato((decimal(linea.precio,4,true)*1000000n+factor/2n)/factor,4);
      const centavos = (decimal(linea.cantidad)*decimal(linea.precio,4,true)+50000000n)/100000000n;
      await cliente.query(`INSERT INTO proveedor_insumo(id_proveedor,id_insumo,compra_minima_base,plazo_entrega_dias)
        VALUES($1,$2,0,0) ON CONFLICT(id_proveedor,id_insumo) DO UPDATE SET activo=1`,[proveedor,insumo]);
      const vinculo = await cliente.query('UPDATE proveedor_insumo SET precio_referencia_base=$3 WHERE id_proveedor=$1 AND id_insumo=$2 AND activo=1',[proveedor,insumo,precio]);
      if (!vinculo.rowCount) throw new SolicitudInvalida('La asociación del proveedor con este ingrediente está inactiva.');
      const detalle = (await cliente.query('INSERT INTO detalle_compra(id_compra,id_insumo,cantidad_base,precio_unitario_base,importe_compra) VALUES($1,$2,$3,$4,$5) RETURNING id_detalle_compra', [compra, insumo, cantidad, precio,formato(centavos,2)])).rows[0].id_detalle_compra;
      const idLote = (await cliente.query('INSERT INTO lote_insumo(id_insumo,codigo_lote,id_proveedor,fecha_ingreso,fecha_vencimiento) VALUES($1,$2,$3,CURRENT_DATE,$4) RETURNING id_lote::text', [insumo, lote, proveedor, vencimiento])).rows[0].id_lote;
      await cliente.query("INSERT INTO kardex(id_lote,id_usuario,id_recepcion,id_detalle_compra,tipo,cantidad,motivo) VALUES($1,$2,$3,$4,'ENTRADA',$5,$6)", [idLote, usuario.id, recepcion, detalle, cantidad, `Compra ${datos.referencia}`]);
      await cliente.query(`UPDATE insumo SET costo_unitario=(SELECT SUM(COALESCE(d.importe_compra,d.cantidad_base*d.precio_unitario_base))/SUM(d.cantidad_base)
        FROM detalle_compra d JOIN compra c USING(id_compra) WHERE d.id_insumo=$1 AND c.estado='RECIBIDA') WHERE id_insumo=$1`,[insumo]);
      total += centavos;
      factura.lineas.push({idLote,unidadCompra:linea.unidad||ingrediente.unidad_base,cantidadCompra:linea.cantidad,precioCompra:linea.precio,...(linea.contenido?{contenido:linea.contenido}:{}),nombre:ingrediente.nombre,unidad:ingrediente.unidad_base,cantidad,precioUnitario:precio,codigoLote:lote,fechaVencimiento:vencimiento,subtotal:formato(centavos,2)});
    }
    factura.total=formato(total,2);
    return { idCompra:compra,idLote:factura.lineas[0].idLote,cantidad:factura.lineas[0].cantidad,registrado:true,factura };
  });
}

export async function ajustarStock(pool, datos, usuario) {
  const lote=id(datos?.idLote), cantidad=formato(decimal(datos?.cantidad,2,false,12),2), motivo=texto(datos?.motivo,500,'Motivo');
  if (!['AJUSTE_E','AJUSTE_S'].includes(datos.tipo)) throw new SolicitudInvalida('Selecciona entrada o salida de ajuste.');
  return auditada(pool,'AJUSTE',datos,usuario,async cliente=>{
    const actual=(await cliente.query(`SELECT ${saldo} AS stock FROM lote_insumo l WHERE l.id_lote=$1 AND ${vigentes} FOR UPDATE OF l`,[lote])).rows[0];
    if (!actual) throw new SolicitudInvalida('Selecciona un lote vigente.');
    if (datos.tipo==='AJUSTE_S' && decimal(actual.stock,6,true,20)<decimal(cantidad)) throw new SolicitudInvalida('La salida supera las existencias del lote.');
    await cliente.query('INSERT INTO kardex(id_lote,id_usuario,tipo,cantidad,motivo) VALUES($1,$2,$3,$4,$5)',[lote,id(usuario.id),datos.tipo,cantidad,motivo]);
    return {registrado:true,idLote:lote,cantidad};
  });
}

export async function planificarCocina(pool, datos) {
  return planificar((await consultarCocina(pool)).recetas, datos?.platos);
}

export async function registrarProduccion(pool, datos, usuario) {
  const opcion = texto(datos?.idOpcion, 200, 'Plato');
  porciones(datos?.porciones);
  return auditada(pool, 'PRODUCCION', datos, usuario, async cliente => {
    await cliente.query('SELECT id_opcion FROM opcion_paquete WHERE id_opcion=$1 FOR UPDATE', [opcion]);
    const estado = await consultarCocina(cliente);
    const plan = planificar(estado.recetas, [{ idOpcion: opcion, porciones: datos.porciones }]);
    if (!plan.listo) throw new SolicitudInvalida('No hay existencias suficientes para preparar las porciones.');
    for (const ingrediente of plan.ingredientes) {
      await cliente.query('SELECT id_insumo FROM insumo WHERE id_insumo=$1 FOR UPDATE', [ingrediente.idInsumo]);
      const lotes = (await cliente.query(`SELECT l.id_lote,${saldo}::text AS stock FROM lote_insumo l WHERE l.id_insumo=$1 AND ${vigentes} ORDER BY l.fecha_vencimiento NULLS LAST,l.fecha_ingreso,l.id_lote FOR UPDATE OF l`, [ingrediente.idInsumo])).rows;
      let restante = decimal(ingrediente.necesario, 6, false, 40);
      for (const lote of lotes) {
        const disponible = decimal(lote.stock, 6, true);
        const consumir = disponible < restante ? disponible : restante;
        if (consumir > 0n) await cliente.query("INSERT INTO kardex(id_lote,id_usuario,tipo,cantidad,motivo) VALUES($1,$2,'AJUSTE_S',$3,$4)", [lote.id_lote, usuario.id, formato(consumir), `Producción ${opcion} (${datos.porciones} porciones), ${datos.referencia}`.slice(0, 500)]);
        restante -= consumir;
        if (restante === 0n) break;
      }
      if (restante > 0n) throw new SolicitudInvalida('El stock cambió; vuelve a consultar la capacidad.');
    }
    return { idOpcion: opcion, porciones: String(datos.porciones), registrado: true };
  });
}

export async function consultarFacturaCompra(pool, compra) {
  const {rows:[fila]}=await pool.query("SELECT resultado->'factura' AS factura FROM operacion_cocina WHERE tipo='COMPRA' AND resultado->>'idCompra'=$1 AND resultado ? 'factura'",[id(compra)]);
  if (fila) return fila;
  // Las compras anteriores a los comprobantes conservan cantidades y precios en detalle_compra.
  const {rows:[compraAnterior]}=await pool.query(`SELECT c.id_compra::text AS "idCompra",c.numero,c.fecha::text,p.razon_social AS proveedor,p.identificacion,
    json_agg(json_build_object('nombre',i.nombre,'unidad',i.unidad_base,'cantidad',d.cantidad_base::text,
      'precioUnitario',d.precio_unitario_base::text,'subtotal',round(d.cantidad_base*d.precio_unitario_base,2)::text)
      ORDER BY d.id_detalle_compra) AS lineas,sum(round(d.cantidad_base*d.precio_unitario_base,2))::text AS total
    FROM compra c JOIN proveedor p USING(id_proveedor) JOIN detalle_compra d USING(id_compra) JOIN insumo i USING(id_insumo)
    WHERE c.id_compra=$1 AND c.estado='RECIBIDA' GROUP BY c.id_compra,p.id_proveedor`,[id(compra)]);
  if (!compraAnterior) throw Object.assign(new SolicitudInvalida('Factura de compra no encontrada.'),{estado:404});
  return {factura:compraAnterior};
}
