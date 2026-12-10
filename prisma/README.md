# PostgreSQL y Prisma

El esquema de Prisma describe las 32 tablas de Válora y sus relaciones. La ruta pública `GET /api/v1/servicios` usa `prisma.servicio.findMany` para consultar los servicios activos y ordenar lo que incluye cada uno. El adaptador `@prisma/adapter-pg` comparte el pool de la API. Las operaciones que necesitan bloqueos de filas, como el registro de compras y el descuento de inventario, usan transacciones de PostgreSQL.

## Instalar y cargar el catálogo

Desde `VALORA-backend`, con Node.js 24 o posterior y PostgreSQL 15 o posterior, ejecuta los siguientes comandos.

```sh
npm ci
npm run prisma:validate
npm run db:migrate
npm run db:seed
npm start
```

`npm ci` genera el cliente en `generated/prisma`. La semilla carga los servicios, paquetes, tipos de comida, menús y extras de `data/` dentro de una transacción. Se puede repetir y conserva los precios y las descripciones que el equipo haya editado. Para crear una cuenta de administración durante la carga inicial, configura `ADMIN_CORREO` y `ADMIN_PASSWORD`. Si omites ambos, se carga solo el catálogo y sus roles. Si el correo ya pertenece a una cuenta sin el rol de administrador, la transacción se cancela.

## Conexiones y permisos

`DATABASE_URL` identifica el rol con el que la API lee y escribe los datos de la aplicación. `MIGRATION_DATABASE_URL` identifica al propietario que crea y modifica las tablas en esa misma base y ejecuta la semilla. En una instalación local también puedes usar `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `MIGRATION_DB_USER` y `MIGRATION_DB_PASSWORD`. Las instalaciones que solo tienen una credencial la usan para ambos procesos.

El propietario necesita acceso al esquema `public` y permiso `TEMP` para comprobar bases heredadas. Al preparar una base nueva con roles separados, configura los permisos del rol de la API sobre las tablas y secuencias que usa. El script `scripts/permisos-locales.mjs` contiene los permisos de la instalación local, incluida la protección de los registros de auditoría. El migrador revoca al rol de la API el acceso directo a `_prisma_migrations` cuando el propietario y el usuario de ejecución son distintos.

Con `NODE_ENV=production`, tanto la API como Prisma Migrate verifican el certificado TLS. Para un servidor con CA privada, configura `DB_SSL_CA` con el certificado PEM. Guarda las credenciales en las variables privadas del servicio.

## Migraciones y adopción

La actualización del 30 de noviembre añade los costos unitarios y las tarifas editables de las recetas. Otra migración incorpora propuestas de cambio, avisos y la fecha límite de pago por pedido. El plazo se conserva nulo en los registros anteriores. La migración `20261203000000_avisos_en_vivo` añade triggers que publican cambios de pedidos, cocina e inventario mediante `NOTIFY`, sin incluir datos del aviso en el evento. Las operaciones con varios registros se realizan en una sola transacción. La carga inicial de recetas respeta las recetas que ya registró cocina.

El comando de compilación de Render ejecuta `npm ci && npm run frontend:build && npm run db:migrate`. En una instalación nueva, ejecuta también la semilla una vez para disponer del catálogo.

La primera migración reproduce el esquema PostgreSQL original y sus siete vistas. La segunda incorpora autenticación, gestión, cocina y cargos del equipo. La tercera permite guardar el estado `SIMULADO` sin cambiar los estados de pago anteriores. Los archivos SQL conservan las restricciones `CHECK`, las vistas y los índices parciales que utiliza la aplicación.

Si encuentra una instalación anterior sin historial de Prisma, el migrador reconstruye la primera versión en tablas temporales. Compara las columnas, sus tipos y valores predeterminados, las claves, las restricciones, los índices y las vistas con sus equivalentes en `public`. Acepta los objetos adicionales de las entregas posteriores. Al encontrar una diferencia en la estructura original, cancela el proceso e identifica el objeto para revisarlo. Si la comparación pasa, revierte las tablas temporales, registra la primera migración como aplicada y ejecuta las pendientes. Un bloqueo de PostgreSQL impide que dos compilaciones intenten adoptar la misma base al mismo tiempo.

Para comprobar el historial y las diferencias entre las tablas y los modelos, ejecuta estos comandos desde el backend.

```sh
npx prisma migrate status
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
```

Para cambiar el esquema, añade una migración a `prisma/migrations/` y actualiza `prisma/schema.prisma`. Los archivos de migraciones que ya se aplicaron forman parte del historial de cada base.
