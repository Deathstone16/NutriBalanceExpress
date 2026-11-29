# Configuración de base de datos

| Variable | Contrato |
| --- | --- |
| `DATABASE_PROFILE` | `local` por defecto, `supabase` para la aplicación administrada. |
| `DATABASE_URL` | URL PostgreSQL de ejecución. En Supabase, directa o Supavisor de sesión en el puerto 5432, con `sslmode=verify-full&sslrootcert=...`. |
| `DATABASE_MIGRATION_URL` | URL y credencial separada para migrar Supabase, con `sslmode=require&sslaccept=strict&sslcert=...`. En el perfil local se usa la URL local habitual como alternativa. |

Las pruebas destructivas conservan su restricción a `nutri_test` de loopback, incluso si el proceso heredó variables de despliegue. La aplicación puede arrancar con el rol de ejecución una vez migrado el esquema. La ruta y la contraseña de ejemplo deben ser ficticias.
