# Plan de implementación · Arquitectura API y Supabase

**Rama de trabajo** `codex/spec-kit-api-foundation` · **Fecha** 2026-11-28 · [Spec](spec.md)

## Summary

Publicar el contrato de la API vigente y habilitar un perfil explícito de Supabase para Express. La primera entrega local prueba configuración, compatibilidad y transporte. La migración de datos, corte y recuperación requieren una instancia de ensayo. [Investigación](research.md)

## Technical Context

Node.js 24, TypeScript, Express 5, Prisma 7 con adaptador pg, almacén connect-pg-simple y PostgreSQL. Se conserva la API HTTP REST y el gateway actual. Se usa OpenAPI 3.0.3 para aprovechar el contrato existente. Vitest y PostgreSQL local verifican compatibilidad con datos ficticios. El perfil local y la CI conservan el mismo punto de entrada.

## Constitution Check

La constitución instalada es una plantilla. El diseño aplica las reglas vigentes del repositorio y del ADR sobre compatibilidad de `/api/v1`, separación de responsabilidades y uso de datos ficticios en pruebas. Se verificó el diseño contra estas reglas antes de emitir tareas.

## Project Structure

- `backend/src/config/entorno.ts` y `backend/src/database/` validan y consumen la conexión de ejecución.
- `backend/prisma.config.ts` usa la conexión de migraciones. `backend/scripts/` protege los procesos locales que operan la base.
- `docs/api/openapi.json` registra la interfaz HTTP verificable.
- [Modelo operativo](data-model.md) · [Configuración](contracts/conexion.md) · [Verificación](quickstart.md)

## Entrega y dependencias

1. Publicar la descripción del contrato actual y comprobar que cubra rutas y métodos registrados.
2. Habilitar y validar la configuración de conexión sin secretos y sin cambiar la base activa.
3. Ensayar contra Supabase con proyectos y roles separados. Adaptar la automatización de despliegue al nuevo origen, ensayar restauración y cerrar el plan de corte con los controles 011.
