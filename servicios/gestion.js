import { accesoTablaEquipo, ROLES_EQUIPO } from '../lib/equipo.js';
import { transaccion } from '../datos/postgres.js';
import { productos } from '../modelos/catalogo.js';
import { validarProductos } from '../lib/cart.js';
import { modelos } from '../modulos/index.js';
import { error, objeto, validarValor } from '../modulos/validacion.js';
import { auditar } from '../modulos/auditoria_admin/modelo.js';

import { permiteSeccion } from '../modulos/permisos.js';
export { validarValor, auditar, permiteSeccion };
export { crearCuentaAdmin } from '../modulos/usuario/servicio.js';
export { revocarSesionAdmin } from '../modulos/sesion_usuario/servicio.js';
export { cambiarFactura } from '../modulos/factura/servicio.js';

const secciones = {
  "personas": "Personas y acceso",
  "cocina": "Cocina y catálogo",
  "pedidos": "Pedidos y contratos",
  "inventario": "Inventario y compras",
  "finanzas": "Facturación"
};
const cache = new WeakMap();

function obtenerModelo(tabla) {
  const modelo = modelos.get(tabla);
  if (!modelo) throw error('Tabla no disponible.', 404);
  return modelo;
}

function acceso(modelo, usuario) {
  const completo = permiteSeccion(usuario, modelo.seccion);
  const editables = completo ? modelo.editables : accesoTablaEquipo(usuario, modelo.nombre);
  if (!editables) return null;
  const permiteCargo = permisos => permisos?.some(rol => usuario.roles.includes(rol)) || false;
  return {
    editables,
    visibles: completo ? modelo.visibles : [...modelo.claves, ...editables, ...(modelo.visiblesEquipo || [])],
    crear: modelo.alta && (completo || permiteCargo(modelo.altasEquipo)),
    editar: editables.some(c => !modelo.claves.includes(c)),
    eliminar: Boolean(modelo.baja) && (modelo.bajaSoloAdmin ? usuario.roles.includes('ADMINISTRADOR') : completo || permiteCargo(modelo.bajasEquipo)),
  };
}

async function camposTabla(pool, modelo, permisos) {
  if (!cache.has(pool)) {
    cache.set(pool, pool.query(`SELECT table_name,column_name,data_type,is_nullable,column_default,is_identity,
        character_maximum_length,numeric_scale FROM information_schema.columns
        WHERE table_schema='public' ORDER BY ordinal_position`).catch(fallo => {
      cache.delete(pool);
      throw fallo;
    }));
  }
  const { rows } = await cache.get(pool);
  return rows.filter(r => r.table_name === modelo.nombre && permisos.visibles.includes(r.column_name)).map(r => ({
    nombre: r.column_name, tipo: r.data_type, longitud: r.character_maximum_length, escala: r.numeric_scale,
    requerido: r.is_nullable === 'NO' && !r.column_default && r.is_identity !== 'YES',
    nullable: r.is_nullable === 'YES', editable: permisos.editables.includes(r.column_name),
    opciones: modelo.opciones?.[r.column_name] ?? [], identidad: r.is_identity === 'YES',
  }));
}

export async function metadatosGestion(pool, usuario) {
  const resultado = [];
  for (const [id, nombre] of Object.entries(secciones)) {
    const tablas = [];
    for (const modelo of modelos.values()) {
      if (modelo.seccion !== id) continue;
      const permisos = acceso(modelo, usuario);
      if (!permisos) continue;
      const { crear, editar, eliminar } = permisos;
      const campos = await camposTabla(pool, modelo, permisos);
      if (modelo.nombre === 'proveedor_insumo' && crear) {
        const referencias = {
          id_proveedor: 'SELECT id_proveedor AS id, razon_social AS nombre FROM proveedor WHERE activo=1 ORDER BY razon_social',
          id_insumo: 'SELECT id_insumo AS id, nombre FROM insumo WHERE activo=1 ORDER BY nombre',
        };
        for (const campo of campos.filter(c => referencias[c.nombre])) {
          campo.opciones = (await pool.query(referencias[campo.nombre])).rows;
          campo.referencia = true;
        }
      }
      const codigo = modelo.nombre === 'insumo' && campos.find(c => c.nombre === 'codigo');
      if (codigo) codigo.identidad = true;
      tablas.push({
        nombre: modelo.nombre, etiqueta: modelo.nombre.replaceAll('_', ' '), claves: modelo.claves,
        cambiarEstado: modelo.nombre === 'solicitud' && usuario.roles.some(r => ['VENTAS_MARKETING','JEFE_OPERACIONES','ADMINISTRADOR','OPERACIONES'].includes(r)),
        campos, crear, editar, eliminar,
        motivo: crear || editar || eliminar ? '' : 'Esta tabla es de consulta. Los cambios se registran desde la operación correspondiente.',
      });
    }
    if (tablas.length) resultado.push({ id, nombre, tablas });
  }
  const respuesta = { secciones: resultado };
  if (usuario.roles.includes('ADMINISTRADOR')) {
    respuesta.rolesDisponibles = [
      ...['USUARIO','CATALOGO','OPERACIONES','FINANZAS','ADMINISTRADOR'].map(codigo => ({ codigo, nombre: codigo })),
      ...ROLES_EQUIPO.map(({ codigo, nombre }) => ({ codigo, nombre })),
    ];
  }
  return respuesta;
}

