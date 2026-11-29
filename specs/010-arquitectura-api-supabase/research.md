# Investigación · Conexión y contrato de API

- **Conexión.** Express es persistente. Supabase admite conexión directa y Supavisor de sesión en el puerto 5432 para redes IPv4. La aplicación tiene pools independientes para Prisma y las sesiones. Ambos usan la misma configuración de ejecución. [Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres)
- **TLS.** node-postgres interpreta `sslmode=verify-full` y `sslrootcert`. El motor de migraciones de la versión local de Prisma procesa `sslmode=require`, `sslaccept=strict` y `sslcert`. Se validan configuraciones por consumidor. [Conector de Prisma](https://github.com/prisma/prisma-engines/blob/d1b3f377ca835d73fd50954a5e22128b9ebdd6b8/quaint/src/connector/postgres/url.rs)
- **Automatización.** El launcher local migra y ejecuta seed. El agente actual de despliegue depende de un respaldo físico local. El perfil administrado comienza con ejecución explícita sobre una base ya migrada y una protección contra ejecutar el launcher local con esa configuración.
- **Contrato.** El OpenAPI del frontend es la referencia inicial. Se coteja con las rutas de Express y se completa con las operaciones de turnos añadidas a `main`.
