# Plan de implementación · Suscripciones y cupos

**Rama** `codex/spec-kit-api-foundation` · [Spec](spec.md)

## Summary

Compartir catálogo, precios y cálculo de acceso con la spec 012. El primer corte habilita la lectura del estado comercial y aplica permisos de escritura para licencias. Los cobros recurrentes, la gracia y el cupo transaccional se integran con esa misma fuente.

## Technical Context

Express, PostgreSQL, Prisma y la sesión profesional persistida. Planes y precios se publican desde administración. Las pruebas usan PostgreSQL temporal y datos ficticios.

## Constitution Check

Se aplican el ADR REST y el alcance por consultorio. Un evento de facturación de prueba jamás afecta la base operativa. La constitución instalada contiene la plantilla oficial.

## Project Structure

`backend/src/modules/comercial/` concentra catálogo y estado. Autenticación y admisión de solicitudes usan el estado efectivo. El contrato y quickstart registran los alcances de cada corte.

[Investigación](research.md) · [Modelo](data-model.md) · [API](contracts/facturacion.md) · [Verificación](quickstart.md)
