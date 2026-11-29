# Consultorio, perfil, módulos y avisos

**Spec** `003-consultorio-modulos-avisos` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Configuración del consultorio, Mi perfil, Personalizar módulos y Notificaciones. [Operaciones de API propuestas](../contrato-api-propuesto.md#consultorio).

**Base transversal** Comprobar que una sesión ajena no edite la configuración ni lea avisos de otro consultorio. Cada aviso se vincula a un destinatario autorizado. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Configurar el consultorio (P1)

Como profesional quiero guardar sede, zona horaria, franjas, modalidades y duración base para que la agenda use esas preferencias. Configurar el consultorio habilita las reglas nuevas de disponibilidad.

**Prueba independiente** Guardar dos franjas y consultar la configuración después de abrir una sesión nueva.

1. Dada una sede con horarios válidos, al guardarlos se recupera la misma configuración.
2. Dado un horario solapado o una duración inválida, se rechaza el cambio y queda la configuración anterior.

### Historia 2 · Editar perfil y módulos (P2)

Como profesional quiero registrar matrícula, especialidad y foto y elegir los módulos de mi práctica. Permite reutilizar la identidad y adaptar las funciones del consultorio.

**Prueba independiente** Editar un perfil y desactivar un módulo con datos existentes.

1. Al desactivar un módulo se bloquean sus acciones específicas y se conservan sus datos al reactivarlo.
2. Dado un perfil con matrícula y especialidad, sus consumidores autorizados pueden leer la información necesaria.

### Historia 3 · Consultar avisos y encontrar pacientes (P3)

Como profesional quiero buscar pacientes desde cualquier sección y revisar avisos para detectar eventos pendientes. Centraliza novedades que requieren atención.

**Prueba independiente** Emitir un evento de prueba, leer su aviso y buscar una ficha existente.

1. Dado un evento repetido, se crea un único aviso. Después de marcarlo leído, el contador refleja los avisos restantes.
2. Dada una ficha existente, al buscarla por su nombre o DNI se recupera la misma ficha desde el acceso global.

### Edge Cases

- Las franjas son semanales y pueden existir varios bloques de atención por día. En el arranque se conservan los horarios y la duración actuales.
- La foto puede quedar vacía. Una carga fallida conserva la foto anterior.
- La foto de una comida genera aviso cuando el diario del portal esté disponible. Los avisos de saldo dependen de Cobranzas.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Guardar nombre del consultorio, zona horaria, dirección, enlace de sala online, modalidades, duración base y franjas semanales validadas.
- **FR-002** Guardar identidad profesional, matrículas, especialidad y foto, con una proyección autorizada para las funciones que la usan.
- **FR-003** Persistir las preferencias de gestación, bioimpedancia, laboratorios y obras sociales/cobranzas. Deshabilitar funciones especializadas y conservar los datos existentes.
- **FR-004** Aplicar la disponibilidad efectiva del módulo según preferencias y, cuando exista facturación, los permisos del plan.
- **FR-005** Reutilizar la búsqueda profesional de pacientes por nombre o DNI para la búsqueda global.
- **FR-006** Generar avisos persistentes por eventos de asistencia, fotos y saldos cuando sus módulos existan. Consultar el número de no leídos y marcar uno o varios como leídos.

### Key Entities *(include if feature involves data)*

- Configuración del consultorio y bloque horario.
- Perfil profesional y fotografía.
- Preferencia de módulo y permiso efectivo.
- Aviso profesional con evento de origen y fecha de lectura.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Las configuraciones válidas de prueba se recuperan completas después de iniciar otra sesión.
- **SC-002** En todos los casos de desactivación y reactivación se preservan los datos ya registrados.
- **SC-003** Al repetir un evento de prueba, el contador aumenta como máximo una vez.

## Assumptions

- Se parte del consultorio único actual. Los permisos se limitan al consultorio correspondiente para permitir una evolución posterior.
- Los avisos se consultan dentro de la aplicación. La configuración de agenda se consume en la spec 005.
