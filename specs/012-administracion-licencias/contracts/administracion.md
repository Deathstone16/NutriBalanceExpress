# Contratos de la primera entrega

Administración usa `POST /admin/auth/login` con email, contraseña y TOTP. La sesión administrativa dura 15 minutos. Las escrituras requieren cookie y CSRF. Las rutas protegidas verifican el rol y el segundo factor. [Modelo comercial](../modelo-comercial.md)

`POST /admin/clinics` acepta `name`, `idempotencyKey` UUID e `invitation` opcional con correo y nombre. Responde 201 al crear y 200 al reintentar el mismo alta. El reintento devuelve el consultorio creado y el correo se puede reenviar desde la invitación. Consultorios y cuentas admiten `q`, `status`, `page` y `pageSize`. El correo apunta a `/activar-cuenta`, donde se define la contraseña con un token de un solo uso.

`GET /admin/commercial-plans` lista los planes. Los precios usan `mode`, `currency`, `amountMinor`, `intervalMonths` para suscripción o `termDays` para licencia, y `effectiveAt`. Las licencias usan `planId`, `startsAt`, `endsAt`, `idempotencyKey` y una venta registrada (`saleReference` y `currency`) o un motivo de cortesía (`courtesyReason`). El plazo del precio se obtiene de las fechas. La actualización usa `action`, `version`, `reason` y fechas si corresponde. La emisión conserva el precio y el plan acordados.

`GET /billing/access` devuelve estado efectivo de la profesional. El estado puede ser `legacy`, `pending`, `active`, `read_only` o `suspended`. La ruta permite consultar el estado durante la regularización.

El panel `/admin` consume estas operaciones. El historial del panel se limita a altas, invitaciones, cuentas y licencias del consultorio. [OpenAPI vigente](../../../docs/api/openapi.json)
