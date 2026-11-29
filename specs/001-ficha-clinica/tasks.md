# Tareas · Ficha clínica ampliada

[Spec](spec.md) · [Plan](plan.md) · [Modelo](data-model.md) · [Contrato](contracts/historia.md)

## Fases 1 y 2 · Preparación

- [x] T001 Resolver plan, diseño y contrato con Spec Kit.
- [x] T002 Implementar pertenencia al consultorio para estas rutas y las operaciones previas en `backend/prisma/` y los módulos de pacientes, consultas y turnos. [Spec 011 T005](../011-seguridad-api/tasks.md)
- [x] T003 Agregar campos de Paciente y AntecedenteFamiliar conforme a [modelo](data-model.md) en `backend/prisma/schema.prisma` y migraciones.

## Fase 3 · US1 · Anamnesis y antecedentes

- [x] T004 [P] [US1] Agregar regresiones de historia previa, versión concurrente, familia y consultorio en `backend/tests/integration/historia-clinica.test.ts`.
- [x] T005 [US1] Implementar historia clínica y actualización versionada en `backend/src/modules/historia-clinica/`.
- [x] T006 [US1] Implementar alta, edición, listado y archivo de antecedentes familiares en `backend/src/modules/historia-clinica/`.

## Fase 4 · US2 · Notas y objetivos

- [x] T007 [US2] Agregar notas privadas y comprobaciones de acceso en `backend/src/modules/historia-clinica/`.
- [x] T008 [US2] Agregar ciclo de vida y visibilidad de objetivos de seguimiento y preparar su proyección del portal en `backend/src/modules/historia-clinica/`.

## Fase 5 · US3 · Exportación y verificación

- [x] T009 [US3] Exportar la ficha autorizada y registrar la acción desde `backend/src/modules/historia-clinica/`.
- [x] T010 Actualizar app, inventario de rutas, OpenAPI y gateway. Ejecutar migraciones de ensayo, tipos, compilación y pruebas.

T004 puede empezar en paralelo con T002 y T003. T005 y T006 siguen la validación del modelo. T007 a T009 verifican notas, objetivos y exportación en PostgreSQL aislado.

La primera entrega se comprobó con PostgreSQL aislado, cuatro pruebas HTTP nuevas y la suite completa del backend. El ensayo de actualización preservó los datos clínicos previos. OpenAPI y el gateway incluyen las rutas liberadas en esta entrega.
