# Verificación · Preferencias

Usar solamente PostgreSQL temporal del runner de pruebas del backend. Nunca `DATABASE_URL` operativo. Compilar/generar Prisma no aplica migraciones.

1. Iniciar sesión con dos profesionales del mismo consultorio y una tercera de otro consultorio ficticio.
2. Leer configuración inicial, guardar dos franjas válidas con versión 0 y comprobar persistencia en otra sesión del mismo consultorio.
3. Enviar franjas superpuestas y comprobar 400, nombre/franjas anteriores intactos. Repetir edición con versión obsoleta y comprobar 409.
4. Editar perfil de cada profesional y verificar identidad, especialidad y matrículas independientes.
5. Desactivar bioimpedancia, verificar effective=false y guard 403 en mutaciones específicas; reactivar y comprobar conservación de mediciones.
6. Para una licencia ficticia sin permiso de mediciones, comprobar que enabled=true conserva granted=false/effective=false. No se cambia la licencia.
7. Verificar que consulta y edición de configuración desde el otro consultorio no revelan ni alteran los datos previos.

La implementación de agenda aún usa sus reglas originales; este corte verifica almacenamiento de preferencias, no aplicación de nuevas franjas en reservas. Avisos y foto siguen pendientes en tasks.md.

Validación ejecutada: `npm run typecheck` correcto con los modelos generados, y cuatro comprobaciones locales de esquemas (configuración válida, solapamiento rechazado, zona inválida rechazada y cambio de módulos vacío rechazado). El archivo de regresiones de integración está preparado; su ejecución requiere el runner temporal y no se usó la base del entorno.
