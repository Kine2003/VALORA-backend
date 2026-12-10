import { rutasGestion } from '../modulos/rutas.js';
import { autorizarRuta } from '../middleware/permisos.js';
import { resolverVersion } from "../middleware/version-api.js";
import { json, leerJson } from "../middleware/json.js";
import { recibirCotizacion, recibirPedido, validarPedido, validarCotizacion } from "../controladores/solicitudes.js";
import { cerrarSesion, consultarSesion, recibirLogin, recibirRegistro, renovarSesion } from "../controladores/autenticacion.js";
import {
  actualizarSolicitud,
  consultarClientes,
  consultarCuenta,
  consultarResumen,
  consultarSolicitudes,
  consultarCatalogoAdmin,
  crearProducto,
  editarProducto,
  eliminarProducto,
  pagarOrden,
} from "../controladores/admin.js";

const rutas = [
  [/^\/admin\/cocina\/compras\/(\d+)$/u,{metodo:'GET',soloAdmin:true,ejecutar:(api,_d,_p,_u,[id])=>api.consultarFacturaCompra(id)}],
  ['/equipo/ajustes-stock',{metodo:'POST',autenticado:true,capacidad:'compras',ejecutar:(api,d,_p,u)=>api.ajustarStock(d,u)}],
  ['/admin/cocina/ajustes-stock',{metodo:'POST',equipo:true,area:'inventario',ejecutar:(api,d,_p,u)=>api.ajustarStock(d,u)}],
  [/^\/cuenta\/ordenes\/(\d+)\/facturas$/u, {metodo:'GET', autenticado:true, ejecutar:(api,_d,_p,u,[id])=>api.facturasDelPedido(id,u)}],
  ['/admin/facturas-pedido', {metodo:'GET', autenticado:true, capacidad:'finanzas', ejecutar:(api,_d,p,u)=>api.listarFacturasPedido(new URL(p.url,'http://localhost').searchParams.get('pagina')??1,u)}],
  [/^\/admin\/facturas-pedido\/(\d+)\/anular$/u, {metodo:'POST', soloAdmin:true, ejecutar:(api,d,_p,u,[id])=>api.anularFacturaPedido(id,d,u)}],
  [/^\/admin\/facturas-pedido\/(\d+)$/u, {metodo:'PATCH', soloAdmin:true, ejecutar:(api,d,_p,u,[id])=>api.corregirFacturaPedido(id,d,u)}],
  [/^\/admin\/solicitudes\/(\d+)$/u, {metodo:"GET", soloAdmin:true, ejecutar:(api,_d,_p,_u,[id])=>api.solicitudesAdmin(id)}],
  [/^\/admin\/cotizaciones\/(\d+)$/u, { metodo:'PATCH', soloAdmin:true, ejecutar:(api,d,_p,u,[id])=>api.editarCotizacion(id,{...validarCotizacion(d),version:d.version},u) }],
  [/^\/admin\/ordenes\/(\d+)$/u, { metodo:'PATCH', soloAdmin:true, ejecutar:(api,d,_p,u,[id])=>api.cambiarPedido(id,{...validarPedido(d),version:d.version},u,true) }],
  [/^\/cuenta\/ordenes\/(\d+)\/cambios$/u, { metodo:'POST', autenticado:true, estado:201, ejecutar:(api,d,_p,u,[id])=>api.cambiarPedido(id,{...validarPedido(d),version:d.version},u,false) }],
  [/^\/admin\/ordenes\/(\d+)\/cambios\/(\d+)\/(aprobar|rechazar)$/u, { metodo:'POST', soloAdmin:true, ejecutar:(api,_d,_p,u,[id,cambio,decision])=>api.revisarCambio(id,cambio,decision==='aprobar',u) }],
  ['/cuenta/avisos', { metodo:'GET', autenticado:true, ejecutar:(api,_d,_p,u)=>api.avisos(u.id) }],
  ['/admin/avisos', { metodo:'GET', soloAdmin:true, ejecutar:(api,_d,_p,u)=>api.avisos(u.id,true) }],
  ['/admin/avisos/eventos', { metodo:'GET', soloAdmin:true, eventos:true, ejecutar:(api,_d,_p,_u,_k,respuesta)=>api.suscribirAvisos(respuesta) }],
  [/^\/admin\/avisos\/([ia])-([1-9]\d{0,17})\/registro$/u, { metodo:'GET', soloAdmin:true, ejecutar:(api,_d,_p,_u,[tipo,id])=>api.destinoAviso(tipo,id) }],
  ['/cuenta/avisos/leidos', { metodo:'POST', autenticado:true, ejecutar:(api,d,_p,u)=>api.marcarAvisosLeidos(u.id,d?.ids) }],
  ['/admin/avisos/leidos', { metodo:'POST', soloAdmin:true, ejecutar:(api,d,_p,u)=>api.marcarAvisosLeidos(u.id,d?.ids,true) }],
 [/^\/equipo\/solicitudes\/(\d+)$/u,{metodo:'PATCH',autenticado:true,ventas:true,ejecutar:actualizarSolicitud}],
 ['/equipo/panel',{metodo:'GET',autenticado:true,cargo:true,ejecutar:(api,_d,_p,u)=>api.panelEquipo(u)}],
 [/^\/equipo\/entregas\/(\d+)$/u,{metodo:'PATCH',autenticado:true,capacidad:'entregas',ejecutar:(api,d,_p,u,k)=>api.confirmarEntrega(k[0],d,u)}],
 ...['platos','recetas','compras','produccion','planificar'].map((recurso,i)=>['/equipo/'+recurso,{metodo:'POST',autenticado:true,capacidad:recurso,ejecutar:(api,d,_p,u)=>api[['crearPlato','guardarReceta','registrarCompra','registrarProduccion','planificarCocina'][i]](d,u)}]),
  ["/salud", { metodo: "GET", estado: 200, ejecutar: async api => {
    await api.salud();
    return { postgres: "conectado" };
  } }],
  ["/productos", { metodo: "GET", estado: 200, ejecutar: api => api.productos() }],
  ["/servicios", { metodo: "GET", estado: 200, ejecutar: api => api.servicios() }],
  ["/cotizaciones", { metodo: "POST", estado: 201, ejecutar: recibirCotizacion }],
  ["/pedidos", { metodo: "POST", estado: 201, autenticado: true, ejecutar: recibirPedido }],
  ["/auth/login", { metodo: "POST", estado: 200, ejecutar: recibirLogin }],
  ["/auth/registro", { metodo: "POST", estado: 201, ejecutar: recibirRegistro }],
  ["/auth/sesion", { metodo: "GET", estado: 200, ejecutar: consultarSesion }],
  ["/auth/logout", { metodo: "POST", estado: 200, ejecutar: cerrarSesion }],
  ["/auth/renovar", { metodo: "POST", estado: 200, ejecutar: renovarSesion }],
  ["/cuenta/solicitudes", { metodo: "GET", estado: 200, autenticado: true, ejecutar: consultarCuenta }],
  ["/admin/resumen", { metodo: "GET", estado: 200, equipo: true, area:'pedidos', ejecutar: consultarResumen }],
  ["/admin/solicitudes", { metodo: "GET", estado: 200, equipo: true, area:'pedidos', ejecutar: consultarSolicitudes }],
  [/^\/admin\/solicitudes\/(\d+)$/u, { metodo: "PATCH", estado: 200, equipo:true, area:'operaciones', ventas:true, ejecutar: actualizarSolicitud }],
  ["/admin/clientes", { metodo: "GET", estado: 200, soloAdmin: true, ejecutar: consultarClientes }],
  ["/admin/catalogo", { metodo: "GET", estado: 200, equipo: true, area:'cocina', ejecutar: consultarCatalogoAdmin }],
  ["/admin/catalogo", { metodo: "POST", estado: 201, equipo: true, area:'cocina', ejecutar: crearProducto }],
  [/^\/admin\/catalogo\/([a-z0-9-]+)$/u, { metodo: "PATCH", estado: 200, equipo: true, area:'cocina', ejecutar: editarProducto }],
  [/^\/admin\/catalogo\/([a-z0-9-]+)$/u, { metodo: "DELETE", estado: 200, equipo: true, area:'cocina', ejecutar: eliminarProducto }],
  [/^\/cuenta\/ordenes\/(\d+)\/pago$/u, { metodo: "POST", estado: 200, autenticado: true, ejecutar: pagarOrden }],
  ["/admin/gestion", { metodo: "GET", equipo: true, tablas: true, ejecutar: (api,_d,_p,u)=>api.metadatosGestion(u) }],
  ...rutasGestion,
  ['/admin/cocina',{metodo:'GET',equipo:true,area:'cocina',ejecutar:api=>api.consultarCocina()}],
  ['/admin/cocina/asignar-proveedor',{metodo:'POST',soloAdmin:true,ejecutar:(api,d)=>api.asignarProveedor(d)}],
  ['/admin/cocina/platos',{metodo:'POST',equipo:true,area:'cocina',estado:201,ejecutar:(api,d,_p,u)=>api.crearPlato(d,u)}],
  ...['recetas','compras','produccion','planificar'].map((recurso,i)=>['/admin/cocina/'+recurso,{metodo:'POST',equipo:true,area:i===0?'cocina':'inventario',ejecutar:(api,d,_p,u)=>api[['guardarReceta','registrarCompra','registrarProduccion','planificarCocina'][i]](d,u)}]),
];

