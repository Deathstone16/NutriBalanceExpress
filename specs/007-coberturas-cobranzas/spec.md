# Coberturas, autorizaciones y cobranzas

**Spec** `007-coberturas-cobranzas` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Ficha · Cobertura, autorización y pagos; Agenda · Saldos pendientes; Plan Clínica Pro. [Operaciones de API propuestas](../contrato-api-propuesto.md#cobranzas).

**Base transversal** Comprobar el alcance al registrar pagos, ver coberturas o listar deudores. Auditar montos registrados mediante el identificador del movimiento. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Registrar cobertura y autorización (P1)

Como profesional quiero asociar obra social, plan y afiliado a una ficha y registrar el estado de autorización de cada atención. Permite distinguir la cobertura del estado del turno.

**Prueba independiente** Cargar cobertura, vincularla a un turno y actualizar su autorización.

1. Dado un turno de obra social, se puede recuperar su cobertura y marcar autorización validada o pendiente.
2. Para un turno particular se informa que no corresponde autorización.

### Historia 2 · Registrar pagos parciales y consultar deuda (P2)

Como profesional quiero registrar cobros y ver saldos por paciente y en la agenda. Materializa el registro local de ejemplo y permite reconciliar pagos.

**Prueba independiente** Crear un cargo, registrar dos pagos parciales y consultar el saldo.

1. Dado un saldo de ARS 8.500 y un pago de ARS 3.000, se registra un movimiento y el saldo queda en ARS 5.500.
2. Si se repite la misma operación por un reintento, se conserva un solo movimiento.

### Historia 3 · Preparar liquidación por obra social (P3)

Como profesional quiero consultar prestaciones y sus importes por cobertura y período. La oferta Clínica Pro menciona liquidación de obras sociales.

**Prueba independiente** Consultar dos coberturas con atenciones y cargos distintos.

1. Dado un rango de fechas y una obra social, el resumen incluye solo las prestaciones de ese período y distingue los importes de la cobertura y del paciente.

### Edge Cases

- Cuando un pago o un cobro concurrente dejaría el saldo negativo, se rechaza ese movimiento.
- Si cambia la cobertura actual, la cobertura registrada en los turnos anteriores se conserva.
- Una seña se aplica una sola vez y las correcciones de cobros usan un movimiento de reversión.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Registrar cobertura particular u obra social con plan y número de afiliado, y recuperar una referencia histórica de cobertura por turno.
- **FR-002** Registrar estado de autorización por turno y su referencia cuando corresponda. La validación de autorización es manual en la primera entrega.
- **FR-003** Registrar cargos por consulta, coseguro o diferencia, y movimientos por señas, pagos y reversiones.
- **FR-004** Calcular el saldo por paciente desde movimientos persistentes, con importes ARS exactos y protección ante duplicados y concurrencia.
- **FR-005** Listar deudores y totales, y filtrar el directorio por deuda, cobertura o modalidad usando el criterio definido para cada dato.
- **FR-006** Generar un resumen interno por obra social y período con prestaciones, autorización e importes correspondientes a paciente y cobertura.

### Key Entities *(include if feature involves data)*

- Cobertura/afiliación y autorización por turno.
- Cargo, pago, seña y reversión.
- Saldo de paciente y resumen de liquidación.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Los casos de pagos parciales y reversiones concilian exactamente contra los movimientos registrados.
- **SC-002** Los reintentos con la misma identidad de operación producen como máximo un movimiento.
- **SC-003** En los casos de liquidación de prueba se incluyen solo las prestaciones de la cobertura y período solicitados.

## Assumptions

- El primer alcance es administrativo. El pago lo recibe la profesional por fuera y la autorización se registra manualmente.
- El resumen interno no equivale a una presentación ante la obra social. Los aranceles y formatos específicos se definen cuando exista un convenio.
- Usa el vínculo de turno/paciente actual y las preferencias de la spec 003. Mercado Pago para cobrar la suscripción profesional pertenece a la spec 009.
