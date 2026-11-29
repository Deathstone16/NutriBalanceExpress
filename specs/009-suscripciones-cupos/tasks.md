# Tareas · Suscripciones y cupos

[Spec](spec.md) · [Plan](plan.md) · [Contrato](contracts/facturacion.md)

- [x] T001 Resolver plan y contrato con Spec Kit.
- [x] T002 [US1] Exponer planes publicados y acceso efectivo con la capa comercial de la spec 012 en `backend/src/modules/comercial/`.
- [x] T003 [US1] Aplicar cupo y reactivación transaccionales en `backend/src/modules/pacientes/`.
- [ ] T004 [US2] Iniciar y conciliar suscripciones recurrentes, renovación y cambio de medio en `backend/src/modules/comercial/`.
- [ ] T005 [US2] Aplicar gracia, permisos y continuidad pública ante mora con eventos del proveedor en `backend/src/modules/turnos/` y `backend/src/shared/middlewares/`.
- [ ] T006 Verificar con datos ficticios en `backend/tests/integration/`, documentar OpenAPI y probar la integración en la cuenta de pruebas del proveedor.

El catálogo, las licencias y el cupo se verificaron con pruebas HTTP y de concurrencia en PostgreSQL temporal. T004 a T006 conservan la contratación recurrente, la firma y conciliación de notificaciones, el cambio de medio de pago y la gracia por mora de Mercado Pago.
