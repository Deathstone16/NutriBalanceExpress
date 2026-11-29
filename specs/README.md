# Especificaciones de API para NutriBalance

Backlog de NutriBalance derivado de la versión 11 del prototipo Nutriva y de los requisitos de comercialización. Incluye funciones clínicas, operación del consultorio, administración de la plataforma y arquitectura. [Figma Make](https://www.figma.com/make/FeEX0b6Qh6n42db6HoQvbo/Gesti%C3%B3n-Nutricional-y-Cl%C3%ADnica?p=f) · [Contrato de API propuesto](contrato-api-propuesto.md) · [Arquitectura objetivo](arquitectura-api.md)

## Punto de partida

La API de `main` ya tiene sesión profesional, altas y edición de pacientes, búsqueda por nombre o DNI, consultas con peso, talla y cintura, historial, turnos internos, solicitudes públicas, confirmación y reenvío por correo. La agenda usa franjas fijas de lunes a viernes y turnos de 30 minutos. La vista de paciente publicada usa datos ficticios. [Tipos y entidades](https://github.com/Deathstone16/NutriBalanceExpress/blob/main/backend/prisma/schema.prisma) · [Enrutamiento de Express](https://github.com/Deathstone16/NutriBalanceExpress/blob/main/backend/src/app.ts) · [Rutas de turnos](https://github.com/Deathstone16/NutriBalanceExpress/blob/main/backend/src/modules/turnos/turnos.rutas.ts) · [Demo de paciente](https://nutri.neadev.com/demo-paciente)

## Specs y dependencias

La arquitectura objetivo propone REST HTTP en Express bajo `/api/v1`, con Supabase PostgreSQL como base operativa. Las specs 010 y 011 se pueden planificar en paralelo. Sus controles se verifican antes de abrir el entorno migrado y cada módulo de Figma implementa los que corresponden a sus rutas.

| Spec | API pendiente | Dependencias para la entrega completa |
| --- | --- | --- |
| [010 · Arquitectura de API y Supabase](010-arquitectura-api-supabase/spec.md) | Formalizar REST, publicar el contrato en OpenAPI, migrar la base y ensayar la recuperación. | API y PostgreSQL actuales. Verificar 011 antes de abrir el entorno migrado. |
| [011 · Seguridad de API](011-seguridad-api/spec.md) | Autenticación y permisos por rol, consultorio y paciente. Sesiones, CSRF, límites de consumo, archivos privados, auditoría y pruebas negativas. | Contrato y fronteras de la 010. Se integra por módulos, incluido el portal de la 006. |
| [001 · Ficha clínica](001-ficha-clinica/spec.md) | Anamnesis, antecedentes familiares, notas privadas, objetivos compartibles y exportación clínica. | Pacientes y consultas actuales. |
| [002 · Mediciones y evolución](002-mediciones-evolucion/spec.md) | Mediciones independientes o vinculadas, bioimpedancia, IMC, consultas de evolución e interpretación. | Consultas actuales. La 003 habilita los controles de módulo cuando esté disponible. |
| [003 · Consultorio, módulos y avisos](003-consultorio-modulos-avisos/spec.md) | Perfil, reglas de horarios, disponibilidad de módulos y avisos profesionales. | Sesión profesional. Los productores de avisos se incorporan con 005, 006 y 007. |
| [004 · Documentos y laboratorios](004-documentos-laboratorios/spec.md) | Archivos privados, publicación de plan PDF, estudios y órdenes. | 003 para identidad profesional y controles de módulo. |
| [005 · Agenda y recordatorios](005-agenda-recordatorios/spec.md) | Turnos de duración variable, modalidad, intervalos, franjas, WhatsApp manual y asistencia. | 003 para horarios y avisos. |
| [006 · Portal del paciente](006-portal-paciente/spec.md) | Invitaciones y sesión de paciente, recursos propios y diario fotográfico con retención. | 001 para objetivos, 003 para avisos y 004 para documentos. La 009 incorpora el acceso comercial. |
| [007 · Coberturas y cobranzas](007-coberturas-cobranzas/spec.md) | Afiliación, autorizaciones, cargos, señas, pagos, deuda y liquidación interna. | Pacientes y turnos actuales. 003 para el control de módulo. |
| [008 · Control gestacional](008-control-gestacional/spec.md) | Episodios, semanas gestacionales y curva por referencia versionada. | 002 y 003. Validación profesional de tablas antes de habilitar la clasificación. |
| [009 · Suscripciones y cupos](009-suscripciones-cupos/spec.md) | Catálogo, cupos, permisos de plan y facturación recurrente con Mercado Pago. | 003 para módulos y 006 para la restricción del portal. 004 y 007 incorporan sus permisos comerciales a medida que se publiquen. |
| [012 · Administración y licencias](012-administracion-licencias/spec.md) | Panel de plataforma, altas por invitación, licencias de pago único, estado comercial, suspensión y cambios de modalidad. | 011 para autorización y auditoría. Comparte catálogo, cupos y facturación recurrente con 009. |

La migración y la seguridad son la base transversal. En el frente clínico, la ficha y la curva de peso se apoyan en los registros actuales. El perfil de la 003 habilita la emisión de órdenes de la 004. Con objetivos y documentos disponibles, la 006 agrega el acceso del paciente.

La rama `codex/spec-kit-api-foundation` registra el primer corte de implementación y las tareas pendientes. [Tareas de Arquitectura y Supabase](010-arquitectura-api-supabase/tasks.md) · [Tareas de Seguridad de API](011-seguridad-api/tasks.md)

El segundo corte incorpora anamnesis, antecedentes familiares y mediciones con evolución. Las rutas nuevas y las operaciones existentes de pacientes, consultas y turnos aplican el alcance del consultorio. [Tareas de Ficha clínica](001-ficha-clinica/tasks.md) · [Tareas de Mediciones](002-mediciones-evolucion/tasks.md)

El tercer corte incorpora administración, precios, licencias, invitaciones y cupos. También incorpora notas privadas, objetivos, exportación auditada, preferencias, agenda configurable, cobranzas manuales y seguimiento gestacional. Los archivos de tareas registran qué parte se verificó y qué trabajo sigue abierto. [Administración](012-administracion-licencias/tasks.md) · [Suscripciones](009-suscripciones-cupos/tasks.md) · [Consultorio](003-consultorio-modulos-avisos/tasks.md) · [Agenda](005-agenda-recordatorios/tasks.md) · [Cobranzas](007-coberturas-cobranzas/tasks.md) · [Seguimiento gestacional](008-control-gestacional/tasks.md)

## Usar Spec Kit

Spec Kit 1.4.5 está inicializado en esta raíz con la integración de Codex y scripts de PowerShell. La CLI local quedó en `tmp/spec-kit-cli/bin/specify.exe`. En este checkout se puede verificar con `& .\tmp\spec-kit-cli\bin\specify.exe version`. La configuración compartida vive en `.specify/` y las habilidades oficiales en `.agents/skills/`. [Versión oficial](https://github.com/github/spec-kit/releases/tag/v1.4.5)

Para trabajar en una spec, indicar su directorio a la habilidad de Spec Kit correspondiente o asignarlo a `SPECIFY_FEATURE_DIRECTORY`. El puntero de este checkout deja seleccionada Administración y licencias. El checklist de cada spec revisa la calidad del documento.
