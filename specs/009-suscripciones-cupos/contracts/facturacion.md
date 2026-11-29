# API de facturación

`GET /billing/access` devuelve estado efectivo, modalidad, plan, fechas, pacientes activos y causa de acceso con identidad derivada de sesión profesional. `GET /billing/plans` ofrece el catálogo publicado. El cupo se aplica a `POST /patients` y a la reactivación con `PATCH /patients/{patientId}/active-status`. Al superar el límite, ambas operaciones responden 409 `PATIENT_LIMIT_REACHED`.

Las altas de cobros recurrentes, los webhooks y los cambios de medios de pago siguen en el [contrato propuesto](../../contrato-api-propuesto.md#suscripciones).
