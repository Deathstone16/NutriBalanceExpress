# Contrato de mediciones

| Ruta bajo `/api/v1/patients/{patientId}` | Comportamiento |
| --- | --- |
| `GET /measurements` | Lista controles estructurados con `data` y `meta`, orden descendente de instante e identificador. |
| `POST /measurements` | Registra control con `recordedAt` ISO con zona, `consultationId` opcional y medidas. Devuelve `201`. |
| `PATCH /measurements/{measurementId}` | Actualiza campos presentes y admite `null` en medidas o consulta. Conserva campos omitidos y requiere al menos una medida en el resultado. |
| `GET /measurement-trends?from=YYYY-MM-DD&to=YYYY-MM-DD` | Devuelve serie ascendente para días locales inclusivos, hasta un máximo de 366 días. |

Las medidas se serializan como `weightKg`, `heightCm`, `waistCm`, `bodyFatPct`, `muscleMassPct`, `visceralFatLevel` y `visceralFatScale`. Los controles devuelven además `id`, `recordedAt`, `consultationId`, `bmi`, `createdAt` y `updatedAt`. Las medidas numéricas admiten hasta dos decimales. Se admiten peso mayor que 0 y hasta 500 kg, altura mayor que 0 y hasta 250 cm, cintura mayor que 0 y hasta 300 cm, porcentajes entre 0 y 100 y niveles viscerales entre 0 y 9999,99. La escala opcional es una etiqueta de hasta 80 caracteres y requiere nivel.

La serie devuelve `from`, `to`, `timeZone`, `data` y `summary`. Cada punto incluye las medidas, `id`, `date`, `recordedAt`, `consultationId`, `source` (`measurement` o `consultation`), `bmi`, `weightChangeFromPreviousKg` y `weightChangeFromFirstKg`. El resumen incluye `measurementCount`, `weightCount` y `totalWeightChangeKg`. Los deltas son nulos en puntos sin peso y en el primer peso. IMC y deltas se redondean a dos decimales. Una consulta con control enlazado queda fuera de la serie histórica, incluso si el control estructurado se registró fuera del rango solicitado.

La respuesta serializa instantes en UTC. Para una consulta histórica, `recordedAt` representa el comienzo de su fecha civil en la zona del consultorio. Esta entrega usa la zona vigente `America/Argentina/Buenos_Aires`.

Las fichas y consultas fuera del alcance devuelven 404. Un segundo control para la misma consulta devuelve `409 MEASUREMENT_ALREADY_LINKED`. Una escritura con datos combinados inválidos devuelve 400. Todas las rutas requieren rol profesional y las mutaciones verifican CSRF.

## Interpretación e indicadores

`GET /api/v1/patients/{patientId}/measurement-interpretation` devuelve `patientId`, `text`, `version`, `updatedAt` y `authorId`. La versión inicial es 0 con valores nulos. PATCH recibe `text` y `version` y rechaza una versión obsoleta con `409 MEASUREMENT_INTERPRETATION_CONFLICT`.

`GET /api/v1/clinical-metrics/measurement-activity?months=6` admite 6 o 12 meses calendario hasta el día actual y devuelve `months`, `timeZone`, `from`, `to`, `data` con `month` y `patientCount`, y `totalUniquePatients`. El conteo es por consultorio y considera los controles nuevos y los históricos sin control enlazado.
