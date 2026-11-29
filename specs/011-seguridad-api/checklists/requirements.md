# Checklist de requisitos · Seguridad de API

**Fecha** 2026-11-28 · [Spec](../spec.md)

## Calidad del contenido

- [x] La spec define los resultados de protección por tipo de acceso.
- [x] El ADR asociado describe la frontera de confianza de cada componente.
- [x] Las secciones obligatorias tienen contenido específico.

## Cobertura de requisitos

- [x] La aceptación cubre rol, consultorio, paciente, objeto y campos.
- [x] La aceptación cubre sesiones, abuso, archivos, callbacks y auditoría.
- [x] Las decisiones por concretar y las dependencias están documentadas.

## Preparación

- [x] Cada historia define una prueba independiente.
- [x] Se identifican mecanismos existentes que se deben preservar y los controles nuevos.
- [x] El borrador puede pasar a planificación.

## Notas

Se revisaron sesiones, CSRF y límites vigentes. La matriz de autorización y la comprobación de permisos en Supabase se ejecutarán como parte de la implementación.
