# Plan de implementación · Administración y licencias

**Rama** `codex/spec-kit-api-foundation` · [Spec](spec.md)

## Summary

Implementar primero seguridad administrativa, altas por invitación y licencias registradas por un operador. El catálogo versiona precios para ambos modos. El panel y las acciones con un proveedor se apoyan en este contrato.

## Technical Context

Express REST, TypeScript, Zod, Argon2, sesiones PostgreSQL y Prisma. Segundo factor TOTP estándar para cuentas administrativas y controles atómicos de replay. El backend usa el transporte SMTP existente para invitaciones.

## Constitution Check

Se aplican la frontera administrativa del ADR, trazabilidad y alcance de consultorios. Las pruebas conservan estado local aislado. La constitución instalada contiene la plantilla oficial.

## Project Structure

`backend/src/modules/administracion/` gestiona identidad, altas e invitaciones. `backend/src/modules/comercial/` gestiona precios y licencias. El panel Next usa el gateway con lista explícita. La política de permisos se verifica en Express.

[Investigación](research.md) · [Modelo](data-model.md) · [Contratos](contracts/administracion.md) · [Verificación](quickstart.md)
