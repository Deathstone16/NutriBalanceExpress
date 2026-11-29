# Tareas · Administración y licencias

[Spec](spec.md) · [Plan](plan.md) · [Contrato](contracts/administracion.md)

- [x] T001 Resolver plan y contrato con Spec Kit.
- [x] T002 [US4] Implementar sesión administrativa con TOTP, bootstrap operativo, inventario explícito de acceso y pruebas en `backend/src/modules/autenticacion/` y `backend/src/modules/administracion/`.
- [x] T003 [US1] Crear consultorios, invitar o reenviar a profesionales, activar y suspender cuentas con auditoría desde `backend/src/modules/administracion/`.
- [x] T004 [US2] Emitir, consultar, prorrogar y revocar licencias con estado efectivo e idempotencia en `backend/src/modules/comercial/`.
- [x] T005 [US4] Publicar precios versionados y consultar catálogo y auditoría en `backend/src/modules/comercial/` y `backend/src/modules/administracion/`.
- [ ] T006 [US3] Conciliar suscripciones y cambios de modalidad con la spec 009 en `backend/src/modules/comercial/`.
- [x] T007 [US4] Implementar panel Next para cuentas, catálogo, licencias y consultas operativas en `frontend/app/admin/`.
- [x] T008 Verificar rutas activas, OpenAPI, gateway y pruebas aisladas. Registrar resultados en este archivo.

La suite de PostgreSQL temporal pasó con 123 pruebas del backend. La prueba administrativa cubrió TOTP de un solo uso, alta concurrente, dos profesionales por consultorio, activación, licencia y cupo compartido, auditoría y suspensión de sesiones. El contrato coincide con las 79 operaciones registradas en Express. El frontend pasó 26 pruebas y la comprobación de tipos del panel. Las acciones de suscripción y cambio de modalidad permanecen en T006.
