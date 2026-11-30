# Módulos de PostgreSQL

El panel usa `GET /api/v1/admin/gestion` para conocer las tablas y acciones que puede mostrar a la persona conectada. Cada tabla de negocio tiene una carpeta con tres archivos. `modelo.js` declara la clave, las columnas visibles y editables, las operaciones permitidas y las reglas propias. `controlador.js` recibe la petición y `rutas.js` registra sus métodos HTTP. El panel del frontend usa `js/controladores/gestion.js` para consultar estas rutas y mostrar los formularios.

La colección `/api/v1/admin/tablas/{tabla}` admite GET con los parámetros `pagina` y `buscar`, y devuelve hasta 25 filas. POST recibe `{"valores":{...}}` y responde con 201 y la cabecera `Location`, que contiene la URL del registro creado.

En la URL de registro, cada campo de la clave ocupa un segmento en el orden que declara el modelo. Por ejemplo, `/api/v1/admin/tablas/proveedor/4` identifica al proveedor 4 y `/api/v1/admin/tablas/paquete_incluye/buffet-empresarial/2` identifica el segundo incluido de ese paquete. El cliente codifica cada valor con `encodeURIComponent`. GET devuelve `{"fila":{...}}`, PATCH recibe `{"valores":{...}}` y DELETE admite un cuerpo vacío o `{}`. Las escrituras requieren un origen autorizado y la cabecera `Content-Type: application/json`.

Un registro ausente devuelve 404. Un método no disponible para el recurso devuelve 405 con la cabecera `Allow`. Los clientes que envían la clave en el cuerpo de PATCH o DELETE pueden seguir usando la URL de colección.

[El registro de modelos](./index.js) y [el de rutas](./rutas.js) reúnen los módulos que utiliza la API. [El modelo compartido](./modelo-tabla.js) ejecuta las consultas con parámetros. El servicio de gestión comprueba los permisos antes de escribir y guarda la auditoría en la misma transacción que el cambio.

## Tablas del panel

Los métodos de esta lista corresponden al administrador. Los permisos del personal pueden reducir las columnas y acciones disponibles.

