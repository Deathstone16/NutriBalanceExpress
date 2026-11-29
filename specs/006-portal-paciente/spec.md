# Portal autenticado y diario del paciente

**Spec** `006-portal-paciente` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Vista previa del portal en ficha, Mi plan, objetivos y diario fotográfico anunciado en Plan Clínica Pro. [Operaciones de API propuestas](../contrato-api-propuesto.md#portal).

**Base transversal** Comprobar el vínculo de sesión con la ficha propia y proteger los archivos incluso si cambia su publicación o se revoca el acceso. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Acceder a mi información publicada (P1)

Como paciente invitado quiero iniciar sesión y consultar mi plan vigente, mis objetivos compartidos y mis turnos. Convierte la vista de ejemplo en seguimiento individual real.

**Prueba independiente** Activar cuentas de dos pacientes y consultar la información de cada uno.

1. Dado un paciente autenticado, solo puede consultar sus turnos, sus objetivos publicados y su plan vigente.
2. Si se retira el plan, el acceso deja de estar disponible tras el cambio.
3. Dada una sesión activa, al revocar el vínculo con la ficha, los accesos siguientes quedan denegados.

### Historia 2 · Registrar comidas con fotos (P2)

Como paciente con el diario habilitado quiero adjuntar una foto y una nota corta a una comida. Permite compartir registros recientes con mi profesional.

**Prueba independiente** Subir una foto, consultarla como profesional autorizada y verificar su vencimiento.

1. Dada una foto válida, queda visible para su titular y la profesional autorizada, y genera un aviso.
2. Cuando vence el plazo de conservación, la foto deja de estar accesible.

### Edge Cases

- El DNI o una solicitud de turno por sí solos no vinculan una cuenta a la ficha.
- Un enlace de invitación consumido, revocado o vencido no habilita sesión. La profesional puede emitir uno nuevo.
- El portal o diario deshabilitados impiden nuevas acciones y evitan la entrega de contenido de esas funciones.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Permitir a una profesional invitar al paciente desde su ficha mediante un vínculo de activación limitado, revocable y de un solo uso, entregado al correo verificado durante la activación.
- **FR-002** Separar la identidad de paciente de la profesional y resolver el paciente autenticado desde su sesión en cada operación.
- **FR-003** Mostrar al paciente solo su plan vigente, objetivos compartidos y turnos propios. Restringir notas privadas, estudios, órdenes y otros recursos clínicos profesionales.
- **FR-004** Reevaluar en cada acceso la revocación del vínculo, los cambios de visibilidad y la disponibilidad del portal.
- **FR-005** Cuando el diario esté habilitado, registrar fecha, comida, nota opcional y fotografía, y avisar a la profesional autorizada al completarse la carga.
- **FR-006** Conservar las fotografías durante 30 días a partir de la carga y retirar el acceso al vencer ese plazo.

### Key Entities *(include if feature involves data)*

- Identidad, invitación y sesión de paciente.
- Proyección de plan, objetivos y turnos propios.
- Entrada de diario y foto con vencimiento.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Dos pacientes de prueba ven solo sus propios datos en todos los intentos de acceso directo e indirecto.
- **SC-002** Las invitaciones válidas se consumen una sola vez y las revocadas o vencidas nunca habilitan acceso.
- **SC-003** Las fotos de prueba vencidas dejan de estar disponibles al cumplirse la retención.

## Assumptions

- La primera versión usa invitación iniciada por la profesional. Se propone lectura de turnos propios a partir de la demo existente.
- Figma restringió la vista previa y se verificaron el plan PDF, los objetivos compartidos y la oferta de diario. La demo actual contiene Mis turnos.
- Se apoya en las specs 001, 003 y 004. La restricción comercial por plan se incorpora en la 009.
