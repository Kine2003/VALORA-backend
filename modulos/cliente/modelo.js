import { error } from '../validacion.js';
import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'cliente',
  seccion: 'personas',
  claves: ['id_cliente'],
  visibles: ['id_cliente', 'id_usuario', 'nombre', 'empresa', 'identificacion', 'correo', 'telefono', 'creado_en'],
  editables: ['nombre', 'empresa', 'identificacion', 'correo', 'telefono'],
  alta: true,
  baja: 'eliminar',
  bajaSoloAdmin: true,
  async antesDeGuardar({ db, fila, metodo }) {
    if (metodo !== 'DELETE') return;
    const refs=await db.query('SELECT 1 FROM solicitud WHERE id_cliente=$1 UNION ALL SELECT 1 FROM contrato WHERE id_cliente=$1 UNION ALL SELECT 1 FROM factura WHERE id_cliente=$1 LIMIT 1',[fila.id_cliente]);
    if (fila.id_usuario || refs.rowCount) throw error('El cliente tiene una cuenta o historial asociado. Puedes editar sus datos o desactivar su cuenta en Usuarios.',409);
  },
  equipo: {
    VENTAS_MARKETING: ['nombre', 'empresa', 'identificacion', 'correo', 'telefono'],
  },
  altasEquipo: ['VENTAS_MARKETING'],
});
