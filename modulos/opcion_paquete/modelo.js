import { definirTabla } from '../modelo-tabla.js';

export default definirTabla({
  nombre: 'opcion_paquete',
  seccion: 'cocina',
  claves: ['id_opcion'],
  visibles: ['id_opcion', 'id_paquete', 'id_tipo_comida', 'codigo', 'tipo', 'nombre', 'precio_adicional_centavos', 'consume_inventario', 'composicion_lista', 'alergenos_declarados', 'activo', 'modo_precio', 'factor_venta', 'precio_manual_centavos'],
  editables: ['id_opcion', 'id_paquete', 'id_tipo_comida', 'codigo', 'tipo', 'nombre', 'precio_adicional_centavos', 'consume_inventario', 'alergenos_declarados', 'activo', 'modo_precio', 'factor_venta', 'precio_manual_centavos'],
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
    modo_precio: ['RECETA', 'MANUAL'],
  },
  bloqueo: 7250419,
});