| Tabla | Métodos | Regla de negocio |
| --- | --- | --- |
| [usuario](./usuario/modelo.js) | GET, PATCH, DELETE | Cuenta en `/admin/usuarios`. La baja desactiva el acceso. |
| [cliente](./cliente/modelo.js) | GET, POST, PATCH | — |
| [rol](./rol/modelo.js) | GET, PATCH, DELETE | La baja desactiva el rol. Se conserva al último administrador activo. |
| [usuario_rol](./usuario_rol/modelo.js) | GET, POST, DELETE | La clave combina usuario y rol. Un cambio de rol se hace retirando o asignando la relación. |
| [sesion_usuario](./sesion_usuario/modelo.js) | GET | Revocación de la familia de sesión en `/admin/sesiones/{id}/revocar`. |
| [servicio](./servicio/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [servicio_incluye](./servicio_incluye/modelo.js) | GET, POST, PATCH, DELETE | La baja retira la relación. |
| [paquete](./paquete/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [paquete_incluye](./paquete_incluye/modelo.js) | GET, POST, PATCH, DELETE | La baja retira la relación. |
| [tipo_comida](./tipo_comida/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [paquete_tipo_comida](./paquete_tipo_comida/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [opcion_paquete](./opcion_paquete/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [composicion_opcion](./composicion_opcion/modelo.js) | GET | Cocina guarda la receta completa en una transacción. |
| [contrato](./contrato/modelo.js) | GET, POST, PATCH | — |
| [solicitud](./solicitud/modelo.js) | GET, PATCH | Los pedidos y cotizaciones se crean desde sus formularios. El cambio de estado tiene su propia ruta. |
| [servicio_contratado](./servicio_contratado/modelo.js) | GET, POST, PATCH, DELETE | El menú predeterminado debe estar activo. |
| [detalle_solicitud](./detalle_solicitud/modelo.js) | GET, PATCH | El pedido fija los precios. En gestión se pueden editar las notas. |
| [servicio_dia](./servicio_dia/modelo.js) | GET, POST, DELETE | La baja retira la relación. |
| [extra_solicitud](./extra_solicitud/modelo.js) | GET | El pedido guarda el complemento y su precio. |
| [proveedor](./proveedor/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [proveedor_insumo](./proveedor_insumo/modelo.js) | GET, POST, PATCH, DELETE | La baja desactiva el registro. |
| [compra](./compra/modelo.js) | GET, PATCH | La recepción registra la compra. Se permite corregir observaciones y fecha prevista. |
| [detalle_compra](./detalle_compra/modelo.js) | GET | La recepción registra cantidades y precios. |
| [recepcion_compra](./recepcion_compra/modelo.js) | GET | La operación de compra registra la recepción. |
| [insumo](./insumo/modelo.js) | GET, POST, PATCH, DELETE | La unidad se conserva desde que el ingrediente tiene lotes o recetas. |
| [lote_insumo](./lote_insumo/modelo.js) | GET, PATCH | Compras crea el lote. Gestión permite bloquearlo. |
| [kardex](./kardex/modelo.js) | GET | Las compras y la producción registran las entradas y salidas. |
| [factura](./factura/modelo.js) | GET, POST, PATCH | El alta abre un borrador. Emisión y anulación tienen rutas propias. |
| [detalle_factura](./detalle_factura/modelo.js) | GET, POST, PATCH, DELETE | Se pueden corregir o retirar líneas mientras la factura esté en borrador. |

## Facturas de pedidos pagados

Al registrar el pago, PostgreSQL emite una factura de demostración con número `DEMO-…`. Las líneas guardan el precio que aceptó el cliente por cada menú, los complementos y la entrega. Elegir efectivo deja el pedido pendiente. La migración genera también los comprobantes de los pedidos que ya figuraban como pagados.

El titular del pedido y el administrador pueden consultar `GET /api/v1/cuenta/ordenes/{id}/facturas`. El historial incluye la factura vigente y las anuladas. Si se aprueba un cambio de importe, la factura anterior se anula y el nuevo pago genera otro número. Si cambian los conceptos y se conserva el total, el pedido sigue pagado y el sistema reemplaza el comprobante en la misma transacción.

El administrador puede consultar `GET /api/v1/admin/facturas-pedido?pagina=1` y corregir los datos de una factura emitida con `PATCH /api/v1/admin/facturas-pedido/{id}`. Envía el motivo y los campos que deban cambiar. Se admiten `cliente`, `identificacion`, `correo`, `direccion` y `observaciones`.

```json
{"cliente":"Ana Paz","motivo":"La clienta solicitó corregir su apellido."}
```

La auditoría registra quién hizo la corrección, el motivo y los valores anteriores y nuevos. Para corregir cantidades o precios, usa el formulario de cambios del pedido.

## Permisos

`ADMINISTRADOR` gestiona las cinco secciones. `CATALOGO` gestiona cocina y catálogo. `OPERACIONES` también accede a pedidos e inventario. `FINANZAS` accede a pedidos y facturación. La cuenta de cliente `USUARIO` consulta sus propios pedidos desde `/cuenta/solicitudes`.

Cada modelo declara los campos disponibles para los cargos con acceso parcial. Por ejemplo, `HSE` consulta ingredientes y lotes, `NUTRICIONISTA` actualiza los alérgenos, `COMPRAS_LOGISTICA` administra proveedores e insumos y `CONTADORA` trabaja con borradores de factura. La autorización se comprueba de nuevo en cada petición. Los cargos y sus funciones se detallan en [Roles del equipo](../ROLES.md).

## Tablas internas

| Tabla | Uso |
| --- | --- |
| [auditoria_admin](./auditoria_admin/modelo.js) | Guarda quién hizo el cambio, la acción y la clave del registro. |
| [limite_autenticacion](./limite_autenticacion/modelo.js) | Cuenta los intentos de acceso por ventana de tiempo y retira las entradas vencidas. |
| [operacion_cocina](./operacion_cocina/modelo.js) | Conserva la referencia y el resultado de compras y producción para que un reintento no repita el movimiento. También registra platos y recetas. |

Estas tres tablas tienen modelos de uso interno. Solo se escriben desde sus operaciones de negocio. La API de tablas responde con 404 para sus nombres.

## Prueba con PostgreSQL

Desde la raíz del backend, `node scripts/gestion-db.test.mjs` abre un servidor local sobre la base `valora_operacion_pruebas`. Requiere la migración, el catálogo inicial y un archivo `.env` con las credenciales de esa base. La prueba comprueba el nombre antes de escribir. Inicia una sesión, recorre las 29 rutas, crea un proveedor por HTTP, lo edita, comprueba el resultado y verifica la baja y su auditoría. También edita y elimina un incluido con clave compuesta, consulta un plato cuyo identificador contiene barras, y verifica las restricciones de las facturas emitidas y la corrección de líneas en borrador.
