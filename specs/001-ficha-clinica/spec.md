# Ficha clínica ampliada

**Spec** `001-ficha-clinica` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Ficha · Historia y Consulta. [Operaciones de API propuestas](../contrato-api-propuesto.md#ficha-clínica).

**Base transversal** Comprobar autorización del consultorio sobre anamnesis, consulta, objetivos y exportación. La respuesta del portal excluye las notas privadas. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Registrar anamnesis (P1)

Como profesional quiero guardar datos clínicos estructurados en la ficha existente para consultarlos en futuros encuentros. La anamnesis es la base del seguimiento.

**Prueba independiente** Editar y volver a consultar una ficha anterior a esta ampliación.

1. Dada una ficha con antecedentes y medicación, al guardar diagnóstico, patologías, intolerancias, recordatorio alimentario y antecedentes familiares, se recuperan los valores nuevos y los previos.
2. Dada una ficha sin anamnesis ampliada, al consultarla se muestran campos sin completar y el historial disponible.

### Historia 2 · Separar notas y objetivos (P2)

Como profesional quiero registrar notas privadas de una consulta y gestionar objetivos que puedo compartir individualmente. Cada dato tiene un público distinto.

**Prueba independiente** Vincular notas a una consulta y gestionar objetivos con estados de visibilidad diferentes.

1. Dada una consulta, al guardar una nota privada, la profesional puede recuperarla en la ficha.
2. Dados dos objetivos, al compartir uno y archivar el otro, solo el compartido activo queda habilitado para el portal.
3. Dada una nota privada, al consultar la información habilitada para el paciente, la nota queda fuera de esa respuesta.

### Historia 3 · Exportar la historia (P3)

Como profesional quiero generar una copia de la historia del paciente seleccionado. Facilita la continuidad y revisión de la atención.

**Prueba independiente** Solicitar la exportación de dos fichas con datos diferentes.

1. Dada una ficha con consultas, al exportarla se obtiene un documento fechado con los datos clínicos de esa ficha.

### Edge Cases

- Las fichas históricas pueden carecer de campos nuevos. Los datos clínicos existentes conservan su significado.
- Dos ediciones sobre la misma versión deben producir una actualización y un conflicto recuperable.
- Un objetivo compartido archivado deja de publicarse y queda disponible en la ficha profesional.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Mantener asociados diagnóstico nutricional, patologías, intolerancias y recordatorio alimentario de 24 horas al paciente, conservando antecedentes, alergias y medicación existentes.
- **FR-002** Permitir agregar, editar y retirar antecedentes familiares con descripción y parentesco opcional.
- **FR-003** Guardar notas privadas por consulta y limitar su lectura a profesionales autorizados para esa ficha.
- **FR-004** Permitir crear, editar, archivar y compartir objetivos individuales. Cada objetivo empieza como privado y puede retirarse de publicación.
- **FR-005** Conservar los objetivos, observaciones e indicaciones históricas de las consultas en su forma original.
- **FR-006** Generar una exportación profesional fechada con identificación, anamnesis y consultas, limitada al paciente solicitado.

### Key Entities *(include if feature involves data)*

- Anamnesis ampliada y antecedente familiar.
- Nota privada vinculada a una consulta.
- Objetivo de seguimiento con estado y visibilidad.
- Exportación clínica con fecha de generación.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** El 100 % de los campos guardados se recupera en una ficha anterior a la ampliación.
- **SC-002** En todos los casos de prueba, los objetivos privados o archivados quedan fuera del conjunto compartido.
- **SC-003** Cada exportación de prueba contiene datos clínicos de un único paciente.

## Assumptions

- El recordatorio alimentario es texto clínico. El diario fotográfico pertenece a la spec del portal.
- La exportación inicial se limita a información clínica registrada y se entrega a la profesional.
