# Plan de implementación · Seguridad transversal de la API

**Rama de trabajo** `codex/spec-kit-api-foundation` · **Fecha** 2026-11-28 · [Spec](spec.md)

## Summary

La primera entrega clasifica las operaciones existentes por acceso, aplica denegación por defecto y valida el rol profesional actual en cada operación clínica. Conserva el flujo público con CSRF. El aislamiento por consultorio, los controles de portal y la auditoría de dominio son entregas posteriores. [Investigación](research.md)

## Technical Context

Node.js 24, TypeScript, Express 5, PostgreSQL, Prisma y sesiones persistidas. El punto de control vive en Express detrás del gateway existente. Las pruebas usan Vitest, Supertest y registros ficticios en `nutri_test`.

## Constitution Check

La constitución instalada es una plantilla. Se mantienen la compatibilidad del contrato público, la protección de mutaciones y el uso de datos ficticios del repositorio. El diseño se revisó contra esas reglas y la [decisión de arquitectura](../arquitectura-api.md).

## Project Structure

- `backend/src/app.ts` y `backend/src/shared/middlewares/politica-rutas.ts` aplican el inventario de acceso.
- `backend/src/modules/autenticacion/` comprueba sesión y rol vigente en el servidor.
- `backend/src/modules/turnos/turnos.rutas.ts` declara manejadores y conserva límites por operación.
- [Modelo de acceso](data-model.md) · [Matriz de operaciones](contracts/acceso.md) · [Verificación](quickstart.md)

## Entrega y dependencias

1. Registrar y comprobar rutas, CSRF y rol profesional sobre las operaciones actuales.
2. Incorporar pertenencia al consultorio en las entidades y repositorios, segundo factor y auditoría.
3. Integrar los controles del paciente, archivos y callbacks con 004, 006 y 009. Verificar separación de credenciales y exposición en el entorno Supabase de ensayo.
