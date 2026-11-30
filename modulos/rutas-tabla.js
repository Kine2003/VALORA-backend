export function rutasTabla(modelo, controlador) {
  const coleccion = '/admin/tablas/' + modelo.nombre;
  const registro = new RegExp('^' + coleccion + '/'+ modelo.claves.map(() => '([^/]+)').join('/') + '$', 'u');
  const rutas = [];
  function registrar(ruta, metodo, estado, ejecutar, cuerpoOpcional = false) {
    rutas.push([ruta, { metodo, estado, equipo: true, tablas: true, ejecutar, cuerpoOpcional }]);
  }
  registrar(coleccion, 'GET', 200, controlador.listar);
  registrar(registro, 'GET', 200, controlador.obtener);
  if (modelo.alta) registrar(coleccion, 'POST', 201, controlador.crear);
  if (modelo.editables.some(c => !modelo.claves.includes(c))) {
    registrar(coleccion, 'PATCH', 200, controlador.editar);
    registrar(registro, 'PATCH', 200, controlador.editar);
  }
  if (modelo.baja) {
    registrar(coleccion, 'DELETE', 200, controlador.eliminar);
    registrar(registro, 'DELETE', 200, controlador.eliminar, true);
  }
  return rutas;
}
