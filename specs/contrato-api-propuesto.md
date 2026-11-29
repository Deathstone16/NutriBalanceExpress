# Contrato de API propuesto

Las rutas de este documento son candidatas bajo `/api/v1`. Las tablas vinculan cada capacidad con su operación y dejan explícitas las reglas que debe cumplir. La sección de cada feature remite al borrador de Spec Kit que define los escenarios de aceptación.

La API objetivo es HTTP REST en Express como monolito modular. Express accede a Supabase PostgreSQL desde el servidor y el navegador consume la API a través del gateway. El contrato versionado en OpenAPI y el traslado de datos corresponden a la spec 010. La matriz de acceso y las pruebas de seguridad corresponden a la 011. [Decisión de arquitectura](arquitectura-api.md) · [Spec 010](010-arquitectura-api-supabase/spec.md) · [Spec 011](011-seguridad-api/spec.md)

## Reglas compartidas

- Preservar los contratos existentes de autenticación profesional, pacientes, consultas, disponibilidad, solicitud pública, confirmación, reenvío y turnos internos. Los campos nuevos son opcionales para los clientes actuales. Migrar datos incompletos sin inventar valores clínicos. [Contrato vigente](https://github.com/Deathstone16/NutriBalanceExpress/blob/main/docs/api/contrato-api-frontend.md) · [Backend en main](https://github.com/Deathstone16/NutriBalanceExpress/blob/main/backend/src/app.ts)
- Reusar la sesión profesional, CSRF en mutaciones del navegador, el sobre de errores y la paginación vigentes. Comprobar autorización por consultorio, paciente y recurso en cada lectura o escritura. Resolver al paciente del portal desde la sesión. Usar `401` para sesión ausente, `403` para permisos de función, `404` para recursos ajenos u ocultos y `409` para conflictos como versiones obsoletas, solapamientos o cupo agotado.
- Registrar en OpenAPI el actor, los campos aceptados y visibles, y los mecanismos de autenticación para cada operación. Responder `429` con indicación de reintento cuando se supere el límite. Verificar casos de acceso denegado por rol, titularidad y consultorio, incluido el acceso por descarga o exportación.
- En listados, aplicar filtros antes de paginar y devolver orden estable con un identificador como desempate. Usar fechas civiles del consultorio en filtros diarios e instantes ISO 8601 con zona para eventos y horarios.
- Mantener historiales sensibles y archivos fuera de cachés compartidas, y registrar el identificador de petición y el resultado sin copiar contenido clínico, enlaces de acceso o credenciales en los registros operativos.
- El gateway Next limita hoy rutas y métodos y espera JSON. Incorporar las rutas propuestas explícitamente y coordinar el transporte autorizado de archivos y el ingreso del webhook. Mantener límites y errores del JSON actual. [Gateway en main](https://github.com/Deathstone16/nutribalance-tp-web/blob/main/lib/server/express-gateway.ts)
- En documentos, foto de perfil y diario, autorizar la carga para un recurso y comprobar tipo real, tamaño y disponibilidad antes de publicar. La API coordina la carga y su finalización sin codificar archivos dentro del JSON general. La descarga comprueba sesión, permiso, publicación y vigencia al momento de servir el archivo.

## Ficha clínica

[Spec 001](001-ficha-clinica/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/PATCH /patients/{patientId}/clinical-history` | Anamnesis ampliada con `nutritionalDiagnosis`, `pathologies`, `intolerances`, `foodRecall24h` y versión de edición. Mantener una sola fuente para antecedentes, alergias y medicación ya presentes en el paciente. |
| `GET/POST /patients/{patientId}/family-history` y `PATCH /patients/{patientId}/family-history/{id}` | Listar, crear, corregir o archivar antecedentes individuales. Validar que el antecedente pertenece a la ficha. |
| `GET/PATCH /patients/{patientId}/consultations/{consultationId}/private-note` | Guardar y consultar la nota profesional sin modificar el motivo, objetivo o indicaciones de la consulta original. |
| `GET/POST /patients/{patientId}/goals` y `PATCH /patients/{patientId}/goals/{goalId}` | Texto, estado y visibilidad explícita. Los objetivos existentes como texto de consulta permanecen en su historial. La proyección para el portal solo incluye objetivos activos compartidos. |
| `GET /patients/{patientId}/clinical-history/export` | Generar el documento clínico profesional con el paciente, anamnesis, consultas y fecha de generación. Registrar quién realizó la exportación e impedir respuestas cacheadas. |

## Mediciones

[Spec 002](002-mediciones-evolucion/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/POST /patients/{patientId}/measurements` y `PATCH /patients/{patientId}/measurements/{id}` | Fecha de control, origen, `consultationId` opcional y campos por unidad en kg, cm y porcentaje. Guardar el nivel de grasa visceral con su escala cuando se conozca. Comprobar que la consulta corresponde al paciente y mantener como máximo una medición estructurada por consulta. |
| `GET /patients/{patientId}/measurement-trends?from&to` | Combinar controles estructurados y mediciones históricas sin duplicar la consulta vinculada. Responder serie ordenada, conteo, IMC cuando corresponda y diferencias de peso. Definir en el contrato final la precisión pública y los límites de cada unidad. |
| `GET/PATCH /patients/{patientId}/measurement-interpretation` | Guardar texto, autor, fecha y versión de la interpretación de seguimiento. |
| `GET /clinical-metrics/measurement-activity?months=6` | Admitir 6 o 12 meses. Devolver pacientes únicos con controles por mes y total de pacientes únicos del período. |

## Consultorio

[Spec 003](003-consultorio-modulos-avisos/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/PATCH /clinic/settings` | Configuración de sede, zona, duración, modalidades, enlace remoto y franjas semanales por día. Validar intervalos y rechazar una actualización incompleta o incompatible. Aplicar por defecto el horario vigente hasta configurar otro. |
| `GET/PATCH /professional/profile` y `POST /professional/profile/photo` | Identidad profesional, matrícula, especialidad y foto. Entregar al perfil privado y exponer a otras funciones solo los campos permitidos. |
| `GET/PATCH /clinic/modules` | Preferencia por módulo, estado efectivo y razón de restricción. La comprobación efectiva se hace también en las operaciones especializadas. |
| `GET /notifications?unread` y `PATCH /notifications/read-state` | Consultar avisos paginados con `unreadCount` y marcar uno, varios o todos como leídos para la sesión profesional. Cada evento de dominio se deduplica por identidad y destinatario. |
| `GET /patients?q=` existente | Usar su búsqueda para el acceso rápido desde distintas secciones. La búsqueda por cobertura y filtros administrativos corresponde a 007. |

## Documentos

[Spec 004](004-documentos-laboratorios/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/POST /patients/{patientId}/documents` y `POST /patients/{patientId}/documents/{id}/complete` | Listar por tipo o iniciar carga privada. Finalizar verificando el objeto cargado, titular, propósito, tamaño y formato. Una carga incompleta queda fuera del listado utilizable. |
| `GET /patients/{patientId}/documents/{id}/download` | Descargar tras verificar acceso al paciente y vigencia del archivo. La sesión de paciente usa la ruta del portal. |
| `GET/PATCH /patients/{patientId}/food-plan` | Leer o cambiar el puntero al plan vigente. Recibir identidad del documento y versión esperada. El retiro despublica el plan y el cambio de versión es atómico. |
| `GET/POST /patients/{patientId}/lab-orders` y `GET /patients/{patientId}/lab-orders/{id}/download` | Emitir y recuperar una orden con determinaciones, fecha, paciente e identidad profesional al emitir. La integración de firma digital se planifica una vez definido su mecanismo de validación. |

## Agenda

[Spec 005](005-agenda-recordatorios/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET /availability`, `POST /appointment-requests` y `POST /appointments` existentes | Usar una regla común para franjas y solapamiento. La configuración inicial ofrece los turnos actuales de 30 minutos. Después de cambiarla, disponibilidad y alta usan la duración base configurada sin requerir campos nuevos de los clientes actuales. Los turnos internos admiten modalidad, motivo y duración cuando se informen y estén permitidos. |
| `GET /appointments?from&to` existente con agrupación y filtro `reminderStatus` opcionales | Preservar el listado actual. Exponer en modalidad diaria intervalos, bloque horario, modalidad, motivo y estados de asistencia y recordatorio. No exponer datos clínicos en disponibilidad pública. |
| `GET /appointments/{id}/reminder-draft` y `PATCH /appointments/{id}/reminder` | Preparar el mensaje con datos mínimos de la cita y normalizar el teléfono. Registrar el envío manual en una acción separada e idempotente. |
| `PATCH /appointments/{id}/attendance-confirmation` | Registrar o retirar confirmación de asistencia y su fecha. Mantenerla separada de verificación de correo y del estado de turno `attended`. |

Evaluar el intervalo como `[inicio, fin)`. La disponibilidad mostrada puede cambiar hasta guardar. Hacer la verificación definitiva al escribir con una garantía común para altas públicas e internas. Las solicitudes vencidas o canceladas liberan el intervalo. Un cambio de horario conserva las reservas existentes y modifica las que se pueden tomar en adelante.

## Portal

[Spec 006](006-portal-paciente/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `POST /patients/{patientId}/portal-invitations` y `PATCH /patients/{patientId}/portal-access` | Emitir o revocar acceso desde la cuenta profesional. Registrar invitación limitada, consumirla una sola vez y revocar la sesión al retirarse el vínculo. |
| `POST /portal/auth/activate`, `POST /portal/auth/login`, `GET /portal/auth/me` y `POST /portal/auth/logout` | Activación y sesión con alcance de paciente. Definir expiración y reemisión en el plan. Aplicar control de intentos, respuestas que no revelen cuentas y las protecciones de sesión para el navegador. |
| `GET /portal/me/goals`, `GET /portal/me/appointments`, `GET /portal/me/food-plan` y `GET /portal/me/food-plan/download` | Exponer solo la proyección permitida del paciente de la sesión. La descarga del plan vuelve a comprobar publicación y acceso. |
| `GET/POST /portal/me/food-diary` y `POST /portal/me/food-diary/{id}/complete` | Inicio y finalización de foto privada, comida y nota. Emitir aviso al finalizar. Retirar acceso y programar eliminación de los archivos a los 30 días. |
| `GET /patients/{patientId}/food-diary`, `GET /patients/{patientId}/food-diary/{id}/photo` y `GET /portal/me/food-diary/{id}/photo` | Consulta profesional y descarga por sesiones autorizadas con el mismo límite de retención. Las descargas comprueban titularidad, visibilidad y vencimiento. |

## Cobranzas

[Spec 007](007-coberturas-cobranzas/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/PATCH /patients/{patientId}/coverage` y `GET/PATCH /appointments/{id}/coverage` | Afiliación de la ficha y proyección histórica por atención, con estado de autorización. Usar estado no aplicable para particular y guardar referencia del token con acceso restringido cuando sea necesaria. |
| `GET/POST /patients/{patientId}/charges` y `GET/POST /patients/{patientId}/payments` | Usar importes exactos en centavos de ARS. Guardar paciente, tipo, turno o cargo relacionado, fecha y actor. Verificar en una misma operación el saldo disponible y el efecto del pago. |
| `POST /patients/{patientId}/payments/{id}/reversals` | Revertir por un movimiento trazable. Validar que no se haya revertido ni aplicado dos veces. En mutaciones de dinero, reusar el resultado con la misma clave de idempotencia y rechazar el mismo identificador con un contenido distinto. |
| `GET /billing/outstanding` y filtros de `GET /patients` | Obtener deudores, saldo por paciente y total del conjunto. Filtrar cobertura y deuda sobre pacientes y modalidad sobre su último turno activo, con orden determinista y sin filtrar de nuevo después de paginar. |
| `GET /billing/coverage-statements?coverageId&from&to` | Resumen interno por cobertura y período de atención. Incluir prestaciones efectivamente atendidas e importes separados. |

## Gestación

[Spec 008](008-control-gestacional/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET/POST /patients/{patientId}/pregnancy-episodes` y `PATCH /patients/{patientId}/pregnancy-episodes/{episodeId}` | Registrar, corregir o cerrar un episodio. Bloquear dos episodios activos concurrentes. Conservar la revisión de la fecha de referencia. |
| `POST /patients/{patientId}/pregnancy-episodes/{episodeId}/measurements` | Asociar una medición existente del mismo paciente, guardar edad gestacional del control y versión de la referencia cuando se pueda clasificar. |
| `GET /patients/{patientId}/pregnancy-episodes/{episodeId}/trend` | Serie por episodio, semanas y días, IMC cuando exista y resultado válido, sin datos o fuera de rango. Publicar clasificaciones solo después de comprobar con la profesional el origen, versión y casos esperados de cada tabla. |

## Suscripciones

[Spec 009](009-suscripciones-cupos/spec.md)

| Operación propuesta | Lógica |
| --- | --- |
| `GET /billing/plans` y `GET /billing/subscription` | Catálogo de planes, cuota en uso y límite, estado efectivo, vencimiento de gracia y permisos. Los valores comerciales son configurables. |
| `POST /billing/subscription/checkout` y `POST /billing/subscription/payment-method` | Iniciar la contratación mensual o la actualización del medio de pago en el proveedor para el consultorio activo. Guardar su referencia y usar el regreso del navegador para retomar el estado de la operación. |
| `POST /billing/webhooks/mercado-pago` | Validar las notificaciones según el mecanismo oficial disponible para la integración elegida y conciliar con los datos del proveedor antes de mutar estado. Procesar duplicados y eventos fuera de orden como operaciones idempotentes. Exponer solo esta ruta al proveedor mediante un ingreso dedicado con sus propios controles. |
| `PATCH /patients/{patientId}/active-status` | Desactivar o reactivar fichas. Aplicar cupo también al alta existente, con un único control transaccional por consultorio. |

Separar el pago de la suscripción del registro de cobros a pacientes. Durante la gracia conservar acceso de escritura. Al vencer, aplicar solo lectura clínica, permitir regularización y finalizar confirmaciones o reenvíos de solicitudes públicas ya iniciadas. Rechazar nuevas reservas con un resultado explícito mientras dure ese estado. Verificar plan vigente en las operaciones protegidas aunque lleguen por fuera de la interfaz. [Notificaciones de suscripciones](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/additional-content/your-integrations/notifications/introduction) · [Webhooks de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/additional-content/your-integrations/notifications/webhooks)

## Administración comercial

La spec 012 propone las rutas administrativas de altas, licencias y cambios de modalidad. Comparte catálogo y estado efectivo de acceso con la spec 009. El panel requiere autorización administrativa por operación y segundo factor. [Spec 012](012-administracion-licencias/spec.md) · [Modelo y rutas candidatas](012-administracion-licencias/modelo-comercial.md)
