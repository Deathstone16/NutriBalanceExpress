# Matriz de acceso vigente

| Acceso | Operaciones |
| --- | --- |
| Público de lectura | `GET /auth/csrf`, `GET /availability`. |
| Público con sesión CSRF | `POST /auth/login`, `POST /appointment-requests`, `POST /appointment-requests/confirm-email`, `POST /appointment-requests/resend-confirmation`. |
| Sesión propia | `GET /auth/me`, `POST /auth/logout` con CSRF. |
| Profesional | `GET/POST /patients`, `GET/PATCH /patients/{patientId}`, `GET/POST /patients/{patientId}/consultations`, `GET/POST /appointments`, `GET/PATCH /appointments/{appointmentId}`. |
| Profesional, ficha ampliada | `GET/PATCH /patients/{patientId}/clinical-history`, `GET/POST /patients/{patientId}/family-history`, `PATCH /patients/{patientId}/family-history/{id}`. |
| Profesional, mediciones | `GET/POST /patients/{patientId}/measurements`, `PATCH /patients/{patientId}/measurements/{measurementId}`, `GET /patients/{patientId}/measurement-trends`. |

Todas las mutaciones existentes verifican CSRF. Las operaciones profesionales comprueban el rol vigente del usuario de la sesión. Sesión ausente o vencida devuelve `401`. La identidad y las operaciones profesionales también devuelven `401` si la cuenta ya no existe. Se conserva el cierre de la propia sesión con CSRF. Un usuario autenticado con otro rol recibe `403` en operaciones profesionales. Las operaciones desconocidas devuelven `404`. El preflight se mantiene en el middleware CORS y `HEAD` de las lecturas sigue el acceso de `GET`.

Las rutas profesionales restringen datos al consultorio actual de la cuenta. Los identificadores ajenos se tratan como recursos inexistentes. Los listados se filtran antes de paginar. La disponibilidad, la reserva pública, el reenvío y la confirmación de turnos de API v1 usan el consultorio inicial.
