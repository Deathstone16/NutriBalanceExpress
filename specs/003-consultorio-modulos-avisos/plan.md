# Plan de implementación · Consultorio, perfil, módulos y avisos

**Fecha** 2026-11-28 · [Spec](spec.md)

## Summary

Primer corte: configuración persistida del consultorio, perfil individual de la profesional y preferencias por módulo con permisos comerciales efectivos. La búsqueda global reutiliza `GET /patients?q=`. Los avisos y la carga de fotos quedan pendientes, junto con el consumo de horarios por la agenda de la spec 005.

## Technical Context

Express 5, TypeScript, Zod, Prisma y PostgreSQL existentes. Autenticación, rol profesional, CSRF y estado comercial se reutilizan de la política central. La sesión determina consultorio y usuario. No se aceptan identificadores de propietario en el cuerpo. Los valores iniciales reproducen la agenda actual de 09:00–17:00 de lunes a viernes con turnos de 30 minutos.

## Constitution Check

Sin cambios al catálogo comercial ni al estado publicado. Preferencias y perfiles no contienen credenciales. Las operaciones con versión obsoleta responden 409 y no guardan cambios parciales. No se ejecutan migraciones ni pruebas sobre una base operativa.

## Project Structure

`backend/src/modules/preferencias-consultorio/` contiene esquemas, servicio y rutas. El servicio exporta `exigirModuloHabilitado` para mutaciones especializadas y admite una transacción existente. `backend/tests/integration/preferencias-consultorio.test.ts` verifica aislamiento, validación, concurrencia y permisos con datos ficticios.

[Modelo](data-model.md) · [Contrato](contracts/preferencias.md) · [Tareas](tasks.md) · [Verificación](quickstart.md)
