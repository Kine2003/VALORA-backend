# Evaluación de Válora para la presentación

**29 de noviembre de 2026.** Esta es una autoevaluación técnica con la escala del curso. Cada criterio se puede demostrar desde la aplicación, los repositorios o las pruebas. La calificación definitiva corresponde al profesor.

| Criterio | Puntos | Qué mostrar |
| --- | ---: | --- |
| MVC en frontend | 8/10 | En [el frontend](https://github.com/Kine2003/VALORA-frontend), seguir el pago desde la vista del pedido hasta su controlador y el modelo de la API. Los modelos de carrito, catálogo y sesión tienen responsabilidades separadas. Parte de la coordinación del sitio y del panel aún depende de identificadores concretos del DOM. |
| MVC en backend | 10/10 | Seguir la ruta de un [proveedor](modulos/proveedor/) hasta el controlador y el modelo. El [middleware de permisos](middleware/permisos.js) comprueba la sesión y el rol. El servicio de gestión controla la transacción y la auditoría. |
| PostgreSQL y Prisma | 10/10 | [32 modelos](prisma/schema.prisma), tres migraciones, semilla repetible y consulta pública de servicios con Prisma Client. Se comprobó la instalación vacía, la adopción de una base existente y la coincidencia entre tablas y modelos. |
| API REST | 10/10 | Colecciones y registros bajo `/api/v1`. Crear un proveedor devuelve 201 y su URI en `Location`. Los registros con clave compuesta tienen URI propia. La API distingue recurso ausente, método incorrecto, conflicto, falta de sesión y falta de permiso. [Métodos por recurso](modulos/README.md) |
| Autenticación JWT | 10/10 | Comprobar firma, emisor, audiencia, vencimiento y sesión en base. Las pruebas cubren cierre de sesión, rotación simultánea y reutilización de la renovación. Las cookies de producción usan HttpOnly y Secure. [Pruebas de autenticación](pruebas/auth.test.mjs) |
| Autorización y roles | 10/10 | Cliente y administrador tienen accesos distintos. Los 15 cargos del organigrama reciben sus funciones y columnas permitidas desde el servidor. Se prueban propiedad del pedido, roles acumulados y rechazo de operaciones fuera del cargo. [Matriz por cargo](ROLES.md) |
| Seguridad básica | 10/10 | Validación de entrada, cuerpo JSON limitado, parámetros SQL, columnas autorizadas, contraseñas con scrypt, verificación de origen, rotación de sesiones y TLS. La auditoría de dependencias se ejecutó con el lockfile del proyecto. [Controles revisados](SEGURIDAD.md) · [OWASP Top 10](https://owasp.org/Top10/2025/) |
| Frontend y API | 10/10 | Mostrar catálogo, carrito, cuenta, historial y pago simulado. Seguir después el editor administrativo y el panel de un cargo. La interfaz gestiona carga, error, ausencia de resultados y sesión vencida. Las pruebas de pedidos contrastan los totales del servidor con PostgreSQL. |
| Accesibilidad | 8/10 | Recorrer el menú y los diálogos con teclado. Revisar etiquetas, mensajes de estado, orden del foco y diseño adaptable. Queda pendiente una evaluación con usuarios de lectores de pantalla. |
| Documentación | 10/10 | Ambos repositorios explican el arranque, MVC, las pruebas y Render. El backend incluye el [diagrama SVG](arquitectura.svg), la [guía Prisma](prisma/README.md) y los métodos disponibles en cada tabla. |

**Estimación total: 96/100.**

## Qué se comprobó

- **Instalación.** Se aplicaron las tres migraciones a una base vacía. Se ejecutó la semilla dos veces y se comprobó el esquema con Prisma. La comparación previa detectó correctamente una restricción ausente. La migración de la instalación local conservó los datos.
- **Cliente.** En una transacción de prueba se creó una cotización y tres pedidos. Se comprobaron el precio calculado por el servidor, la titularidad, el rechazo de un segundo pago electrónico y la conservación del estado en cocina. Efectivo quedó pendiente. Tarjeta y transferencia quedaron como simulaciones. [Prueba de pedidos](scripts/cliente-db.test.mjs)
- **Navegador.** En Edge con respuestas de API de prueba se personalizó un paquete, se añadió al carrito y se simuló un pago desde la cuenta. Se recorrieron los paneles de los 15 cargos y de cuatro perfiles administrativos. Se comprobó el retorno del foco al cerrar el menú con Escape y el ancho de los paneles a 320, 390, 768, 990 y 1024 px. El frontend pasó 20 pruebas automatizadas. Las escrituras reales en PostgreSQL se comprobaron por separado.
- **Administración.** Se consultaron las 29 colecciones y se hizo un ciclo de alta, consulta, cambio y baja de proveedor. Otro caso comprobó una relación con clave compuesta y baja física. Se verificaron la edición de líneas de factura en borrador, las restricciones de documentos emitidos y la auditoría. [Prueba de gestión](scripts/gestion-db.test.mjs)
- **Cocina y reparto.** La base de prueba recibió compras, calculó las porciones según el ingrediente limitante y descontó los lotes en producción. Se verificaron repetición de la compra, reversión de una operación fallida y planificación de platos que comparten ingredientes. Dos confirmaciones simultáneas produjeron una entrega y un registro de auditoría. [Cocina](scripts/cocina.test.mjs) · [Entregas](scripts/equipo-db.test.mjs)
- **Seguridad.** Las pruebas de API y PostgreSQL comprobaron permisos, autenticación y revocación; también cubrieron validación de cuerpo y origen. La comprobación pública permite contrastar el commit servido por Render y recorrer las consultas de los cargos sin crear pedidos o movimientos de almacén. [Verificación de la publicación](scripts/verificar-publicacion.mjs)

## Recorrido de cinco minutos

1. Entra como cliente, abre un paquete y cambia el número de personas. Añádelo al carrito y compara el importe con el pedido guardado en **Mis pedidos**.
2. Elige tarjeta o transferencia en el simulador. Muestra el estado de pago y el estado de preparación por separado.
3. Entra como chef, abre un plato y muestra las cantidades por porción. La capacidad se calcula para recetas completas. Para la demostración de compras y producción, usa la base de prueba con lotes y cantidades conocidos.
4. Entra como administrador, busca un proveedor y abre su registro. Contrasta esa pantalla con el panel de un conductor. En el editor, una baja lógica conserva el historial del proveedor.
5. Abre el esquema Prisma y el módulo de proveedor. Señala dónde se comprueba el permiso, dónde se valida el cambio, dónde se persiste y qué prueba comprueba su efecto.

Las pruebas cubren estos recorridos y las operaciones documentadas. Una puesta en servicio empresarial requiere completar las recetas con rendimientos reales, acordar objetivos de disponibilidad y ensayar la recuperación desde una copia de seguridad. Los cobros y la facturación fiscal siguen fuera del alcance de la demostración.
