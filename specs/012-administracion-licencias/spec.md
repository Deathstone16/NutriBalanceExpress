# Panel administrador, cuentas y licencias

**Spec** `012-administracion-licencias` · **Fecha** 2026-11-28 · **Estado** Borrador

NutriBalance se vende como suscripción recurrente o licencia por pago único. El operador de la plataforma necesita un panel separado para dar de alta consultorios y cuentas, gestionar el acceso comercial y resolver cambios con trazabilidad. [Modelo comercial y contrato candidato](modelo-comercial.md)

**Base transversal** Esta spec reutiliza el catálogo, cupos y cobros recurrentes de la spec 009. La spec 011 aporta autenticación, revocación y auditoría. El acceso de paciente sigue su propio flujo de la spec 006. [Suscripciones](../009-suscripciones-cupos/spec.md) · [Seguridad](../011-seguridad-api/spec.md) · [Portal](../006-portal-paciente/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Dar de alta un consultorio y agregar profesionales (P1)

Como administrador de plataforma quiero crear un consultorio e invitar a una o más profesionales para que cada una acceda con su propia cuenta a los datos del consultorio que le corresponden.

**Prueba independiente** Crear un consultorio desde el panel, invitar a dos profesionales en momentos distintos y comprobar el acceso con cada cuenta.

1. Dada un alta aprobada, el administrador puede crear el consultorio y agregar a la primera profesional en ese momento o más adelante. La invitación vincula una cuenta a ese consultorio y la profesional configura su acceso mediante el enlace.
2. Dado un consultorio que ya tiene una profesional, al agregar otra con un correo distinto, ambas pueden entrar con sus cuentas y operar sobre las fichas del consultorio según sus permisos. Comparten el mismo plan y cupo comercial.
3. Dados dos intentos equivalentes de alta o un reenvío para la misma profesional, queda una sola cuenta para ese correo. Al reenviar, el enlace anterior deja de servir.
4. Dado un correo asociado a un consultorio diferente, el panel indica un conflicto para revisión. La cuenta conserva su pertenencia.
5. Al suspender una cuenta, sus sesiones dejan de autorizar operaciones y las otras profesionales conservan el acceso que les corresponde. Reactivarla permite volver a iniciar sesión según la situación comercial del consultorio.

### Historia 2 · Emitir una licencia de pago único (P1)

Como administrador quiero conceder una licencia a un consultorio y elegir el plan y su vigencia para habilitar una venta que se cobra una vez.

**Prueba independiente** Registrar una venta de prueba, emitir una licencia temporal, avanzar el reloj y verificar el acceso antes y después del vencimiento.

1. Dada una venta registrada, al emitir la licencia se habilitan los módulos y el cupo del plan a partir de la fecha efectiva. La licencia está vinculada al consultorio y el servicio carece de cobro automático para esa modalidad.
2. Dada una licencia con fecha de fin, el acceso pasa a solo lectura al alcanzar ese instante. Dada una licencia sin vencimiento, el acceso permanece vigente mientras no se revoque.
3. Dada una licencia vigente, el administrador puede corregir su vigencia, prorrogarla o revocarla indicando el motivo. El historial conserva el actor y el cambio.
4. Dada una solicitud de emisión repetida, se recupera la licencia original. Si se intenta usar la misma referencia de venta para otra emisión, el sistema detiene el cambio e informa el conflicto.

### Historia 3 · Operar una suscripción y cambiar la modalidad (P2)

Como administrador quiero ver el estado de una suscripción y programar un cambio a licencia o a suscripción para mantener claros los permisos y próximos cobros de cada consultorio.

**Prueba independiente** Procesar una renovación confirmada, una mora y un cambio de modalidad con eventos ficticios del proveedor.

1. Dada una suscripción pendiente, el acceso asociado al plan se habilita al verificar el pago o período autorizado según la spec 009.
2. Dado un consultorio que cambia de suscripción a licencia, la licencia entra en vigor en la fecha acordada una vez confirmada la finalización de la recurrencia. Durante el cambio existe una sola modalidad comercial efectiva.
3. Dados avisos repetidos o atrasados, una notificación de una suscripción anterior conserva el acceso de la licencia vigente y se registra para conciliación si representa un cobro inesperado.
4. Dada una cuenta con acceso suspendido administrativamente, regularizar un pago actualiza la facturación y la suspensión sigue vigente hasta que un administrador autorizado la levante.

### Historia 4 · Supervisar la operación desde el panel (P2)

Como administrador quiero administrar los precios del catálogo, encontrar cuentas y consultorios, ver su estado comercial y actuar sobre casos pendientes.

**Prueba independiente** Publicar precios para ambas modalidades, revisar dos consultorios ficticios y acceder al panel desde varios roles.

1. Un administrador con segundo factor puede filtrar por estado de cuenta, modalidad, estado de licencia o suscripción y próximo vencimiento. El detalle muestra la causa del estado actual y las acciones disponibles.
2. Una profesional o un paciente intenta acceder a funciones de administración y recibe un rechazo. Una cuenta habilitada como administradora solo accede a información operativa y comercial.
3. Dada una activación, revocación o corrección de vigencia, el registro muestra quién hizo el cambio, cuándo, a qué consultorio y por qué.
4. Dado un plan con suscripción mensual y licencia de pago único, el administrador puede publicar un precio distinto para cada modalidad. A partir de la vigencia, las nuevas contrataciones toman el precio publicado. Cada operación previa conserva su importe acordado.

### Edge Cases

- Las fechas son instantes exactos. Una licencia temporal está habilitada a partir de su inicio y hasta antes de su fin. La fecha de inicio debe preceder a la de fin.
- Dos solicitudes simultáneas de alta, activación o cambio comercial deben dejar un estado válido. Un cambio pendiente puede cancelarse o fallar sin perder el contrato de origen.
- Un alta con plan pendiente puede completar la activación de cuenta y consultar su estado. Operar con datos clínicos requiere un acceso comercial efectivo.
- Una licencia vence o se revoca sin borrar pacientes ni consultas. Cuando el consultorio pasa a solo lectura se aplica la continuidad pública prevista en la spec 009 para solicitudes existentes.
- La suspensión administrativa del consultorio prevalece ante cualquier estado de cobro o licencia. Bloquea las operaciones clínicas y las mutaciones de agenda pública del consultorio. El operador puede revisar el caso y se conserva la conciliación de pagos.
- Un rechazo, devolución o contracargo del pago único se vincula a la venta original. Debe poder revisarse y aplicar una revocación explícita con motivo registrado.
- Un fallo de correo mantiene el alta y la invitación disponible para reenvío. La respuesta distingue ese fallo de la creación de la cuenta.
- Las cuentas existentes conservan su consultorio y su acceso mediante una política de transición identificable antes de habilitar las nuevas restricciones.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Proveer un panel para administración de plataforma con áreas de consultorios y cuentas, licencias y suscripciones, e historial. Permitir búsqueda y filtrado con paginación.
- **FR-002** Exigir una identidad administrativa explícita, segundo factor y autorización por operación. Impedir que un profesional o paciente obtenga ese rol mediante registro, invitación o edición de perfil. La administración contiene datos operativos y comerciales.
- **FR-003** Permitir crear un consultorio y agregarle varias cuentas profesionales con invitaciones individuales, tanto al darlo de alta como después. Conservar la identidad y pertenencia previas de cuentas existentes ante colisiones.
- **FR-004** Emitir invitaciones que venzan, permitan un solo uso y se puedan revocar o reenviar. La profesional establece sus credenciales en la activación.
- **FR-005** Permitir suspender y reactivar cuentas y consultorios con motivo registrado. La suspensión de una cuenta corta sus sesiones y la suspensión de un consultorio corta las operaciones de ese consultorio.
- **FR-006** Permitir elegir el plan y emitir una licencia vinculada al consultorio. Soportar fecha de inicio y vigencia temporal o sin vencimiento. Conservar referencia de la venta o justificación de cortesía.
- **FR-007** Gestionar cambios de fecha, prórrogas, revocaciones y estados derivados de licencia. Los cambios conservan el historial y recalculan el efecto sobre los permisos.
- **FR-008** Visualizar la suscripción recurrente y sus estados mediante la integración de la spec 009. Las acciones de pausa, cancelación o cambio de cobro deben mostrar la confirmación del proveedor antes de declararse completadas.
- **FR-009** Resolver permisos y cupos en un único estado efectivo del consultorio a partir de su cuenta, suspensión, plan y modalidad autorizada. Aplicar esa decisión en el servidor y compartirla con el panel y las funciones clínicas.
- **FR-010** Evitar modalidades comerciales simultáneas. Admitir un cambio programado con fecha efectiva y verificar la finalización del cobro anterior antes de aplicar la modalidad nueva.
- **FR-011** Conciliar cada pago o evento del proveedor con su consultorio, operación y modalidad. Procesar reintentos de manera idempotente y preservar el estado comercial de mayor vigencia ante eventos atrasados.
- **FR-012** Auditar altas, invitaciones, activaciones, suspensiones y cambios comerciales con fecha, actor, consultorio, resultado y motivo cuando corresponda. Proteger el registro y mantenerlo libre de credenciales, datos de tarjeta y contenido clínico.
- **FR-013** Preservar los datos y vínculos actuales durante la adopción del nuevo control. Poder identificar los consultorios migrados y revisar su condición comercial antes del corte.
- **FR-014** Permitir que un administrador autorizado publique precios versionados por plan y modalidad, con importe, moneda y fecha de vigencia. Registrar la frecuencia para suscripciones y el plazo ofrecido para licencias. Usar el precio vigente en nuevas ventas y guardar el importe acordado en cada operación. Gestionar un cambio de precio de renovaciones activas como una acción separada, con vigencia futura y confirmación del proveedor.

### Key Entities *(include if feature involves data)*

- **Consultorio y cuenta profesional** con pertenencia, estado y condición comercial efectivos.
- **Cuenta administradora e invitación** con autorizaciones, destinatario, vencimiento y estado de activación.
- **Plan comercial** compartido por suscripción y licencia, con módulos y cupos.
- **Precio de catálogo** vinculado al plan y a la modalidad, con moneda, vigencia y frecuencia o plazo según corresponda.
- **Suscripción** con proveedor, estado, referencia y período cubierto.
- **Licencia** con plan, origen de venta o cortesía, vigencia y estado.
- **Cambio de modalidad** con origen, destino, fecha efectiva y estado de conciliación.
- **Operación comercial y auditoría** con referencia de venta, actor, cambios y resultado.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Los reintentos y altas simultáneas de prueba producen un único consultorio por operación y una cuenta por correo. La prueba de dos profesionales confirma dos accesos independientes bajo el mismo plan y cupo.
- **SC-002** Todos los casos de licencia temporal, sin vencimiento, prorrogada y revocada devuelven el estado esperado antes, durante y después de cada límite de vigencia.
- **SC-003** En todas las pruebas de cambio comercial existe como máximo una modalidad efectiva. Los eventos repetidos o tardíos producen un único efecto y no desplazan el contrato vigente.
- **SC-004** Todas las operaciones administrativas de prueba respetan rol y segundo factor. Los perfiles administrativo y clínico reciben exclusivamente los datos de su ámbito.
- **SC-005** El historial de prueba puede reconstruir cada alta, cambio sensible o revocación desde el actor hasta el resultado. La migración de prueba conserva todas las fichas y consultas de la muestra.
- **SC-006** En pruebas, cada contratación toma el precio de su modalidad y fecha. Publicar un precio afecta las nuevas ventas dentro de su vigencia y aplicar un cambio a renovaciones exige una operación separada.

## Assumptions

- La unidad de compra es el consultorio. Una licencia queda ligada a su identificador y se aplica a las cuentas autorizadas de ese consultorio.
- La primera entrega usa altas por invitación y emisión administrativa de licencias con referencia de venta ya comprobada. La automatización de un checkout de pago único puede añadirse con la misma regla de emisión. La suscripción recurrente se integra con la spec 009.
- Se proponen licencias temporales y sin vencimiento. Precios, plazos de venta, soporte y condiciones de devolución se acuerdan antes de comercializar.
- El plan Inicial es una concesión explícita o un cambio comercial programado. Al vencer o revocarse una licencia, el estado propuesto es solo lectura hasta que se regularice o se otorgue un plan aplicable.
- El primer administrador se habilita mediante un flujo operativo controlado, con segundo factor. El panel comienza administrando cuentas profesionales. Cuentas de pacientes y administración de roles privilegiados tienen flujos propios.
