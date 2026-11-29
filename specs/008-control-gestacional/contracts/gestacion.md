# Contrato API · Gestación

Base: `/api/v1/patients/{patientId}/gestations`. UUID en todos los identificadores, sesión profesional y consultorio de la ficha, permiso comercial y módulo `gestation` efectivos. Las escrituras exigen `X-CSRF-Token`. Los cuerpos rechazan propiedades desconocidas. Fechas civiles: `YYYY-MM-DD`, con validación de fecha real.

| Método | Ruta relativa | Entrada | Respuesta |
| --- | --- | --- | --- |
| GET | `/` | `page` y `pageSize` opcionales, máximo 100 | 200 `{data:[Episode],meta:{page,pageSize,total,totalPages}}` |
| POST | `/` | `{referenceDate?:date\|null}` | 201 `Episode` |
| GET | `/{gestationId}` | — | 200 `Episode` |
| PATCH | `/{gestationId}` | `{version:integer,referenceDate?:date\|null,closedAt?:date\|null}`; al menos un cambio | 200 `Episode` |
| POST | `/{gestationId}/measurements` | `{measurementId:uuid}` | 201 `Control` |
| GET | `/{gestationId}/curve` | — | 200 `Curve` |

`Episode`: `id`, `patientId`, `referenceDate`, `referenceType:"gestational_day_zero"`, `closedAt`, `version`, `history`, `createdAt`, `updatedAt`. Cada elemento de `history` contiene `version`, `referenceDate`, `closedAt`, `changedAt`. Un cierre nulo identifica un episodio activo. Se admite como máximo uno por paciente; reabrir también respeta esa regla. La referencia no es una fecha probable de parto: es el día cero indicado por la profesional.

`Control`: `id`, `episodeId`, `measurementId`, `recordedAt` (instante ISO con UTC), `date` (día local), `timeZone`, `weightKg`, `heightCm`, `bmi`, `result`, `results`, `createdAt`. Conserva la instantánea de la medición al momento de vincularla. Peso, talla o IMC pueden ser nulos. Una medición solo puede vincularse una vez. Se permiten controles anteriores a la referencia sin producir edades negativas; no se permite un control posterior al cierre.

`result` es el último elemento de `results`. Cada resultado contiene `episodeVersion`, `referenceDate`, `weeks`, `days`, `classification:null`, `clinicalReference:null`, `clinicalReferenceVersion:null`, `classificationStatus`, `calculatedAt`. Las edades son nulas cuando falta referencia o el control es anterior a ella. `classificationStatus` toma `missing_reference_date`, `before_reference_date` o `reference_not_validated`. Una corrección de referencia agrega una revisión a `results`; no modifica las anteriores. La fecha local y los valores de la medición original permanecen iguales.

`Curve`: `{episode:Episode,timeZone,units:{weight:"kg",height:"cm",bmi:"kg/m2",gestationalAge:"weeks_days"},classificationEnabled:false,classificationReason:"reference_not_validated",data:[Control]}`. Los controles se ordenan por instante de medición ascendente e identificador. `timeZone` de la curva es la configuración actual; cada control informa la zona que se aplicó originalmente.

Errores usan el sobre común `{error:{code,message,details}}`: 400 por validación, 401 sin sesión, 403 por CSRF o módulo no disponible (`MODULE_UNAVAILABLE`), 404 por ficha/episodio/medición no accesibles, 409 por versión o concurrencia (`GESTATION_WRITE_CONFLICT`), episodio activo ya existente (`GESTATION_ACTIVE_EXISTS`) o unicidad de asociación/episodio (`GESTATION_CONFLICT`).

La curva no incluye bandas, extrapolaciones, categorías ni recomendaciones. No existe aún operación de aprobación de referencias clínicas. Esos contratos se definirán después de obtener las tablas y casos clínicos validados.
