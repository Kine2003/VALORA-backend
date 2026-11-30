const rolesSeccion = { personas: [], cocina: ['CATALOGO', 'OPERACIONES'], pedidos: ['OPERACIONES', 'FINANZAS'], inventario: ['OPERACIONES'], finanzas: ['FINANZAS'] };

export function permiteSeccion(usuario, seccion) {
  return usuario?.roles?.includes('ADMINISTRADOR') || rolesSeccion[seccion]?.some(rol => usuario?.roles?.includes(rol)) || false;
}
