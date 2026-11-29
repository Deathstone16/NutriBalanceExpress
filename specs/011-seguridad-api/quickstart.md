# Verificación de seguridad inicial

Desde `backend/`, ejecutar `npm run typecheck` y `npm test` con una base `nutri_test` local y datos ficticios. Verificar compatibilidad con login, token CSRF, reservas públicas y rutas profesionales. Los casos nuevos comprueban revocación de rol durante una sesión y ausencia de cambios de datos en accesos denegados.

Probar métodos conocidos y desconocidos, cabeceras CSRF, acceso de sesión propia y el preflight declarado en la [matriz](contracts/acceso.md). La suite incluye dos consultorios ficticios y verifica el alcance de pacientes, citas, consultas, anamnesis y mediciones. Archivos privados y callbacks se verifican con sus tareas específicas.
