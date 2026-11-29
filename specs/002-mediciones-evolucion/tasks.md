# Tareas · Mediciones y evolución

[Spec](spec.md) · [Plan](plan.md) · [Modelo](data-model.md) · [Contrato](contracts/mediciones.md)

## Fases 1 y 2 · Preparación

- [x] T001 Resolver plan, diseño y contrato con Spec Kit.
- [x] T002 Incorporar `Medicion`, campos, restricciones y vínculo con `Consulta` según [modelo](data-model.md) en `backend/prisma/schema.prisma` y migraciones.

## Fase 3 · US1 · Controles estructurados

- [x] T003 [P] [US1] Agregar regresiones de registro, edición, asociación, límites y aislamiento en `backend/tests/integration/mediciones.test.ts`.
- [x] T004 [US1] Implementar registro, listado y edición de mediciones con IMC descriptivo en `backend/src/modules/mediciones/`.

## Fase 4 · US2 · Evolución

- [x] T005 [US2] Combinar controles nuevos y consultas previas con orden, rangos y diferencias, registrando regresiones en `backend/src/modules/mediciones/` y `backend/tests/integration/mediciones.test.ts`.
- [x] T006 [US2] Guardar e interpretar la observación profesional y consultar indicadores de 6 y 12 meses en `backend/src/modules/mediciones/`.

## Cierre y orden

- [x] T007 Actualizar app, inventario de rutas, OpenAPI y gateway. Ejecutar migraciones de ensayo, tipos, compilación y pruebas.

T003 puede avanzar con T002 y la base de consultorios de la spec 011. T004 y T005 se integran antes de T007. Las pruebas aisladas de T006 incluyen conflicto de versión, aislamiento y actividad mensual.

La primera entrega se comprobó con siete pruebas HTTP nuevas sobre PostgreSQL aislado. La suite cubre registro, edición concurrente, vínculos, cálculo, evolución e aislamiento. Las pruebas del gateway y la comparación de OpenAPI contra Express también pasaron.
