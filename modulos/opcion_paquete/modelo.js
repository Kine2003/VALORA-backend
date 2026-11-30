import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'opcion_paquete',
  seccion: 'cocina',
  claves: ['id_opcion'],
  visibles: ['id_opcion', 'id_paquete', 'id_tipo_comida', 'codigo', 'tipo', 'nombre', 'precio_adicional_centavos', 'consume_inventario', 'composicion_lista', 'alergenos_declarados', 'activo'],
  editables: ['id_opcion', 'id_paquete', 'id_tipo_comida', 'codigo', 'tipo', 'nombre', 'precio_adicional_centavos', 'consume_inventario', 'alergenos_declarados', 'activo'],
  alta: true,
  baja: 'desactivar',
  equipo: {
    NUTRICIONISTA: ['alergenos_declarados'],
    CHEF_SUPERVISOR: ['nombre', 'alergenos_declarados', 'activo'],
    GERENTE_NEGOCIOS: [],
    JEFE_OPERACIONES: [],
  },
  visiblesEquipo: ['nombre', 'tipo', 'activo'],
  opciones: {
    tipo: ['MENU', 'EXTRA'],
  },
  bloqueo: 7250419,
});
