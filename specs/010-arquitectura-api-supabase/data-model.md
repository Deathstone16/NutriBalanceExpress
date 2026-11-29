# Modelo operativo de persistencia

- **ConexionAplicacion.url** usa un rol con los permisos de la API y su almacén de sesiones. Para Supabase usa TLS con validación de certificado y nombre.
- **ConexionMigracion.url** usa el rol de migración, se entrega solo al proceso de migración y tiene parámetros TLS de Prisma. El perfil administrado requiere una URL explícita para migrar.
- **RegistroMigracion** conserva migraciones de Prisma y conciliación de identificadores, vínculos, estados y fechas del dominio.
- **Corte** tiene un destino de escritura por vez y un punto de respaldo anterior al traslado. Corroborar el estado de solicitudes pendientes y emitir sesiones nuevas al cambiar de base.
