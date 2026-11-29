# Mediciones, bioimpedancia y evolución

**Spec** `002-mediciones-evolucion` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Ficha · Mediciones y panel principal · Evolución de pacientes. [Operaciones de API propuestas](../contrato-api-propuesto.md#mediciones).

**Base transversal** Comprobar que series e indicadores se calculen dentro del consultorio de la sesión y que los identificadores de consulta ajenos queden fuera. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Registrar controles de composición corporal (P1)

Como profesional quiero guardar mediciones de peso y bioimpedancia con su fecha, aunque el control se realice fuera de una consulta. Permite seguir al paciente entre visitas.

**Prueba independiente** Registrar un control con peso, talla, cintura, grasa, músculo y grasa visceral.

1. Dada una medición con peso y talla válidos, al guardarla se puede consultar su IMC y los valores originales.
2. Si faltan peso o talla, se conserva el control y el IMC queda sin dato.

### Historia 2 · Consultar e interpretar la evolución (P2)

Como profesional quiero recuperar los controles ordenados y registrar mi interpretación. La serie histórica permite comparar controles.

**Prueba independiente** Combinar una consulta histórica con dos controles nuevos.

1. Dados controles fuera de orden, al consultar 6 o 12 meses se obtienen fechas ordenadas, cantidades y variación del peso usando controles válidos.
2. Dado un control vinculado a una consulta que ya incluía peso, se muestra un solo punto para ese encuentro.

### Edge Cases

- Dos controles válidos del mismo día se ordenan por instante e identificador. Se conserva el dato original de cada control.
- La variación queda sin dato si el período tiene menos de dos pesos válidos.
- Los rangos históricos se calculan según la zona del consultorio. Una medición parcial sigue siendo visible.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Registrar fecha, peso, talla y cintura, junto con grasa corporal, masa muscular y nivel de grasa visceral como datos opcionales según el equipo.
- **FR-002** Registrar cada campo con unidad explícita, validar rangos básicos y derivar el IMC solo con peso y talla válidos.
- **FR-003** Vincular un control a una consulta o registrarlo de forma independiente. Si existe una medición estructurada vinculada, usarla para ese encuentro y conservar el dato histórico de la consulta.
- **FR-004** Permitir consultar la serie por fecha, cantidad de controles y variaciones respecto del control anterior y del primer peso del período.
- **FR-005** Guardar una interpretación clínica escrita por la profesional para el seguimiento de cada paciente.
- **FR-006** Ofrecer un indicador de pacientes con controles para ventanas de 6 y 12 meses, con conteo único por paciente y agrupación mensual.

### Key Entities *(include if feature involves data)*

- Medición, con origen en consulta o control independiente.
- Serie de evolución y resumen por período.
- Interpretación clínica profesional.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Al conciliar controles nuevos e históricos, cada consulta vinculada cuenta una sola vez.
- **SC-002** Las variaciones coinciden en todos los casos de prueba con los pesos de referencia.
- **SC-003** Un paciente con varios controles del mes cuenta una vez en el indicador mensual.

## Assumptions

- El tipo de equipo y su escala pueden variar. El nivel de grasa visceral se guarda como el valor informado por el instrumento.
- El IMC aquí es un dato descriptivo. La interpretación gestacional pertenece a la spec 008.