function coincidir([ruta, definicion], solicitada) {
  if (typeof ruta === "string") return ruta === solicitada ? { definicion, parametros: [] } : null;
  const coincidencia = ruta.exec(solicitada);
  return coincidencia ? { definicion, parametros: coincidencia.slice(1) } : null;
}

export async function atenderApi(peticion, respuesta, ruta, api) {
  const version = resolverVersion(ruta);
  if (!version) return false;
  if (version.error) {
    json(respuesta, 404, { error: version.error });
    return true;
  }

  const candidatas = rutas.map(par => coincidir(par, version.recurso)).filter(Boolean);
  if (!candidatas.length) {
    json(respuesta, 404, { error: "Ruta no encontrada." });
    return true;
  }

  const elegida = candidatas.find(({ definicion }) => definicion.metodo === peticion.method);
  if (!elegida) {
    respuesta.setHeader("Allow", [...new Set(candidatas.map(({ definicion }) => definicion.metodo))].join(", "));
    json(respuesta, 405, { error: "Método no permitido para esta ruta." });
    return true;
  }

  const usuario = await autorizarRuta(elegida.definicion, peticion, api);
  const conCuerpo = ["POST","PATCH","DELETE"].includes(peticion.method);
  const sinCuerpo = elegida.definicion.cuerpoOpcional && !peticion.headers['transfer-encoding'] && !Number(peticion.headers['content-length']);
  const datos = conCuerpo && !sinCuerpo ? await leerJson(peticion) : undefined;
  if (elegida.definicion.eventos) {
    await elegida.definicion.ejecutar(api, datos, peticion, usuario, elegida.parametros, respuesta);
    return true;
  }
  const cuerpo = await elegida.definicion.ejecutar(api, datos, peticion, usuario, elegida.parametros,respuesta);
  json(respuesta, elegida.definicion.estado ?? 200, cuerpo);
  return true;
}
