/*
 * Consultas del panel administrativo.
 * El total de una solicitud suma los detalles del pedido, los complementos
 * por persona y el costo de entrega. Los importes se guardan en centavos.
 */
const TOTALES = `
  WITH totales AS (
    SELECT s.id_solicitud, s.id_cliente, s.tipo, s.estado, s.creado_en, s.costo_entrega_centavos,
      COALESCE((
        SELECT SUM(d.personas * (d.precio_base_centavos + d.precio_menu_centavos))
        FROM detalle_solicitud d WHERE d.id_solicitud = s.id_solicitud
      ), 0)
      + COALESCE((
        SELECT SUM(d.personas * e.precio_centavos)
        FROM detalle_solicitud d
        JOIN extra_solicitud e ON e.id_detalle = d.id_detalle
        WHERE d.id_solicitud = s.id_solicitud
      ), 0)
      + s.costo_entrega_centavos AS total
    FROM solicitud s
  )
`;

const numero = valor => Number(valor ?? 0);

const ESTADOS = ["NUEVA", "EN_REVISION", "COTIZADA", "CONFIRMADA", "EN_PROCESO", "ENTREGADA", "RECHAZADA", "CANCELADA"];

export { ESTADOS };

function mapearSolicitud(fila) {
  return {
    id: String(fila.id_solicitud),
    version: fila.version,
    tipo: fila.tipo,
    motivo: fila.motivo ?? null,
    estado: fila.estado,
    fechaEvento: fila.fecha_evento instanceof Date
      ? [fila.fecha_evento.getFullYear(),String(fila.fecha_evento.getMonth()+1).padStart(2,'0'),String(fila.fecha_evento.getDate()).padStart(2,'0')].join('-')
      : fila.fecha_evento ? String(fila.fecha_evento).slice(0,10) : null,
    horaEvento: fila.hora_evento ?? null,
    personas: fila.personas === null ? null : Number(fila.personas),
    entrega: fila.entrega,
    direccion: fila.direccion,
    mensaje: fila.mensaje,
    creadoEn: fila.creado_en,
    totalCentavos: numero(fila.total),
    cliente: fila.cliente,
    empresa: fila.empresa,
    correo: fila.correo,
    telefono: fila.telefono,
    estadoPago: fila.estado_pago ?? "PENDIENTE_PAGO",
    metodoPago: fila.metodo_pago ?? null,
    pagadoEn: fila.pagado_en ?? null,
    servicio: fila.id_servicio ?? null,
    tipoComida: fila.tipo_comida ?? null,
    limitePago: fila.limite_pago ?? null,
    cambioPendiente: fila.cambio_pendiente ?? null,
    editable: Boolean(fila.editable),
    lineas: [],
  };
}

async function lineasDeSolicitudes(db, ids) {
  if (!ids.length) return new Map();
  const { rows } = await db.query(
    `SELECT d.id_solicitud, d.id_detalle, d.personas, d.notas,
            d.precio_base_centavos, d.precio_menu_centavos,
            o.id_opcion, p.id_paquete, tc.codigo AS tipo_comida, o.nombre AS menu, p.nombre AS paquete,
            COALESCE(json_agg(json_build_object('id', e.id_extra, 'nombre', eo.nombre, 'precioCentavos', e.precio_centavos))
                     FILTER (WHERE e.id_extra IS NOT NULL), '[]') AS extras
     FROM detalle_solicitud d
     JOIN opcion_paquete o ON o.id_opcion = d.id_menu
     JOIN paquete p ON p.id_paquete = o.id_paquete
     JOIN tipo_comida tc ON tc.id_tipo_comida=o.id_tipo_comida
     LEFT JOIN extra_solicitud e ON e.id_detalle = d.id_detalle
     LEFT JOIN opcion_paquete eo ON eo.id_opcion = e.id_extra
     WHERE d.id_solicitud = ANY($1::bigint[])
     GROUP BY d.id_detalle, d.id_solicitud, o.nombre, p.nombre, o.id_opcion, p.id_paquete, tc.codigo
     ORDER BY d.id_detalle`,
    [ids],
  );
  const mapa = new Map();
  for (const fila of rows) {
    const extras = (fila.extras ?? []).map(extra => ({
      id: extra.id,
      nombre: extra.nombre,
      precioCentavos: numero(extra.precioCentavos),
    }));
    const base = numero(fila.precio_base_centavos);
    const menu = numero(fila.precio_menu_centavos);
    const personas = Number(fila.personas);
    const totalCentavos = personas * (base + menu + extras.reduce((suma, extra) => suma + extra.precioCentavos, 0));
    const lista = mapa.get(String(fila.id_solicitud)) ?? [];
    lista.push({
      id: String(fila.id_detalle),
      productoId: fila.id_paquete,
      menuId: fila.id_opcion,
      tipoComida: fila.tipo_comida,
      extrasIds: extras.map(e=>e.id),
      paquete: fila.paquete,
      menu: fila.menu,
      personas,
      notas: fila.notas,
      precioBaseCentavos: base,
      precioMenuCentavos: menu,
      extras,
      totalCentavos,
    });
    mapa.set(String(fila.id_solicitud), lista);
  }
  return mapa;
}

