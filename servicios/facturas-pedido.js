import { transaccion } from '../datos/postgres.js';
import { facturasVisibles } from '../modulos/factura_pedido/modelo.js';
import { auditar } from '../modulos/auditoria_admin/modelo.js';
import { error, objeto, validarValor } from '../modulos/validacion.js';
import { permiteEquipo } from '../lib/equipo.js';

const esAdmin = usuario => usuario?.roles?.includes('ADMINISTRADOR') === true;
const camposCorreccion = { cliente:180, identificacion:30, correo:254, direccion:500, observaciones:1200 };

function presentar(fila) {
  return {
    id: String(fila.id_factura),
    numero: 'DEMO-' + fila.id_factura,
    pedidoId: String(fila.id_solicitud),
    estado: fila.estado,
    fechaEmision: fila.fecha_emision,
    metodoPago: fila.metodo_pago,
    cliente: fila.cliente,
    identificacion: fila.identificacion,
    correo: fila.correo,
    direccion: fila.direccion,
    moneda: 'USD',
    lineas: fila.lineas,
    totalCentavos: Number(fila.total_centavos),
    motivoAnulacion: fila.motivo_anulacion,
    observaciones: fila.observaciones,
  };
}

function validarId(id) {
  if (!/^[1-9]\d{0,18}$/.test(String(id)) || BigInt(id)>9223372036854775807n) throw error('Identificador no válido.');
}

export async function facturasDelPedido(db,id,usuario) {
  validarId(id);
  const rows = await facturasVisibles(db,id,usuario?.id,esAdmin(usuario));
  if (!rows.length) throw error('El pedido no está disponible.',404);
  return {facturas: rows.filter(f=>f.id_factura!==null).map(presentar)};
}

export async function listarFacturasPedido(db,pagina,usuario) {
  if (!esAdmin(usuario) && !permiteEquipo(usuario,'finanzas')) throw error('Se requiere acceso a facturación.',403);
  if (!/^[1-9]\d{0,8}$/.test(String(pagina))) throw error('El número de página no es válido.');
  const tamano=25;
  const {rows} = await db.query(`SELECT f.*, t.total FROM (SELECT COUNT(*)::int AS total FROM factura_pedido) t
    LEFT JOIN (SELECT * FROM factura_pedido ORDER BY id_factura DESC LIMIT $1 OFFSET $2) f ON true
    ORDER BY f.id_factura DESC`,[tamano,(Number(pagina)-1)*tamano]);
  return {filas:rows.filter(f=>f.id_factura!==null).map(presentar),total:rows[0].total,pagina:Number(pagina),tamano};
}

export async function anularFacturaPedido(pool,id,datos,usuario) {
  if (!esAdmin(usuario)) throw error('Se requiere una cuenta de administrador.',403);
  validarId(id);
  const motivo=validarValor({nombre:'motivo',tipo:'text',longitud:500,requerido:true},datos?.motivo);
  return transaccion(pool,async db=>{
    const {rows:[anterior]}=await db.query('SELECT * FROM factura_pedido WHERE id_factura=$1 FOR UPDATE',[id]);
    if (!anterior) throw error('Factura no encontrada.',404);
    if (anterior.estado==='ANULADA') return {factura:presentar(anterior)};
    const {rows:[fila]}=await db.query("UPDATE factura_pedido SET estado='ANULADA',motivo_anulacion=$2 WHERE id_factura=$1 RETURNING *",[id,motivo]);
    await auditar(db,usuario,'factura_pedido','ANULACION',{id:String(id),pedidoId:String(fila.id_solicitud),motivo});
    return {factura:presentar(fila)};
  });
}

export async function corregirFacturaPedido(pool,id,datos,usuario) {
  if (!esAdmin(usuario)) throw error('Se requiere una cuenta de administrador.',403);
  validarId(id);
  if (!objeto(datos)) throw error('Envía la corrección y su motivo.');
  const motivo=validarValor({nombre:'motivo',tipo:'text',longitud:500,requerido:true},datos.motivo);
  const cambios={};
  for (const [nombre,valor] of Object.entries(datos)) {
    if (nombre==='motivo') continue;
    if (!Object.hasOwn(camposCorreccion,nombre)) throw error('Este campo no admite correcciones.');
    cambios[nombre]=validarValor({nombre,tipo:'text',longitud:camposCorreccion[nombre],requerido:nombre==='cliente',nullable:nombre!=='cliente'},valor) || null;
  }
  if (!Object.keys(cambios).length) throw error('Selecciona al menos un dato de facturación para corregir.');
  return transaccion(pool,async db=>{
    const {rows:[anterior]}=await db.query('SELECT * FROM factura_pedido WHERE id_factura=$1 FOR UPDATE',[id]);
    if (!anterior) throw error('Factura no encontrada.',404);
    if (anterior.estado!=='EMITIDA') throw error('La factura anulada se conserva en el historial.',409);
    const columnas=Object.keys(cambios).filter(nombre=>anterior[nombre]!==cambios[nombre]);
    if (!columnas.length) return {factura:presentar(anterior)};
    const campos=columnas.map((nombre,i)=>nombre+'=$'+(i+2)).join(', ');
    const {rows:[fila]}=await db.query('UPDATE factura_pedido SET '+campos+' WHERE id_factura=$1 RETURNING *',
      [id,...columnas.map(nombre=>cambios[nombre])]);
    await auditar(db,usuario,'factura_pedido','CORRECCION',{
      id:String(id),motivo,anterior:Object.fromEntries(columnas.map(nombre=>[nombre,anterior[nombre]])),nuevo:cambios,
    });
    return {factura:presentar(fila)};
  });
}
