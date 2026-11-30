import { transaccion } from '../../datos/postgres.js';
import { auditar } from '../auditoria_admin/modelo.js';
import { error } from '../validacion.js';
import { permiteSeccion } from '../permisos.js';

export async function cambiarFactura(pool,id,accion,usuario) {
  if(!permiteSeccion(usuario,'finanzas')&&!usuario?.roles?.includes('CONTADORA'))throw error('No tienes permiso de facturación.',403);
  if(!/^[1-9]\d{0,15}$/.test(String(id))||!['emitir','anular'].includes(accion))throw error('Operación de factura no válida.');
  return transaccion(pool,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(892032)');
    const {rows:[fila]}=await db.query('SELECT * FROM factura WHERE id_factura=$1 FOR UPDATE',[id]);
    if(!fila)throw error('Factura no encontrada.',404);
    if(accion==='emitir') {
      if(fila.estado!=='BORRADOR')throw error('Solo se emiten facturas en borrador.',409);
      const {rows:lineas}=await db.query('SELECT * FROM detalle_factura WHERE id_factura=$1 ORDER BY id_detalle_factura FOR UPDATE',[id]);
      if(!lineas.length)throw error('Agrega al menos una línea antes de emitir.',409);
      const referencias=lineas.map(l=>l.id_detalle_solicitud?'detalle:'+l.id_detalle_solicitud:'entrega:'+l.id_solicitud_entrega);
      if(new Set(referencias).size!==referencias.length)throw error('Una línea de pedido aparece repetida en esta factura.',409);
      const solicitudes=await db.query(`SELECT DISTINCT s.id_solicitud,s.estado,s.id_cliente FROM detalle_factura f
        LEFT JOIN detalle_solicitud d ON d.id_detalle=f.id_detalle_solicitud
        JOIN solicitud s ON s.id_solicitud=COALESCE(d.id_solicitud,f.id_solicitud_entrega)
        WHERE f.id_factura=$1`,[id]);
      if(solicitudes.rows.some(s=>String(s.id_cliente)!==String(fila.id_cliente)||['CANCELADA','RECHAZADA'].includes(s.estado)))throw error('Revisa el cliente y el estado de los pedidos facturados.',409);
      const {rows:[duplicado]}=await db.query(`SELECT EXISTS(SELECT 1 FROM detalle_factura a JOIN detalle_factura b ON
        (a.id_detalle_solicitud=b.id_detalle_solicitud OR a.id_solicitud_entrega=b.id_solicitud_entrega)
        JOIN factura f ON f.id_factura=b.id_factura WHERE a.id_factura=$1 AND b.id_factura<>$1 AND f.estado='EMITIDA') AS existe`,[id]);
      if(duplicado.existe)throw error('Una línea ya pertenece a otra factura emitida.',409);
    } else if(fila.estado!=='EMITIDA')throw error('Solo se anulan facturas emitidas.',409);
    await db.query('UPDATE factura SET estado=$2,id_emitido_por=$3 WHERE id_factura=$1',[id,accion==='emitir'?'EMITIDA':'ANULADA',usuario.id]);
    await auditar(db,usuario,'factura',accion.toUpperCase(),{id_factura:id});return {id,estado:accion==='emitir'?'EMITIDA':'ANULADA'};
  });
}
