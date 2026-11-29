# Planes, suscripciones y cupos

**Spec** `009-suscripciones-cupos` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Planes y suscripción, cupo en menú y simulador de facturación. [Operaciones de API propuestas](../contrato-api-propuesto.md#suscripciones).

**Base transversal** Verificar autenticidad y alcance del callback antes de mutar una suscripción. Aplicar permisos y cupos en la API. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

El catálogo y los cupos se comparten con la modalidad de licencia. La vista administrativa, la gestión de precios, la emisión de licencias y los cambios de modalidad pertenecen a la spec 012. Los eventos de esta spec concilian su suscripción de origen y participan del mismo cálculo de acceso efectivo del consultorio. [Spec 012 · Administración y licencias](../012-administracion-licencias/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Consultar plan y cupo (P1)

Como profesional quiero saber qué funciones tengo habilitadas, cuántos pacientes activos uso y cuál es mi límite. Hace previsible el acceso y el alta de pacientes.

**Prueba independiente** Consultar los tres planes y realizar altas al borde del cupo en modo de prueba.

1. Dado un plan con un cupo restante, dos altas concurrentes permiten consumirlo a una sola operación.

### Historia 2 · Contratar y recuperar acceso (P2)

Como profesional quiero iniciar el pago recurrente y consultar el estado reflejado en el consultorio. Define cuándo se habilitan las funciones contratadas.

**Prueba independiente** Iniciar una suscripción de prueba y procesar eventos repetidos, atrasados y de recuperación.

1. Una vez confirmado el pago de prueba por el proveedor, se aplican los permisos del plan una sola vez.
2. Si falla una renovación, el acceso de escritura se mantiene durante la gracia y vuelve luego de verificar la regularización.
3. Dada una suscripción en gracia, la profesional puede iniciar la actualización del medio de pago y consultar el resultado confirmado por el proveedor.

### Edge Cases

- Una baja de plan con pacientes por encima del cupo conserva su información y bloquea altas/reactivaciones hasta volver al límite.
- Las notificaciones repetidas y fuera de orden no duplican suscripciones ni revierten un estado más reciente.
- En mora siguen disponibles los datos para lectura y las acciones de regularización. El flujo público de confirmación o reenvío de una solicitud existente debe poder finalizar.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Mantener un catálogo administrado de planes Inicial, Consultorio y Clínica Pro con precio vigente, moneda, cupo y permisos efectivos.
- **FR-002** Contar pacientes activos por consultorio, admitir desactivación/reactivación y aplicar el cupo de forma consistente ante altas concurrentes.
- **FR-003** Iniciar la contratación mensual o la actualización del medio de pago en Mercado Pago y verificar el resultado del lado servidor antes de cambiar el estado del plan.
- **FR-004** Conciliar eventos de suscripción y cobros recurrentes con el proveedor y procesar duplicados sin efectos repetidos.
- **FR-005** Aplicar los estados vigente, gracia de siete días y solo lectura por mora, con una caducidad verificable y recuperación al regularizar.
- **FR-006** Aplicar cupos y permisos a todas las operaciones pertinentes. El portal pertenece a partir de Consultorio y el diario fotográfico a Clínica Pro.
- **FR-007** Dar un resultado explícito a nuevas solicitudes públicas cuando el consultorio esté en solo lectura, sin registrar turnos que no pueda atender.

### Key Entities *(include if feature involves data)*

- Plan, permiso, cupo y estado activo de paciente.
- Suscripción del consultorio y referencia del proveedor.
- Evento de facturación, cobranza del plan y período de gracia.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** El cupo se respeta en todos los casos concurrentes y ningún cambio de plan elimina fichas.
- **SC-002** Repetir o reordenar eventos de prueba deja el mismo estado efectivo que la consulta al proveedor.
- **SC-003** El vencimiento de la gracia y la recuperación de acceso se verifican con un reloj de prueba.

## Assumptions

- Como valores iniciales de diseño, el prototipo muestra 5, 35 e ilimitado. Cupos y precios deben ser configurables y confirmarse comercialmente antes de publicar.
- El alcance de lectura durante la mora y la continuidad de las solicitudes existentes son decisiones propuestas. Usa módulos de la spec 003 y el portal de la spec 006.
