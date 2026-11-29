# Tareas · Seguridad transversal de la API

[Spec](spec.md) · [Plan](plan.md) · [Modelo](data-model.md) · [Verificación](quickstart.md)

## Fases 1 y 2 · Preparación y base

- [x] T001 Resolver el plan y documentar el inventario de exposición en `specs/011-seguridad-api/contracts/acceso.md`.
- [x] T002 [P] Agregar regresiones de rol, sesión propia, denegación por defecto y CORS en `backend/tests/integration/seguridad-api.test.ts` o en los casos existentes de `backend/tests/integration/api.test.ts`.

## Fase 3 · US1 · Autorización por operación y titularidad

- [x] T003 [US1] Aplicar [PoliticaRuta.metodo, PoliticaRuta.patron y PoliticaRuta.acceso](data-model.md) al registro de operaciones existente en `backend/src/shared/middlewares/politica-rutas.ts` y `backend/src/app.ts`.
- [x] T004 [US1] Validar [Usuario.rol, Sesion.usuarioId y Sesion.venceEn](data-model.md) antes de los manejadores profesionales y retirar controles duplicados en `backend/src/modules/autenticacion/` y `backend/src/modules/turnos/turnos.rutas.ts`.
- [x] T005 [US1] Incorporar pertenencia al consultorio y verificar alcance de identificadores en `backend/prisma/`, repositorios de pacientes, consultas y turnos, y pruebas de dos consultorios ficticios.

## Fase 4 · US2 · Sesiones y abuso

- [x] T006 [US2] Confirmar CSRF, expiración y compatibilidad de solicitudes, confirmación y reenvío públicos mediante `backend/tests/integration/`.
- [ ] T007 [US2] Especificar y aplicar segundo factor, revocación y límites compartidos para múltiples instancias en `backend/src/modules/autenticacion/` y `backend/src/shared/middlewares/`.

## Fase 5 · US3 · Auditoría, exposición y módulos futuros

- [ ] T008 [US3] Persistir movimientos de auditoría sin contenido clínico en `backend/prisma/` y `backend/src/modules/`. Verificar acceso de operación y retención.
- [ ] T009 [US3] Integrar autenticidad de callbacks, descargas privadas y permisos de portal en las specs 004, 006 y 009 y verificar permisos de Supabase junto a la 010.

## Cierre y orden

- [x] T010 Ejecutar la suite local, tipos y build en `backend/`. Registrar el alcance probado en este archivo.

T002 precede a T003 y T004. T006 y T010 verifican la primera entrega. T005 define la entidad de pertenencia que usan las siguientes funciones clínicas. T007 a T009 continúan el plan en sucesivas entregas.

La primera entrega comprobó rol vigente, sesiones vencidas, revocación de rol, acceso de sesión propia, `HEAD`, CORS y CSRF. El segundo corte comprobó aislamiento entre dos consultorios en pacientes, agenda, consultas, anamnesis y mediciones. La 012 agrega TOTP administrativo, revocación por suspensión y auditoría de operaciones administrativas. La ficha clínica registra exportaciones y Cobranzas registra movimientos. T007 a T009 conservan los requisitos de límites compartidos, alcance de segundo factor profesional, retención, archivos y callbacks.