export async function listarTabla(pool, tabla, parametros, usuario) {
  const modelo = obtenerModelo(tabla);
  const permisos = acceso(modelo, usuario);
  if (!permisos) throw error('No tienes permiso para esta tabla.', 403);
  const pagina = Number(parametros?.pagina ?? 1);
  if (!Number.isSafeInteger(pagina) || pagina < 1 || pagina > 100000) throw error('Página no válida.');
  const buscar = String(parametros?.buscar ?? '').trim();
  if (buscar.length > 100) throw error('La búsqueda admite hasta 100 caracteres.');
  const campos = await camposTabla(pool, modelo, permisos);
  return modelo.listar(pool, campos.map(c => c.nombre), pagina, buscar);
}

function validarClave(modelo, campos, clave) {
  if (!objeto(clave) || Object.keys(clave).length !== modelo.claves.length || modelo.claves.some(c => !Object.hasOwn(clave, c))) {
    throw error('Identificador incompleto.');
  }
  return modelo.claves.map(n => validarValor(campos.find(c => c.nombre === n), clave[n]));
}

export async function obtenerFilaTabla(pool, tabla, clave, usuario) {
  const modelo = obtenerModelo(tabla);
  const permisos = acceso(modelo, usuario);
  if (!permisos) throw error('No tienes permiso para esta tabla.', 403);
  const campos = await camposTabla(pool, modelo, permisos);
  const identificador = validarClave(modelo, campos, clave);
  const fila = await modelo.obtener(pool, identificador, campos.map(c => c.nombre));
  if (!fila) throw error('El registro ya no existe.', 404);
  return { fila };
}

async function protegerAdministrador(db) {
  // Orden global: cualquier modificación de acceso serializa la comprobación del último administrador.
  const {rows:[antes]}=await db.query(`SELECT COUNT(DISTINCT u.id_usuario)::int AS n FROM usuario u JOIN usuario_rol ur USING(id_usuario) JOIN rol r USING(id_rol) WHERE u.activo=1 AND r.activo=1 AND r.codigo='ADMINISTRADOR'`);
  if(!antes.n)throw error('No hay administrador activo; restaura el acceso antes de editar roles.',409);
  return async()=>{
    const {rows:[despues]}=await db.query(`SELECT COUNT(DISTINCT u.id_usuario)::int AS n FROM usuario u JOIN usuario_rol ur USING(id_usuario) JOIN rol r USING(id_rol) WHERE u.activo=1 AND r.activo=1 AND r.codigo='ADMINISTRADOR'`);
    if(!despues.n)throw error('Debes conservar al menos un administrador activo.',409);
  };
}

export async function modificarTabla(pool, tabla, metodo, datos, usuario) {
  const modelo = obtenerModelo(tabla);
  const permisos = acceso(modelo, usuario);
  if (!permisos) throw error('No tienes permiso para esta tabla.', 403);
  const operacion = { POST: 'crear', PATCH: 'editar', DELETE: 'eliminar' }[metodo];
  if (!['crear', 'editar', 'eliminar'].includes(operacion)) throw error('Operación no válida.', 405);
  if (!permisos[operacion]) throw error('No tienes permiso para esta operación.', 403);
  if (!objeto(datos)) throw error('Envía los datos del formulario.');
  const crear = metodo === 'POST';
  const borrar = metodo === 'DELETE';
  const campos = await camposTabla(pool, modelo, permisos);
  const entrada = borrar ? {} : datos.valores;
  if (!objeto(entrada) || Object.keys(entrada).length > 40) throw error('Envía los campos del formulario.');
  const valores = {};
  for (const [nombre, valor] of Object.entries(entrada)) {
    const campo = campos.find(c => c.nombre === nombre);
    if (!campo?.editable || (!crear && modelo.claves.includes(nombre))) throw error('No puedes editar el campo ' + nombre + '.');
    valores[nombre] = validarValor({ ...campo, login: tabla === 'usuario' }, valor);
  }
  if (!borrar && !Object.keys(valores).length) throw error('No hay cambios que guardar.');
  if (crear) {
    if (tabla === 'insumo' && !valores.codigo) valores.codigo = 'INS-' + crypto.randomUUID();
    const falta = campos.find(c => c.editable && c.requerido && !Object.hasOwn(valores, c.nombre));
    if (falta) throw error(falta.nombre + ' es obligatorio.');
  }
  const clave = crear ? {} : datos.clave;
  const identificador = crear ? [] : validarClave(modelo, campos, clave);
  const retorno = campos.map(c => c.nombre);
  return transaccion(pool, async db => {
    if (modelo.bloqueo) await db.query('SELECT pg_advisory_xact_lock($1)', [modelo.bloqueo]);
    const verificar = modelo.controlaAcceso && await protegerAdministrador(db);
    const fila = crear ? null : await modelo.bloquear(db, identificador);
    if (!crear && !fila) throw error('El registro ya no existe.', 404);
    await modelo.antesDeGuardar?.({ db, fila, valores, usuario, metodo });
    let guardada;
    if (crear) guardada = await modelo.crear(db, valores, retorno);
    else if (borrar) guardada = await modelo.eliminar(db, identificador, retorno);
    else guardada = await modelo.actualizar(db, identificador, valores, retorno);
    await modelo.despuesDeGuardar?.({db,fila,guardada});
    if (verificar) {
      await verificar();
      await db.query('UPDATE sesion_usuario SET revocada_en=NOW() WHERE revocada_en IS NULL');
    }
    if (modelo.seccion === 'cocina') {
      const catalogo = await productos(db);
      try { validarProductos(catalogo); }
      catch { throw error('Revisa los incluidos, ofertas, opciones, precios y límites del catálogo.', 409); }
    }
    await auditar(db, usuario, tabla, metodo, Object.fromEntries(modelo.claves.map(k => [k, guardada[k]])));
    return { fila: guardada };
  });
}
