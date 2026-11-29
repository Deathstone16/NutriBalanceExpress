# Modelo comercial y contrato candidato

[Spec 012](spec.md) · [Suscripciones y cupos](../009-suscripciones-cupos/spec.md) · [Arquitectura de API](../arquitectura-api.md)

## Cuenta, consultorio y derecho de uso

El correo identifica a la profesional. El consultorio identifica al cliente de NutriBalance y es el titular del plan. La licencia se vincula al consultorio desde el panel. La profesional recibe una invitación de cuenta, y una vez activada usa su sesión habitual. Este diseño permite reemplazar a una profesional sin trasladar la licencia, mover fichas ni cambiar quién compró el servicio.

Desde el detalle del consultorio, el administrador puede ver su equipo y usar **Agregar profesional** cada vez que necesite incorporar a alguien. Cada integrante usa su correo, invitación y sesión. El equipo autorizado comparte las fichas del consultorio y el cupo de pacientes de su licencia o suscripción.

El backend resuelve un único derecho comercial efectivo por consultorio. Suscripción y licencia consumen el catálogo de la spec 009. Cada contratación registra la revisión del plan acordada, junto con el cupo y los módulos que le corresponden, para que un cambio de catálogo no se aplique silenciosamente a contratos anteriores. El derecho se calcula del lado servidor y el panel muestra el mismo resultado que usan las rutas clínicas y la agenda.

| Modalidad | Cómo se habilita | Cómo se mantiene |
| --- | --- | --- |
| Suscripción | Se vincula al consultorio y se aplica cuando la integración verifica el período autorizado según la spec 009. | Renovaciones y cobro recurrente conciliados con el proveedor. Ante mora se aplica la gracia definida en la spec 009. |
| Licencia temporal | Una venta de pago único comprobada o una cortesía justificada habilita un intervalo de uso. | Vigente en `inicio ≤ ahora < fin`. Una prórroga requiere una acción explícita y conserva la vigencia anterior en el historial. |
| Licencia sin vencimiento | Se emite con fecha de inicio y sin fecha de fin. | El acceso continúa mientras la licencia siga vigente. Al revocarla, se registra fecha, actor y motivo. |
| Plan Inicial | Se asigna explícitamente al activar o al cambiar la condición comercial del consultorio. | Su cupo se aplica al crear o reactivar pacientes, con la política de datos de la spec 009. |

El estado de la cuenta y el comercial se administran por separado. Una cuenta suspendida pierde autorización incluso con el plan al día. Una suspensión de consultorio prevalece sobre un cobro o una licencia aprobada y permite seguir conciliando cobros desde administración. Una vez levantada, se vuelve a calcular el derecho a partir de los datos comerciales actuales. Los registros migrados mantienen su situación anterior hasta asignarles una condición comercial explícita durante el corte.

## Precios administrados

El administrador autorizado configura un precio por plan, modalidad y moneda. Un plan puede tener un precio mensual de suscripción y un importe de pago único por cada vigencia de licencia que el negocio ofrezca. El precio se puede preparar como borrador y publicar con fecha efectiva. El sistema evita vigencias activas superpuestas para la misma oferta y audita quién publica el cambio.

El servidor determina el precio vigente al generar una operación comercial y guarda la revisión de precio, importe y moneda de esa operación. La confirmación del cobro usa esos valores. Un precio nuevo del catálogo se aplica a las nuevas ventas desde su vigencia. Si se quiere cambiar el importe de próximas renovaciones de una suscripción activa, el administrador lo programa como una operación aparte y su aplicación depende de la confirmación del proveedor.

## Estados y transiciones

| Cambio | Regla de acceso |
| --- | --- |
| Cuenta invitada → activa | La destinataria consume una invitación vigente y configura sus credenciales. La aceptación revalida estado y consultorio. |
| Cuenta activa → suspendida | Revocar sesiones activas y rechazar operaciones posteriores de esa cuenta. Otras cuentas autorizadas del consultorio siguen su propio estado. |
| Sin plan → compra pendiente | La profesional puede consultar su estado comercial. Las funciones clínicas se habilitan cuando exista un derecho válido. |
| Licencia programada → vigente | Aplicar el plan al alcanzar el inicio y comprobar que la modalidad anterior haya finalizado. |
| Licencia vigente → vencida o revocada | Mantener la ficha en solo lectura para actores autorizados y aplicar las reglas públicas de solicitudes existentes de la spec 009. |
| Suscripción vigente → en gracia → solo lectura | Aplicar los plazos de la spec 009. Regularizar vuelve a habilitar el acceso si el consultorio y la cuenta están activos. |
| Suscripción → licencia | Registrar el cambio y la fecha acordada. Confirmar la baja del cobro recurrente con el proveedor y conservar el acceso ya pagado hasta el fin del período cubierto. Activar la licencia al llegar su fecha efectiva. |
| Licencia → suscripción | Preparar el cambio conservando la licencia actual. Aplicar el cambio cuando coincidan la fecha efectiva y la confirmación del primer período recurrente. Coordinar el primer cobro con esa fecha. |