const CAMPOS_PEDIDO = `
  s.xmin::text AS version, s.motivo, s.id_servicio, tc.codigo AS tipo_comida, s.limite_pago,
  COALESCE(s.contacto_pedido->>'nombre',c.nombre) AS cliente,
  COALESCE(s.contacto_pedido->>'empresa',c.empresa) AS empresa,
  COALESCE(s.contacto_pedido->>'correo',c.correo) AS correo,
  COALESCE(s.contacto_pedido->>'telefono',c.telefono) AS telefono,
  (SELECT cp.propuesta || jsonb_build_object('id',cp.id_cambio::text,'creadoEn',cp.creado_en)
     FROM cambio_pedido cp WHERE cp.id_solicitud=s.id_solicitud AND cp.estado='PENDIENTE') AS cambio_pendiente,
  (s.tipo='PEDIDO' AND s.estado NOT IN ('ENTREGADA','RECHAZADA','CANCELADA')
   AND s.inventario_descontado_en IS NULL
   AND (s.estado_pago IN ('PAGADO','SIMULADO') OR s.limite_pago IS NULL OR s.limite_pago>clock_timestamp())
   AND NOT EXISTS (SELECT 1 FROM detalle_factura df LEFT JOIN detalle_solicitud ds ON ds.id_detalle=df.id_detalle_solicitud
                    WHERE ds.id_solicitud=s.id_solicitud OR df.id_solicitud_entrega=s.id_solicitud)) AS editable`;

export async function listarSolicitudes(db, limite = 200, id = null) {
  const { rows } = await db.query(
    `${TOTALES}
     SELECT s.id_solicitud, s.tipo, s.estado, s.fecha_evento, s.hora_evento, s.personas,
            s.entrega, s.direccion, s.mensaje, s.estado_pago, s.metodo_pago, s.pagado_en, s.creado_en, t.total,
            ${CAMPOS_PEDIDO}
     FROM solicitud s
     JOIN cliente c ON c.id_cliente = s.id_cliente
     LEFT JOIN tipo_comida tc ON tc.id_tipo_comida=s.id_tipo_comida
     JOIN totales t ON t.id_solicitud = s.id_solicitud
     WHERE $2::bigint IS NULL OR s.id_solicitud=$2
     ORDER BY s.creado_en DESC, s.id_solicitud DESC
     LIMIT $1`,
    [limite,id],
  );
  const solicitudes = rows.map(mapearSolicitud);
  const lineas = await lineasDeSolicitudes(db, solicitudes.map(solicitud => solicitud.id));
  for (const solicitud of solicitudes) solicitud.lineas = lineas.get(solicitud.id) ?? [];
  return solicitudes;
}

