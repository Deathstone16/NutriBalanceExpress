# Checklist de requisitos · Arquitectura de API y Supabase

**Fecha** 2026-11-28 · [Spec](../spec.md)

## Calidad del contenido

- [x] La spec define continuidad para clientes y operación.
- [x] Las decisiones de tecnología y las fronteras están documentadas en el ADR asociado.
- [x] Las secciones obligatorias tienen contenido específico.

## Cobertura de requisitos

- [x] Hay pruebas observables de contrato, preservación de datos, corte y recuperación.
- [x] Los escenarios cubren solicitudes pendientes, sesiones y escrituras posteriores al corte.
- [x] Se identifica el trabajo que deberá validarse con seguridad y operación.

## Preparación

- [x] Cada historia define una prueba independiente.
- [x] Se distingue la arquitectura actual de la propuesta.
- [x] El borrador puede pasar a planificación.

## Notas

Se revisaron el uso de Prisma y del almacén de sesiones, las opciones de conexión y respaldo de Supabase y la conciliación necesaria al cambiar de base. La selección de proyecto, región y plan se resuelve para el entorno de implementación.
