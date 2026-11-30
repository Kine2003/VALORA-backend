import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'compra',
  seccion: 'inventario',
  claves: ['id_compra'],
  visibles: ['id_compra', 'numero', 'id_proveedor', 'id_creado_por', 'fecha', 'fecha_entrega_prevista', 'estado', 'observaciones'],
  editables: ['observaciones', 'fecha_entrega_prevista'],
  alta: false,
  baja: 'anular',
  bajaSoloAdmin: true,
  async antesDeGuardar({ db, fila, metodo }) {
    if (metodo !== 'DELETE') return;
    const recibida=await db.query('SELECT 1 FROM recepcion_compra WHERE id_compra=$1 LIMIT 1',[fila.id_compra]);
    if (!['BORRADOR','EMITIDA'].includes(fila.estado) || recibida.rowCount) throw error('Solo puedes anular una compra pendiente de recepción. Para corregir existencias recibidas, registra un ajuste de stock.',409);
  },
});