export async function resumenSolicitudes(db) {
  const [{ rows: [conteos] }, { rows: estados }] = await Promise.all([
    db.query(
      `${TOTALES}
       SELECT
         (SELECT COUNT(*)::int FROM totales) AS solicitudes,
         (SELECT COUNT(*)::int FROM totales WHERE tipo = 'PEDIDO') AS pedidos,
         (SELECT COUNT(*)::int FROM totales WHERE tipo = 'COTIZACION') AS cotizaciones,
         (SELECT COUNT(*)::int FROM totales WHERE estado = 'NUEVA') AS nuevas,
         (SELECT COUNT(*)::int FROM totales WHERE estado IN ('CONFIRMADA','EN_PROCESO','ENTREGADA')) AS confirmadas,
         (SELECT COALESCE(SUM(total), 0) FROM totales WHERE estado IN ('CONFIRMADA','EN_PROCESO','ENTREGADA')) AS ingreso_confirmado,
         (SELECT COUNT(*)::int FROM cliente) AS clientes,
         (SELECT COALESCE(SUM(personas), 0)::int FROM detalle_solicitud) AS personas,
         (SELECT COUNT(*)::int FROM solicitud
           WHERE fecha_evento >= CURRENT_DATE AND estado NOT IN ('CANCELADA','RECHAZADA')) AS proximos`,
    ),
    db.query("SELECT estado, COUNT(*)::int AS cantidad FROM solicitud GROUP BY estado"),
  ]);
  const porEstado = ESTADOS.map(estado => ({
    estado,
    cantidad: Number(estados.find(fila => fila.estado === estado)?.cantidad ?? 0),
  }));
  return {
    solicitudes: Number(conteos.solicitudes),
    pedidos: Number(conteos.pedidos),
    cotizaciones: Number(conteos.cotizaciones),
    nuevas: Number(conteos.nuevas),
    confirmadas: Number(conteos.confirmadas),
    ingresoConfirmadoCentavos: numero(conteos.ingreso_confirmado),
    clientes: Number(conteos.clientes),
    personas: Number(conteos.personas),
    proximos: Number(conteos.proximos),
    porEstado,
  };
}

export async function listarClientes(db) {
  const { rows } = await db.query(
    `${TOTALES}
     SELECT * FROM (SELECT c.id_cliente::text AS id_cliente, c.nombre, c.empresa, c.correo, c.telefono, c.creado_en,
            COUNT(t.id_solicitud)::int AS solicitudes,
            COALESCE(SUM(t.total), 0) AS total,
            MAX(t.creado_en) AS ultima_solicitud
     FROM cliente c
     LEFT JOIN totales t ON t.id_cliente = c.id_cliente
     GROUP BY c.id_cliente
     UNION ALL
     SELECT 'usuario-' || u.id_usuario,u.nombre,NULL,u.correo,NULL,u.creado_en,0,0,NULL
     FROM usuario u
     WHERE EXISTS (SELECT 1 FROM usuario_rol ur JOIN rol r USING(id_rol)
                   WHERE ur.id_usuario=u.id_usuario AND r.codigo IN ('CLIENTE','USUARIO') AND r.activo=1)
       AND NOT EXISTS (SELECT 1 FROM cliente c WHERE c.id_usuario=u.id_usuario)
     ) directorio ORDER BY ultima_solicitud DESC NULLS LAST, creado_en DESC, id_cliente
     LIMIT 300`,
  );
  return rows.map(fila => ({
    id: String(fila.id_cliente),
    nombre: fila.nombre,
    empresa: fila.empresa,
    correo: fila.correo,
    telefono: fila.telefono,
    creadoEn: fila.creado_en,
    solicitudes: Number(fila.solicitudes),
    totalCentavos: numero(fila.total),
    ultimaSolicitud: fila.ultima_solicitud,
  }));
}

export async function solicitudesDeCliente(db, { idUsuario, correo }) {
  const { rows } = await db.query(
    `${TOTALES}
     SELECT s.id_solicitud, s.tipo, s.estado, s.fecha_evento, s.hora_evento, s.personas,
            s.entrega, s.direccion, s.mensaje, s.estado_pago, s.metodo_pago, s.pagado_en, s.creado_en, t.total,
            ${CAMPOS_PEDIDO}
     FROM solicitud s
     JOIN cliente c ON c.id_cliente = s.id_cliente
     LEFT JOIN tipo_comida tc ON tc.id_tipo_comida=s.id_tipo_comida
     JOIN totales t ON t.id_solicitud = s.id_solicitud
     WHERE c.id_usuario = $1
     ORDER BY s.creado_en DESC, s.id_solicitud DESC
     LIMIT 50`,
    [idUsuario ?? null],
  );
  const solicitudes=rows.map(mapearSolicitud);
  const lineas=await lineasDeSolicitudes(db,solicitudes.map(s=>s.id));
  for(const solicitud of solicitudes)solicitud.lineas=lineas.get(solicitud.id)??[];
  return solicitudes;
}

