import { modelos } from '../modulos/index.js';

// Cargos independientes de los roles heredados de administración.
export const ROLES_EQUIPO = [
  {
    "codigo": "GERENTE_NEGOCIOS",
    "nombre": "Gerente de negocios",
    "descripcion": "Supervisión del negocio",
    "permisos": [
      "catalogo",
      "pedidos",
      "ingredientes",
      "tablas"
    ]
  },
  {
    "codigo": "JEFE_OPERACIONES",
    "nombre": "Jefe de operaciones zonal",
    "descripcion": "Supervisión de la operación",
    "permisos": [
      "pedidos",
      "ingredientes",
      "planificar",
      "tablas"
    ]
  },
  {
    "codigo": "HSE",
    "nombre": "HSE",
    "descripcion": "Calidad y vencimientos",
    "permisos": [
      "ingredientes",
      "tablas"
    ]
  },
  {
    "codigo": "COMPRAS_LOGISTICA",
    "nombre": "Compras y logística",
    "descripcion": "Proveedores y existencias",
    "permisos": [
      "compras",
      "ingredientes",
      "tablas"
    ]
  },
  {
    "codigo": "VENTAS_MARKETING",
    "nombre": "Ventas y marketing",
    "descripcion": "Catálogo, clientes y solicitudes",
    "permisos": [
      "catalogo",
      "pedidos",
      "clientes",
      "tablas"
    ]
  },
  {
    "codigo": "CONTADORA",
    "nombre": "Contadora",
    "descripcion": "Facturación",
    "permisos": [
      "finanzas",
      "tablas"
    ]
  },
  {
    "codigo": "CHEF_SUPERVISOR",
    "nombre": "Chef supervisor",
    "descripcion": "Platos, recetas y producción",
    "permisos": [
      "platos",
      "recetas",
      "produccion",
      "planificar",
      "ingredientes",
      "tablas"
    ]
  },
  {
    "codigo": "NUTRICIONISTA",
    "nombre": "Nutricionista",
    "descripcion": "Recetas y alérgenos",
    "permisos": [
      "recetas",
      "ingredientes",
      "tablas"
    ]
  },
  {
    "codigo": "COCINERO",
    "nombre": "Cocinero",
    "descripcion": "Producción diaria",
    "permisos": [
      "produccion",
      "planificar",
      "ingredientes"
    ]
  },
  {
    "codigo": "PASTELERO",
    "nombre": "Pastelero",
    "descripcion": "Producción de pastelería",
    "permisos": [
      "produccion",
      "planificar",
      "ingredientes"
    ]
  },
  {
    "codigo": "AYUDANTE_BODEGA",
    "nombre": "Ayudante de bodega",
    "descripcion": "Recetas y existencias",
    "permisos": [
      "ingredientes"
    ]
  },
  {
    "codigo": "AYUDANTE_COCINA",
    "nombre": "Ayudante de cocina",
    "descripcion": "Recetas y existencias",
    "permisos": [
      "ingredientes"
    ]
  },
  {
    "codigo": "POSILLERO",
    "nombre": "Posillero",
    "descripcion": "Trabajo del día",
    "permisos": []
  },
  {
    "codigo": "LIMPIEZA",
    "nombre": "Limpieza",
    "descripcion": "Trabajo del día",
    "permisos": []
  },
  {
    "codigo": "CONDUCTOR",
    "nombre": "Conductor",
    "descripcion": "Entregas a domicilio",
    "permisos": [
      "entregas"
    ]
  }
];
export const esCargo = u => ROLES_EQUIPO.some(r=>u?.roles?.includes(r.codigo));
const CAPACIDADES_HEREDADAS={CATALOGO:['catalogo','platos','recetas','ingredientes','tablas'],OPERACIONES:['catalogo','platos','recetas','compras','produccion','planificar','ingredientes','pedidos','tablas'],FINANZAS:['finanzas','pedidos','tablas']};
export const permisosEquipo = u => [...new Set([...ROLES_EQUIPO.filter(r=>u?.roles?.includes(r.codigo)).flatMap(r=>r.permisos),...(u?.roles||[]).flatMap(r=>CAPACIDADES_HEREDADAS[r]||[])])];
export const permiteEquipo = (u,p) => u?.roles?.includes('ADMINISTRADOR') || permisosEquipo(u).includes(p);
export function accesoTablaEquipo(usuario, tabla) {
  const permisos = modelos.get(tabla)?.equipo;
  const campos = (usuario?.roles || []).filter(rol => permisos && Object.hasOwn(permisos, rol)).map(rol => permisos[rol]);
  return campos.length ? [...new Set(campos.flat())] : null;
}
