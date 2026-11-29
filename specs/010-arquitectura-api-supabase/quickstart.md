# Verificación de arquitectura y Supabase

Desde `backend/`, ejecutar `npm run db:generate`, `npm run typecheck` y `npm test` con PostgreSQL local y `TEST_DATABASE_URL` apuntando a una base de prueba local `nutri_test`. El perfil local debe conservar todos los flujos actuales.

Comprobar que el inventario de [OpenAPI](../../docs/api/openapi.json) coincide con las operaciones actuales de Express. Las pruebas de configuración usan conexiones ficticias y comprueban rechazo de transporte débil, pooler de transacción y configuración de migraciones incompleta.

La validación de Supabase usa un proyecto aislado y credenciales separadas. Ensayar migraciones, inicio de sesión, agenda, confirmación pendiente, reconciliación y restauración antes de cambiar el destino de producción. [Configuración](contracts/conexion.md)
