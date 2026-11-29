# Contrato de anamnesis y antecedentes

| Ruta bajo `/api/v1/patients/{patientId}` | Comportamiento |
| --- | --- |
| `GET /clinical-history` | Devuelve `patientId`, `background`, `allergies`, `medication`, `nutritionalDiagnosis`, `pathologies`, `intolerances`, `foodRecall24h` y `version`. |
| `PATCH /clinical-history` | Acepta `version` requerida y al menos un campo editable. Datos de texto anulables. Texto vacío equivale a borrar un dato. Rechaza versiones obsoletas con `409 CLINICAL_HISTORY_CONFLICT`. |
| `GET /family-history` | Lista antecedentes activos con `data` y `meta`, usando `page` y `pageSize`. |
| `POST /family-history` | Crea un antecedente con `description` y `relationship` opcional. Devuelve `201`. |
| `PATCH /family-history/{id}` | Corrige `description` o `relationship`, o archiva con `archived: true`. Devuelve el registro resultante. Un reintento de archivo devuelve el mismo registro. Las ediciones posteriores al archivo devuelven 404. |

Un antecedente devuelve `id`, `description`, `relationship`, `archivedAt`, `createdAt` y `updatedAt`. El consultorio se resuelve desde la sesión. Las fichas fuera de ese alcance devuelven 404. Mutaciones con token CSRF. Los límites son 4000 caracteres para historia salvo recordatorio alimentario de hasta 8000, 500 para descripción y 80 para parentesco.

## Notas, objetivos y exportación

| Ruta bajo `/api/v1/patients/{patientId}` | Comportamiento |
| --- | --- |
| `GET/PATCH /consultations/{consultationId}/private-note` | Devuelve `consultationId`, `note` y `updatedAt`. PATCH recibe `note`, texto de hasta 8000 caracteres o `null` para borrar. |
| `GET/POST /goals` y `PATCH /goals/{goalId}` | Listar objetivos profesionales paginados. Crear con `description` y visibilidad privada inicial. Actualizar descripción, visibilidad o archivo. |
| `GET /clinical-history/export` | Adjuntar documento JSON con identidad, fecha, anamnesis, antecedentes, consultas y objetivos. Solo el personal profesional del consultorio puede descargarlo. Registrar auditoría al generar el documento. |

La proyección del portal se limita a objetivos activos y compartidos. Las notas privadas se excluyen de cualquier proyección del paciente.
