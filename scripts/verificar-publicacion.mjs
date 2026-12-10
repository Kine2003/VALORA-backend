import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// Las credenciales de equipo solo se envían al origen de producción de Válora.
const origen = "https://valora-api-9thl.onrender.com";
async function solicitar(ruta, { cookie, datos } = {}) {
  return fetch(origen + ruta, {
    method: datos ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(90000),
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(datos ? { Origin: origen, "Content-Type": "application/json" } : {})
    },
    ...(datos ? { body: JSON.stringify(datos) } : {})
  });
}

const portada = await solicitar("/");
assert.equal(portada.status, 200);
assert.match(portada.headers.get("content-security-policy") || "", /frame-ancestors 'none'/u);
const revision = portada.headers.get("x-valora-revision");
if (process.env.VALORA_REVISION_ESPERADA) assert.equal(revision, process.env.VALORA_REVISION_ESPERADA);
const modulo=(await portada.text()).match(/src="(assets\/app\/main-[A-Z0-9]+\.js)"/u);
assert.ok(modulo, "La página debe cargar el cliente React compilado");
assert.equal((await solicitar("/"+modulo[1])).status,200);
const paginaPedidos = await solicitar("/pedidos.html");
assert.equal(paginaPedidos.status, 200);
assert.match(await paginaPedidos.text(), /mis pedidos/iu);
const salud = await solicitar("/api/v1/salud");
assert.equal((await salud.json()).postgres, "conectado");
const servicios = await (await solicitar("/api/v1/servicios")).json();
const catalogo = await (await solicitar("/api/v1/productos")).json();
assert(Object.keys(servicios.servicios).length > 0);
assert(catalogo.productos.length > 0);
const platos = catalogo.productos.flatMap(p => p.ofertas.flatMap(o => [...o.menus, ...o.extras]));
assert(platos.some(p => p.receta?.ingredientes?.length), "Faltan ingredientes en el catálogo publicado");
console.log("Menús y complementos con composición:", platos.filter(p => p.receta?.ingredientes?.length).length, "de", platos.length);
assert.equal((await solicitar("/api/v1/cuenta/solicitudes")).status, 401);
assert.equal((await solicitar("/api/v1/cuenta/avisos")).status, 401);
console.log("Portada, CSP, PostgreSQL, catálogo y acceso de cliente comprobados. Revisión:", revision);

async function conSesion(correo, password, verificar) {
  const acceso = await solicitar("/api/v1/auth/login", { datos: { correo, password } });
  assert.equal(acceso.status, 200, "Acceso de cuenta de prueba");
  const cookies = acceso.headers.getSetCookie();
  assert.equal(cookies.length, 2);
  for (const valor of cookies) {
    assert.match(valor, /;\s*HttpOnly/iu);
    assert.match(valor, /;\s*Secure/iu);
  }
  const cookie = cookies.map(c => c.split(";")[0]).join("; ");
  try {
    const sesion = await solicitar("/api/v1/auth/sesion", { cookie });
    assert.equal(sesion.status, 200);
    await verificar(cookie, await sesion.json());
  } finally {
    assert.equal((await solicitar("/api/v1/auth/logout", { cookie, datos: {} })).status, 200);
  }
}

if (process.env.VALORA_ARCHIVO_EQUIPO) {
  const privado = await readFile(process.env.VALORA_ARCHIVO_EQUIPO, "utf8");
  const cuentas = [...privado.matchAll(/^Usuario: ([^\r\n]+)\r?\nContraseña: ([^\r\n]+)/gmu)];
  assert.equal(cuentas.length, 15, "Se requieren los 15 accesos del organigrama");
  const roles = new Set();
  for (const [, correo, password] of cuentas) {
    await conSesion(correo, password, async (cookie, usuario) => {
      assert.equal(usuario.roles.length, 1);
      roles.add(usuario.roles[0]);
      const panel = await solicitar("/api/v1/equipo/panel", { cookie });
      assert.equal(panel.status, 200, usuario.roles[0]);
      assert.ok(await panel.json());
      assert.equal((await solicitar("/api/v1/admin/clientes", { cookie })).status, 403);
    });
  }
  assert.equal(roles.size, 15);
  console.log("15 cargos distintos entraron en su panel y cerraron sesión.");
}

if (process.env.ADMIN_CORREO && process.env.ADMIN_PASSWORD) {
  await conSesion(process.env.ADMIN_CORREO, process.env.ADMIN_PASSWORD, async (cookie, usuario) => {
    assert(usuario.roles.includes("ADMINISTRADOR"));
    const avisos = await solicitar("/api/v1/admin/avisos", { cookie });
    assert.equal(avisos.status, 200);
    const bandeja = await avisos.json();
    assert(Array.isArray(bandeja.avisos));
    assert(Number.isInteger(bandeja.noLeidos));
    const facturas = await solicitar("/api/v1/admin/facturas-pedido?pagina=1", { cookie });
    assert.equal(facturas.status, 200);
    const listado = await facturas.json();
    assert(Array.isArray(listado.filas));
    for (const factura of listado.filas) {
      assert.ok(factura.numero && factura.pedidoId);
      assert(Array.isArray(factura.lineas));
    }
    console.log("Facturas de pedidos visibles en administración:", listado.total);
    const cocina = await solicitar("/api/v1/admin/cocina", { cookie });
    assert.equal(cocina.status, 200);
    const panel = await cocina.json();
    assert(panel.ingredientes.length > 0);
    console.log("Existencias de demostración:", panel.ingredientes.filter(i => i.nombre.includes("(demo)")).map(i => [i.nombre, i.stock, i.unidad]));
    assert(panel.proveedores.every(proveedor => Array.isArray(proveedor.insumos)));
    const clientes = await solicitar("/api/v1/admin/clientes", { cookie });
    assert.equal(clientes.status, 200);
    assert(Array.isArray((await clientes.json()).clientes));
    assert(Array.isArray(panel.facturasCompra));
    assert(Array.isArray(panel.estadisticas));
    const gestion = await solicitar("/api/v1/admin/gestion", { cookie });
    assert.equal(gestion.status, 200);
    const { secciones } = await gestion.json();
    const tablas = secciones.flatMap(s => s.tablas);
    assert.equal(tablas.length, 29);
    for (const { nombre } of tablas) {
      assert.equal((await solicitar("/api/v1/admin/tablas/" + nombre + "?pagina=1", { cookie })).status, 200, nombre);
    }
    console.log("Administrador, cinco secciones y 29 consultas de gestión comprobadas.");
  });
}
