# Válora Catering Empresarial

El cliente cotiza un servicio, arma un pedido por número de personas y consulta su avance. El personal trabaja con los mismos datos desde los paneles de ventas, compras, cocina, entregas y facturación. Render sirve la aplicación y la API bajo un mismo origen.

[Abrir Válora](https://valora-api-9thl.onrender.com/) · [Frontend](https://github.com/Kine2003/VALORA-frontend) · [Diagrama MVC en SVG](arquitectura.svg) · [Evaluación y pruebas](EVALUACION.md)

## Arranque local

Se necesitan Node.js 24 o superior, npm, Git y un servidor PostgreSQL. En una instalación nueva, crea la base vacía desde pgAdmin con un propietario dedicado. El backend admite una segunda cuenta con permisos de datos para la aplicación. En este equipo la base de trabajo se llama `valora` y la copia para pruebas, `valora_operacion_pruebas`.

1. Clona el backend y el frontend en carpetas hermanas con los nombres `VALORA-backend` y `VALORA-frontend`.
2. En el backend, crea el archivo privado `.env`. Para desarrollo usa `NODE_ENV=development`, `PORT=3001`, `APP_ORIGIN=http://127.0.0.1:3001` y `FRONTEND_DIR=../VALORA-frontend`. Pon la conexión de la aplicación en `DATABASE_URL` y la del propietario en `MIGRATION_DATABASE_URL`. También puedes usar `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `MIGRATION_DB_USER` y `MIGRATION_DB_PASSWORD`.
3. Genera una clave con `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` y guárdala en `JWT_SECRET`. Para crear la primera cuenta administrativa, configura `ADMIN_CORREO` y una `ADMIN_PASSWORD` privada.
4. Desde el backend ejecuta los comandos siguientes. En una instalación con cuentas y catálogo existentes, basta con instalar, migrar e iniciar.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm start
```

Abre [la aplicación local](http://127.0.0.1:3001/) y [la comprobación de PostgreSQL](http://127.0.0.1:3001/api/v1/salud). Login y escrituras deben salir del mismo origen configurado, incluido el puerto.

## Arquitectura

| Ruta | Responsabilidad |
| --- | --- |
| `servidor.js` | Conecta PostgreSQL, Prisma, servicios y servidor HTTP. |
| `rutas/`, `controladores/`, `middleware/` | Selección de recurso y versión, contrato HTTP, autenticación, origen y lectura de JSON. |
| `modulos/` | Un módulo por tabla. Las rutas de negocio entran por su controlador y delegan al modelo. Los recursos internos tienen operaciones restringidas. |
| `servicios/` | Reglas que cruzan tablas, como guardar un pedido, recibir una compra, producir porciones o emitir una factura. |
| `modelos/`, `repositorios/`, `datos/` | Acceso a datos, consultas parametrizadas, transacciones y cliente Prisma. |
| `prisma/`, `sembrar.js` | Modelo relacional, historial de migraciones y carga inicial del catálogo. |

El catálogo de servicios se consulta con Prisma Client. Cocina, gestión y otros flujos que necesitan bloqueo de filas o consultas entre varias tablas usan también SQL parametrizado con PostgreSQL. El migrador comprueba la estructura antes de adoptar una instalación anterior. En una base vacía aplica el historial completo. La semilla conserva las cuentas existentes y se puede repetir.

## API v1

| Operación | Ruta y contrato |
| --- | --- |
| Comprobar servicio y consultar catálogo | `GET /api/v1/salud`, `/api/v1/servicios`, `/api/v1/productos` |
| Registro y acceso | `POST /api/v1/auth/registro` o `/api/v1/auth/login`. El login recibe `{"correo":"…","password":"…"}` y entrega cookies de sesión. |
| Consultar o cerrar sesión | `GET /api/v1/auth/sesion`; `POST /api/v1/auth/renovar` o `/api/v1/auth/logout`. |
| Cotizar y pedir | `POST /api/v1/cotizaciones`, `POST /api/v1/pedidos`. Un pedido requiere sesión. El servidor calcula el importe con su catálogo. |
| Ver pedidos propios y simular pago | `GET /api/v1/cuenta/solicitudes`, `POST /api/v1/cuenta/ordenes/:id/pago` |
| Consultar o modificar una tabla | `GET /api/v1/admin/gestion` devuelve las tablas, campos y acciones del usuario. GET y POST operan en la colección `/api/v1/admin/tablas/:tabla`. GET, PATCH y DELETE identifican el registro por los segmentos de su clave. Ejemplos y métodos permitidos en la [matriz de módulos](modulos/README.md). |
| Cocinar y abastecer | `GET /api/v1/admin/cocina`; `POST /api/v1/admin/cocina/platos`, `recetas`, `compras`, `planificar` y `produccion`. |
| Trabajar por cargo | `GET /api/v1/equipo/panel` entrega la jornada y las acciones del cargo. La API verifica el permiso cuando se ejecuta cada acción. |
| Facturar | `POST /api/v1/admin/facturas/:id/emitir` y `/anular` comprueban el estado del documento. |

Las escrituras usan JSON y el encabezado `Origin` configurado. El acceso JWT dura 15 minutos. Las cookies HttpOnly protegen ambos tokens y son Secure en producción. El servidor rota el token de renovación y revoca la familia de sesión cuando corresponde. Consulta los [permisos por cargo](ROLES.md) y la [revisión de seguridad](SEGURIDAD.md).

## Reglas para la demostración

Los pedidos tienen un nombre de evento. Sus avisos guardan los cambios y el estado de lectura por usuario. El cliente consulta sus avisos en `GET /api/v1/cuenta/avisos` y puede marcarlos como leídos. El administrador dispone de una bandeja de operación con la fecha, las personas, el importe y el estado del servicio. El panel administrativo consulta `GET /api/v1/admin/avisos` y abre `GET /api/v1/admin/avisos/eventos` como un flujo SSE autenticado; PostgreSQL avisa de nuevos pedidos y movimientos de inventario, y el panel actualiza la bandeja sin recargar la página.

Al confirmar un pago, PostgreSQL genera una factura de demostración con las líneas e importes del pedido. El titular puede consultarla en `GET /api/v1/cuenta/ordenes/:id/facturas`. El registro administrativo se consulta en `GET /api/v1/admin/facturas-pedido`; las correcciones de datos de facturación requieren un motivo. Si se revierte el pago, se conserva el comprobante anulado. El importe se origina en los datos del pedido pagado.

**Mis órdenes** conserva la selección que el cliente está armando. **Mis pedidos** muestra lo que ya registró y permite solicitar cambios. El administrador revisa las propuestas desde las notificaciones. Hasta que las aprueba, se conservan los datos del pedido aceptado. Los avisos de pedidos y de inventario se pueden consultar por separado.

Los pedidos nuevos se pagan hasta el final del día que cae quince días antes del evento, en hora de Ecuador continental. Por ejemplo, para un evento el 30 de noviembre, el último día de pago es el 15 de noviembre. Si el pedido sigue pendiente al vencer el plazo, el backend guarda la cancelación en PostgreSQL. Elegir efectivo deja el importe pendiente. La política se aplica desde la actualización y conserva los pedidos históricos. GitHub Actions llama al servicio a las 00:07 de Ecuador para que pueda reconciliar vencimientos si Render está suspendido. La ejecución programada puede retrasarse.

El menú se carga con recetas y costos iniciales de referencia. En cocina se pueden modificar ingredientes, cantidades por porción y costos unitarios. En modo receta, el precio parte de la suma de cada cantidad multiplicada por su costo unitario y aplica el factor de venta del plato. En modo manual se usa el precio que establece el administrador. Un cambio de catálogo afecta a nuevas selecciones. Los detalles guardados con cada pedido conservan los importes aceptados.

Una receta expresa ingredientes por porción en gramos, mililitros o unidades. Por ejemplo, registra un kilo de arroz como 1000 g. Si dos platos comparten arroz, la planificación conjunta calcula el consumo de ambos antes de registrar producción. La compra recibe lotes y la producción descuenta existencias por vencimiento en una transacción. Los platos del catálogo necesitan cantidades reales para calcular su capacidad.

El checkout es una simulación. Tarjeta y transferencia dejan el estado de pago en `SIMULADO`. Efectivo deja el cobro pendiente. El estado de preparación del pedido y el estado de pago son independientes. La aplicación no procesa dinero ni emite comprobantes electrónicos del SRI.

## Pruebas

Usa `npm run validate`, `npm run prisma:validate` y `npm test` para validar código, esquema y contratos. Las pruebas de integración requieren una base local llamada `valora_operacion_pruebas`, migrada y sembrada, con credenciales en `DB_USER` y `DB_PASSWORD`. Si la cuenta de aplicación no puede borrar auditorías, configura también `MIGRATION_DB_USER` y `MIGRATION_DB_PASSWORD` para que la prueba de avisos retire sus registros temporales. Ejecuta `npm run test:db` y `node scripts/cliente-db.test.mjs`. La prueba de cocina con existencias reales se activa con `COCINA_TEST_DATABASE_URL` apuntando a esa copia y `node --test scripts/cocina.test.mjs`. GitHub Actions prepara PostgreSQL desde cero para validar el procedimiento. La [guía de Prisma](prisma/README.md) detalla la adopción y la semilla.

Después de publicar, `node scripts/verificar-publicacion.mjs` comprueba la web y la API pública. La variable opcional `VALORA_REVISION_ESPERADA` permite exigir un commit concreto. Para verificar el personal, indica en `VALORA_ARCHIVO_EQUIPO` la ruta del archivo privado del propietario. Las cuentas de prueba entran y cierran sesión sin modificar pedidos o inventario. El script comprueba también las 29 tablas cuando recibe las credenciales del administrador en el entorno.

## Despliegue en Render

El servicio sigue la rama `main` del backend. Publica primero el commit del frontend y guarda su SHA completo en `frontend-revision.txt`. Cada build descarga esa revisión. Así una corrección de interfaz y su API pueden salir juntas aunque vivan en repositorios distintos.

| Configuración | Valor |
| --- | --- |
| Build | `npm ci && npm run frontend:build && npm run db:migrate` |
| Inicio | `npm start` |
| Verificación | `/api/v1/salud` |
| Aplicación | `NODE_ENV=production`, `FRONTEND_DIR=./public`, `APP_ORIGIN` igual a la URL HTTPS del servicio |
| Secretos | `DATABASE_URL` para la API, `MIGRATION_DATABASE_URL` para el propietario y `JWT_SECRET` para firmar tokens |

La conexión PostgreSQL verifica el certificado. Configura el hostname completo con certificado válido para ambas URLs. Si usas una autoridad certificadora propia, indícala en `DB_SSL_CA`. Tras el despliegue, la cabecera `X-Valora-Revision` identifica el commit del backend que atiende la petición. [Conexiones PostgreSQL en Render](https://render.com/docs/postgresql-creating-connecting)
