# Plan de implementación · Mediciones y evolución

**Rama de trabajo** `codex/spec-kit-api-foundation` · **Fecha** 2026-11-28 · [Spec](spec.md)

## Summary

Guardar controles estructurados, opcionalmente vinculados a una consulta, y entregar una serie de evolución que incluya los controles históricos sin duplicarlos.

## Technical Context

Express 5, TypeScript, Prisma, PostgreSQL y Luxon. Se usa fecha civil de Argentina para rangos y marca de tiempo ISO 8601 para controles nuevos. Vitest y Supertest validan persistencia, límites de rango y autorización por ficha.

## Constitution Check

La constitución instalada conserva su plantilla. Se preserva el historial vigente y se comprueba titularidad mediante la arquitectura y las reglas de acceso de las specs 010 y 011.

## Project Structure

- `backend/prisma/` agrega mediciones estructuradas.
- `backend/src/modules/mediciones/` implementa registro, validación y evolución.
- OpenAPI y el gateway reflejan las operaciones profesionales y se verifican en el recorrido normal.
- [Investigación](research.md) · [Modelo](data-model.md) · [Contrato](contracts/mediciones.md) · [Verificación](quickstart.md)

## Entrega inicial

Controles estructurados, edición y la serie por paciente. La interpretación profesional y el indicador agregado por consultorio siguen en sus tareas propias.
