# Agenda configurable y recordatorios

**Spec** `005-agenda-recordatorios` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Agenda clínica, Agendar turno y Recordatorios por WhatsApp. [Operaciones de API propuestas](../contrato-api-propuesto.md#agenda).

**Base transversal** Comprobar que la disponibilidad pública devuelve horarios sin datos de pacientes. Aplicar límites a reservas, confirmaciones y reenvíos. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Agendar con las reglas del consultorio (P1)

Como profesional quiero agendar turnos con duración, modalidad y motivo dentro de las franjas configuradas. Amplía la agenda real que ya permite turnos internos.

**Prueba independiente** Crear un turno de 45 minutos y consultar la disponibilidad pública y profesional.

1. Dado un turno de 09:00 a 09:45, se rechaza otro de 09:30 a 10:00 y se admite uno contiguo que cumpla las reglas.
2. Dada una nueva consulta ofrecida por el formulario público, la solicitud conserva la confirmación por correo y se reserva con la duración configurada para ese horario.

### Historia 2 · Consultar agenda por día y modalidad (P2)

Como profesional quiero revisar un día de trabajo agrupado por franjas, con estado de cada turno y su modalidad. Permite preparar la atención con datos de cada cita.

**Prueba independiente** Consultar un día con turnos anteriores y nuevos.

1. Dado un día con turnos de distintas franjas, se devuelven ordenados con sus horarios y con campos nuevos ausentes donde corresponda.

### Historia 3 · Preparar recordatorios y registrar respuesta (P3)

Como profesional quiero preparar un mensaje de WhatsApp y registrar si lo envié y si el paciente confirmó asistencia. Da seguimiento sin perder el flujo vigente por correo.

**Prueba independiente** Preparar y luego marcar manualmente un recordatorio.

1. Dado un turno futuro, preparar un mensaje mantiene intactos el estado de envío y la asistencia. Cada uno cambia solo con su acción explícita.

### Edge Cases

- Dos solicitudes concurrentes sobre intervalos solapados dejan como máximo una reserva activa en esa franja.
- Los turnos cancelados y las solicitudes vencidas liberan disponibilidad con las reglas vigentes.
- Cambiar un horario o una duración del consultorio aplica a disponibilidad futura y conserva los turnos ya agendados.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Usar configuración de franjas, duración y modalidad para determinar disponibilidad. Los clientes actuales pueden conservar el payload de reserva vigente.
- **FR-002** Permitir para turnos internos la duración y modalidad autorizadas y un motivo opcional. Guardar el comienzo y fin efectivos.
- **FR-003** Evitar solapamientos por intervalo completo entre reservas públicas e internas del consultorio, incluso con escrituras concurrentes.
- **FR-004** Exponer agenda diaria en zona del consultorio con agrupación por franja, filtro de recordatorios pendientes y las consultas actuales por rango, estado y paciente.
- **FR-005** Preparar un recordatorio por WhatsApp con los datos mínimos del turno y registrar manualmente el envío.
- **FR-006** Guardar la confirmación de asistencia por separado de validación de correo, estado de reserva y asistencia efectiva.
- **FR-007** Emitir al módulo de avisos el evento de confirmación de asistencia cuando corresponda.

### Key Entities *(include if feature involves data)*

- Turno existente con duración, modalidad y motivo.
- Franja de agenda y disponibilidad.
- Recordatorio y confirmación de asistencia.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Todas las combinaciones de reserva pública e interna rechazan intervalos solapados y admiten intervalos contiguos válidos.
- **SC-002** Las solicitudes públicas existentes conservan la confirmación por correo y su vencimiento.
- **SC-003** Preparar un mensaje deja el estado previo en todos los casos de prueba.

## Assumptions

- La spec 003 provee configuración de horarios. Hay un consultorio y capacidad de un turno por intervalo.
- El envío por WhatsApp es manual, como en el prototipo. El aviso de cobro y su listado pertenecen a la spec 007.

## Avance de implementación · 2026-11-28

Entrega parcial: se conecta la configuración persistida de Spec 003 a la agenda existente, sin ampliar los payloads de reserva. La disponibilidad pública y la validación pública/interna usan las franjas semanales, la zona IANA y la duración base del consultorio correspondiente. Sin configuración se mantiene lunes a viernes de 09:00 a 17:00, duración de 30 minutos y zona de Buenos Aires. Una lista de franjas vacía cierra la agenda. Las franjas se dividen desde su inicio y el remanente menor a la duración no se ofrece.

La disponibilidad pública v1 continúa vinculada exclusivamente al consultorio inicial. La agenda interna y los filtros de fecha usan el consultorio de la sesión. Los correos usan la zona vigente del consultorio y mantienen confirmación, vencimiento y reenvío existentes. Las horas civiles inexistentes por cambio estacional no se ofrecen; las horas repetidas se distinguen por sus instantes UTC. Los intervalos tienen duración real en minutos y deben terminar dentro de la franja civil.

Se guardan inicio y fin efectivos al reservar. Cambiar duración, franjas o zona no modifica los instantes de turnos existentes. La disponibilidad descarta cualquier solapamiento con el intervalo completo guardado, incluso cuando empezó antes del día consultado. Las escrituras públicas e internas bloquean la fila del consultorio antes de comprobar solapamientos y crear el turno, permitiendo intervalos contiguos y serializando reservas concurrentes. Esta garantía aplica a los casos de uso de turnos; escrituras SQL directas/importaciones deben respetar la misma coordinación. La configuración se lee al iniciar la solicitud; una edición concurrente se aplica a solicitudes que lean la nueva versión.

Las seis pruebas de `backend/tests/integration/agenda-configuracion.test.ts` pasaron en PostgreSQL temporal. Cubren valores iniciales, cierre de agenda, franjas separadas, zona diferente, reservas públicas e internas, preservación de intervalos, concurrencia y cambio estacional.

Pendiente del alcance completo: selección de duración por turno, modalidad y motivo (FR-002), agrupación diaria y filtros nuevos (FR-004), recordatorios, asistencia y eventos (FR-005 a FR-007). No se implementó envío WhatsApp ni se desplegó esta entrega.
