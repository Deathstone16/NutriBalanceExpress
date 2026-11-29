# Contrato vigente · Corte de agenda configurable

Base: `/api/v1`. Esta entrega conserva rutas, campos y política central de seguridad. Los cuerpos y queries continúan siendo estrictos: no se agregan `clinicId`, duración, modalidad ni motivo.

| Operación | Entrada conservada | Respuesta y comportamiento |
| --- | --- | --- |
| `GET /availability` | `date=YYYY-MM-DD` | `{ date, timeZone, slots: [{ startsAt, endsAt }] }`; instantes UTC, sin identificadores ni datos de pacientes. Zona, franjas y duración provienen del consultorio inicial. Fecha entre hoy local y 60 días inclusive. |
| `POST /appointment-requests` | `contactName`, `contactPhone`, `contactEmail`, `contactDocumentNumber`, `startsAt` con offset | 201 con recibo existente: `id`, `startsAt`, `endsAt`, `status`, `emailConfirmationRequired`, `confirmationExpiresAt`. Duración efectiva de configuración. Sigue pendiente hasta el flujo de confirmación existente. |
| `POST /appointment-requests/confirm-email` | `token` | Mantiene confirmación de correo, vencimiento y respuesta existente; no altera duración. |
| `POST /appointment-requests/resend-confirmation` | `id`, `contactEmail` opcional | Mantiene espera y vencimiento originales; el correo presenta fecha/hora en la zona vigente del consultorio inicial. |
| `POST /appointments` | `patientId`, `startsAt` con offset | 201, turno confirmado vinculado a paciente del consultorio de sesión y con duración base efectiva. |
| `GET /appointments` | `from`, `to`, `status?`, `patientId?`, `page?`, `pageSize?` | `{ data, meta }`, mismos campos y orden. Rango de 1 a 31 días en la zona del consultorio de sesión; sin agrupación nueva en este corte. |
| `GET /appointments/:appointmentId` | UUID | Turno existente tenant-scoped, mismos campos de respuesta. |
| `PATCH /appointments/:appointmentId` | `status`, `patientId?` | Mantiene transiciones, confirmación de correo y vínculo de paciente existentes. |

Un inicio futuro fuera de la grilla responde 400 `VALIDATION_ERROR`; un intervalo ocupado responde 409 `SLOT_UNAVAILABLE`. Los intervalos son semiabiertos `[inicio, fin)`, de modo que dos reservas contiguas son admisibles. Las solicitudes vencidas sin correo confirmado y los turnos cancelados liberan su intervalo. Las fechas e intervalos ya persistidos no se recalculan al editar preferencias.

El público v1 no acepta identificadores de consultorio ni cambia su destino histórico. La autorización de rutas profesionales obtiene consultorio de la sesión. Los cambios de campos, agenda agrupada, recordatorios y asistencia declarada requieren una ampliación contractual futura y permanecen pendientes en [tasks.md](../tasks.md).