Si el proveedor tarda en confirmar, el cambio queda pendiente y el acceso se sigue calculando con la modalidad anterior y su vigencia. Mantener como máximo un derecho efectivo y un cambio programado por consultorio. Si dos operadores intentan reemplazar el mismo derecho, aplicar uno y devolver un conflicto recuperable al otro. Los webhooks tardíos actualizan su operación de origen y pueden generar una revisión de facturación.

## Cobro y conciliación

1. Registrar una operación comercial para un consultorio, modalidad y revisión de plan. Mantener el importe y moneda acordados cuando haya un pago. Para una cortesía, registrar un motivo distinto de una referencia de venta.
2. En la primera entrega, el operador verifica la venta de licencia fuera del panel y registra su referencia para emitirla. El flujo recurrente reutiliza Suscripciones de Mercado Pago de la spec 009. Para automatizar el pago único, Checkout Pro es una opción para una entrega posterior. [Suscripciones de Mercado Pago](https://www.mercadopago.com.ar/developers/es/docs/subscriptions/overview) · [Checkout Pro](https://www.mercadopago.com.ar/developers/es/docs/checkout-pro-preferences/overview)
3. Verificar en el servidor cualquier resultado automatizado y asociarlo con la operación local. Comprobar proveedor, referencia, importe y moneda registrados. Procesar una notificación repetida una sola vez. Si el proveedor informa un resultado tardío, conciliarlo por referencia y período antes de actualizar el derecho. La vuelta del navegador sirve para consultar la operación pendiente.
4. Registrar devoluciones o contracargos contra la venta que originó la licencia y abrir revisión. La acción de revocar el acceso tiene su propio motivo e historial.

La reactivación, prórroga y corrección conservan la operación original. Un intento repetido con la misma identidad de operación devuelve el mismo resultado. La misma referencia confirmada de venta queda vinculada a una sola emisión.

## API administrativa candidata

| Operación bajo `/api/v1` | Responsabilidad |
| --- | --- |
| `GET/POST /admin/clinics` y `GET /admin/clinics/{clinicId}` | Listar, crear y consultar el consultorio con su información operativa y comercial. El alta puede incluir la invitación de una primera profesional. |
| `GET/POST /admin/clinics/{clinicId}/invitations` | Consultar y emitir invitaciones de cuenta profesional en ese consultorio. |
| `POST /admin/invitations/{id}/resend`, `POST /admin/invitations/{id}/revoke` y `POST /auth/invitations/accept` | Reenviar o revocar desde administración. La ruta pública consume el enlace válido bajo los controles del flujo de activación. |
| `GET /admin/accounts?clinicId={clinicId}`, `PATCH /admin/accounts/{id}/status` y `PATCH /admin/clinics/{id}/status` | Consultar el equipo y sus estados, suspender y reactivar con motivo. Resolver el efecto sobre la siguiente operación autorizada. |
| `GET/POST /admin/clinics/{clinicId}/licenses` y `PATCH /admin/licenses/{id}` | Listar y emitir licencias. Modificar vigencia o revocar de forma autorizada con motivo y control de concurrencia. |
| `GET /admin/clinics/{clinicId}/billing` y `GET/POST /admin/clinics/{clinicId}/commercial-transitions` | Mostrar suscripción, licencia, próximo vencimiento y derecho efectivo. Programar y seguir cambios de modalidad. |
| `POST /admin/clinics/{clinicId}/subscription-actions` | Solicitar pausa, cancelación o reactivación de la suscripción. Informar la fecha efectiva y mantener la operación pendiente hasta que el proveedor la confirme. |
| `GET/POST /admin/commercial-plans/{planId}/prices` y `POST /admin/prices/{id}/publish` | Consultar revisiones, preparar un precio para suscripción o licencia y publicarlo con vigencia y registro de auditoría. |
| `GET /admin/clinics/{clinicId}/audit-events` y `GET /billing/access` | Entregar el historial operativo al administrador y una proyección del estado comercial a la profesional de su propio consultorio. |

Las rutas administrativas requieren rol de plataforma, segundo factor y autorización explícita por operación. El rol administrativo carece de una pertenencia clínica implícita. Las escrituras desde el navegador mantienen CSRF. La activación verifica el token de invitación, vigencia, destinataria y estado antes de establecer la cuenta. Los tokens se guardan como resúmenes, tienen un solo uso y se consumen junto con la activación. La API limita intentos y usa respuestas genéricas ante tokens inválidos. La API deduplica mutaciones de alta o de venta y responde `409` si cambia el contenido asociado a una misma operación o si otro operador ocupa el derecho. El detalle administrativo omite datos clínicos, secretos y credenciales de facturación. [Control de funciones administrativas de OWASP](https://api-security.owasp.org/editions/2023/en/0xa5-broken-function-level-authorization/)
