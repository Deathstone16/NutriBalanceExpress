# Plan de implementación · Ficha clínica ampliada

**Rama de trabajo** `codex/spec-kit-api-foundation` · **Fecha** 2026-11-28 · [Spec](spec.md)

## Summary

Entregar anamnesis y antecedentes familiares con persistencia. Las operaciones nuevas comparten la autorización por consultorio de la spec 011 y mantienen los campos históricos en la ficha del paciente.

## Technical Context

Express 5 y TypeScript sobre Prisma y PostgreSQL. Validación Zod, sesión profesional y CSRF, pruebas HTTP con datos ficticios. El gateway Next sirve el mismo contrato a través de `/api/v1`.

## Constitution Check

La constitución instalada conserva su plantilla. El diseño aplica la compatibilidad del contrato vigente, el acceso por consultorio y los ensayos con registros ficticios establecidos en el ADR.

## Project Structure

- `backend/prisma/` mantiene el esquema y una migración aditiva.
- `backend/src/modules/historia-clinica/` organiza validación, datos y rutas.
- El registro Express, el gateway y OpenAPI publican los mismos métodos. Las pruebas cubren acceso, estado histórico y concurrencia.
- [Investigación](research.md) · [Modelo](data-model.md) · [Contrato](contracts/historia.md) · [Verificación](quickstart.md)

## Entrega inicial

Historia 1 y preparación del aislamiento por consultorio de la spec 011. Notas privadas, objetivos compartidos y exportación siguen en sus tareas propias.
