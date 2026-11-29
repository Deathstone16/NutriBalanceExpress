# Verificación · Administración

Ejecutar generación, tipos y pruebas contra PostgreSQL local temporal. Usar cuentas ficticias, un autenticador de prueba y el buzón en memoria. Verificar acceso administrativo, rechazo por rol, tokens de un solo uso, dos profesionales por consultorio, catálogo versionado, licencias y trazabilidad. El enlace de invitación se consume en la misma transacción con la cuenta.

Para habilitar el operador inicial, configurar `ADMIN_TOTP_EMAIL` y `ADMIN_TOTP_SECRET` en el entorno del servidor. Esta entrega permite un correo administrativo configurado por instancia. Vincular el secreto Base32 al autenticador con seis dígitos, SHA-1 y período de 30 segundos. Ejecutar `npm exec -- tsx scripts/crear-administrador.ts` desde `backend/` con `ADMIN_BOOTSTRAP_NAME` y `ADMIN_BOOTSTRAP_PASSWORD` en el entorno temporal del proceso. El operador ingresa en `/admin`.

Configurar `PUBLIC_WEB_ORIGIN` con el origen del frontend para que las invitaciones lleguen a `/activar-cuenta`. El desarrollo local sin SMTP usa el buzón local. Las pruebas automatizadas usan el buzón en memoria.
