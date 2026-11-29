# Seguimiento y evolución gestacional

**Spec** `008-control-gestacional` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Control gestacional, paciente de ejemplo y opción Curva de Atalah e IMC gestacional OMS. [Operaciones de API propuestas](../contrato-api-propuesto.md#gestación).

**Base transversal** Comprobar que episodios, mediciones y curvas solo sean accesibles desde una ficha autorizada del mismo consultorio. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Registrar un episodio gestacional (P1)

Como profesional quiero indicar una fecha de referencia y registrar controles durante una gestación. Ubica cada control en su contexto temporal.

**Prueba independiente** Registrar una gestación y cargar dos controles con fechas distintas.

1. Dadas la referencia y la fecha del control, se recuperan semanas y días gestacionales consistentes.
2. Dado un control sin referencia suficiente, se conserva la medición y se informa que no hay clasificación.

### Historia 2 · Consultar la curva y el historial (P2)

Como profesional quiero leer los controles en su referencia validada y distinguir gestaciones distintas. Evita mezclar episodios y permite verificar la procedencia de resultados derivados.

**Prueba independiente** Registrar controles de dos episodios y consultar cada curva.

1. Al consultar un episodio, solo aparecen sus controles y cada clasificación informa la referencia y versión aplicadas.

### Edge Cases

- Gestaciones previas y actuales se consultan de forma independiente. Se admite como máximo un episodio activo por paciente en esta entrega.
- Los controles fuera del intervalo admitido por la referencia se conservan y se muestran como sin clasificación. No se extrapolan resultados.
- Si cambia la fecha de referencia, el recálculo debe ser rastreable y distinguir resultados originales de resultados revisados.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Abrir y cerrar episodios gestacionales por paciente con fecha de referencia, conservando los episodios previos.
- **FR-002** Vincular mediciones de la spec 002 a un episodio y obtener edad gestacional a la fecha del control con semanas y días.
- **FR-003** Ofrecer los puntos de curva de peso e IMC por episodio con unidades, fecha y referencia clínica versionada.
- **FR-004** Aplicar la clasificación gestacional solo cuando exista una tabla comprobada y aprobada por la profesional, con datos suficientes y dentro del rango de esa referencia.
- **FR-005** Conservar mediciones y resultados anteriores cuando se corrige la fecha de referencia o se actualiza una tabla.
- **FR-006** Aplicar la configuración de módulo y restringir los datos a la profesional autorizada.

### Key Entities *(include if feature involves data)*

- Episodio gestacional y fecha de referencia.
- Medición vinculada y edad gestacional.
- Referencia clínica versionada y resultado derivado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Todos los casos sintéticos del conjunto validado por la profesional reproducen la semana y la clasificación esperadas.
- **SC-002** Las consultas de prueba de dos gestaciones del mismo paciente devuelven cada una solo sus propios controles.
- **SC-003** Los casos con datos insuficientes o fuera de rango se conservan y quedan sin clasificación.

## Assumptions

- La selección y versión exacta de Atalah y de cualquier referencia adicional etiquetada OMS quedan pendientes de validación clínica antes de habilitar la clasificación. El registro y la curva básica pueden entregarse antes.
- El alcance es seguimiento nutricional con revisión profesional. Usa configuración de la spec 003 y mediciones de la spec 002.
