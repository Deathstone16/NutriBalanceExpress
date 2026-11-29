# Tareas · Arquitectura de API y Supabase

[Spec](spec.md) · [Plan](plan.md) · [Modelo](data-model.md) · [Verificación](quickstart.md)

## Fases 1 y 2 · Preparación y base

- [x] T001 Inicializar el plan con Spec Kit y definir el contrato de conexión en `specs/010-arquitectura-api-supabase/contracts/conexion.md`.
- [x] T002 [P] Probar el contrato REST y su cobertura de rutas en `backend/tests/unit/contrato-api.test.ts`.
- [x] T003 [P] Probar perfiles PostgreSQL, separación de URL, validación TLS y protección de herramientas locales en `backend/tests/unit/configuracion-database.test.ts`.

## Fase 3 · US1 · Formalizar el contrato

- [x] T004 [US1] Publicar y contrastar OpenAPI 3.0.3 de la API vigente en `docs/api/openapi.json`.

## Fase 4 · US2 · Habilitar el destino y ensayar la migración

- [x] T005 [US2] Validar las URL de [ConexionAplicacion.url y ConexionMigracion.url](data-model.md) según su consumidor en `backend/src/config/`, `backend/prisma.config.ts` y `backend/.env.example`.
- [x] T006 [US2] Impedir migración o seed de Supabase desde herramientas de preparación local y aislar las pruebas destructivas de credenciales heredadas en `backend/scripts/arrancar.ts`, `backend/scripts/preparar-local.ts`, `backend/scripts/ejecutar-pruebas.ts` y `backend/prisma/seed.ts`.
- [ ] T007 [US2] Preparar roles de aplicación y migración, ensayar el traslado de datos ficticios, comprobar integridad y probar la API contra un proyecto Supabase aislado. Registrar resultados en `specs/010-arquitectura-api-supabase/quickstart.md`.

## Fase 5 · US3 · Recuperación y corte

- [ ] T008 [US3] Adaptar la operación de respaldo y el despliegue para la base remota en `backend/scripts/deployment-agent.mjs` y `docs/despliegue-automatico.md`. Definir comprobación de disponibilidad y falla sanitizada en `backend/src/app.ts`.
- [ ] T009 [US3] Ensayar restauración, reversión y conciliación posterior a escrituras en el destino. Registrar tiempos y evidencias en `specs/010-arquitectura-api-supabase/quickstart.md`.

## Cierre y orden

- [x] T010 Verificar generación, tipos, build y suite local en `backend/`. Actualizar el estado de la primera entrega en este archivo.

T002 → T004 y T003 → T005 → T006 pueden avanzar en paralelo. T007 requiere el entorno Supabase y la preparación local. T008 y T009 se completan antes del corte, junto con los controles de la spec 011. La primera entrega comprende T002 a T006 y T010.

La entrega local quedó verificada con generación Prisma, chequeo de tipos, compilación y 84 pruebas sobre PostgreSQL temporal. Se comprobó el rechazo de setup, launcher y seed locales para el perfil administrado. T007 a T009 quedan abiertos para el entorno Supabase, respaldo y corte.