export async function cambiarEstadoSolicitud(db, id, estado, idUsuario) {
  const { rows } = await db.query(
    "UPDATE solicitud SET estado = $1, id_gestionado_por = $2 WHERE id_solicitud = $3 RETURNING id_solicitud, estado",
    [estado, idUsuario, id],
  );
  return rows[0] ?? null;
}

export async function pagarSolicitudCliente(db, id, idUsuario, metodo) {
  const efectivo = metodo === 'EFECTIVO';
  const campos = efectivo ? '' : `,
    pagado_en=CURRENT_TIMESTAMP(6), referencia_pago='SIMULADO-' || s.id_solicitud::text,
    estado=CASE WHEN s.estado='EN_PROCESO' THEN s.estado ELSE 'CONFIRMADA' END`;
  const {rows} = await db.query(`WITH elegido AS (
    UPDATE solicitud s SET estado_pago=$1, metodo_pago=$2 ${campos}
    FROM cliente c WHERE s.id_solicitud=$3 AND s.tipo='PEDIDO' AND s.id_cliente=c.id_cliente AND c.id_usuario=$4
      AND (s.limite_pago IS NULL OR s.limite_pago>clock_timestamp())
      AND s.estado NOT IN ('CANCELADA','RECHAZADA','ENTREGADA') AND s.estado_pago NOT IN ('PAGADO','SIMULADO')
      AND (NOT $5 OR s.metodo_pago IS DISTINCT FROM 'EFECTIVO')
      AND NOT EXISTS(SELECT 1 FROM cambio_pedido cp WHERE cp.id_solicitud=s.id_solicitud AND cp.estado='PENDIENTE')
    RETURNING s.id_solicitud,s.estado,s.estado_pago,s.metodo_pago,s.pagado_en
  ), aviso AS (
    INSERT INTO aviso_pedido(id_solicitud,mensaje)
    SELECT id_solicitud,'El cliente eligió efectivo. El pedido sigue pendiente de pago.' FROM elegido WHERE $5
  ), porciones AS (
    SELECT d.id_menu AS opcion,d.personas FROM elegido p JOIN detalle_solicitud d USING(id_solicitud) WHERE NOT $5
    UNION ALL SELECT e.id_extra,d.personas FROM elegido p JOIN detalle_solicitud d USING(id_solicitud) JOIN extra_solicitud e USING(id_detalle) WHERE NOT $5
  ), demanda AS (
    SELECT c.id_insumo,SUM(c.cantidad_por_persona*p.personas) AS necesario
    FROM porciones p JOIN composicion_opcion c ON c.id_opcion=p.opcion GROUP BY c.id_insumo
  ), faltas AS (
    SELECT i.nombre||' ('||trim_scale(d.necesario-disponible.cantidad)||' '||i.unidad_base||')' AS detalle
    FROM demanda d JOIN insumo i USING(id_insumo)
    CROSS JOIN LATERAL (SELECT COALESCE(SUM(CASE WHEN k.tipo IN ('ENTRADA','AJUSTE_E') THEN k.cantidad ELSE -k.cantidad END),0) AS cantidad
      FROM lote_insumo l JOIN kardex k USING(id_lote) WHERE l.id_insumo=i.id_insumo AND i.activo=1 AND l.bloqueado=0
      AND (l.fecha_vencimiento>=CURRENT_DATE OR (l.fecha_vencimiento IS NULL AND i.requiere_vencimiento=0))) disponible
    WHERE d.necesario>disponible.cantidad
    UNION SELECT o.nombre||' (receta pendiente)' FROM porciones p JOIN opcion_paquete o ON o.id_opcion=p.opcion
      WHERE o.composicion_lista=0 OR NOT EXISTS(SELECT 1 FROM composicion_opcion c WHERE c.id_opcion=o.id_opcion)
  ), alerta AS (
    INSERT INTO auditoria_admin(id_usuario,recurso,accion,clave)
      SELECT $4,'faltante_pedido','PAGO',jsonb_build_object('pedidoId',($3::bigint)::text,'faltantes',string_agg(detalle,', ' ORDER BY detalle))
      FROM faltas HAVING count(*)>0
  ) SELECT * FROM elegido`,[efectivo?'PENDIENTE_PAGO':'SIMULADO',metodo,id,idUsuario,efectivo]);
  return rows[0] ?? null;
}
