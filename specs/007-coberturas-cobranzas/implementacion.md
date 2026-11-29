# Entrega parcial: cobertura y cuenta manual

Se incorporan coberturas del paciente como registros históricos inmutables y un libro de movimientos manuales en ARS. No modifica ni elimina registros históricos existentes. El alcance del consultorio se verifica antes de cada lectura y escritura, junto con el módulo efectivo `billing` (preferencias y licencia).

## Contrato implementado

Todas las rutas se montan bajo `/api/v1/patients/{patientId}` y requieren profesional autenticado; POST requiere CSRF.

- `GET /coverages?page=1&pageSize=20`: historial paginado, orden por creación descendente e id. No implica cobertura efectiva por fecha de atención.
- `POST /coverages`: `{type:"private"}` o `{type:"insurance",provider,plan,memberNumber}`. Crea una nueva entrada y devuelve 201; no sobrescribe entradas anteriores.
- `GET /billing/movements?page=1&pageSize=20`: movimientos paginados, orden por creación descendente e id.
- `POST /billing/movements`: `{operationId,type,amountMinor,currency:"ARS",description,reversesId?}`. `type` admite `charge`, `payment`, `reversal`. Importes de entrada son centavos enteros positivos, máximo 2.000.000.000; `reversesId` es obligatorio únicamente para reversión. Devuelve 201 también en reintento exacto. La respuesta contiene el importe con signo.
- `GET /billing/balance`: `{patientId,currency:"ARS",balanceMinor}` calculado desde todos los movimientos persistentes. Saldo permitido entre 0 y 2.000.000.000 centavos.

Un cargo aumenta deuda y un pago la reduce. La reversión es total, única y de signo contrario; nunca revierte otra reversión. No se permite revertir un cargo si eso produciría saldo negativo. No se admiten saldos a favor ni adelantos sin cargo en este alcance.

Idempotencia financiera por paciente y `operationId`: se compara una huella del contenido normalizado; reusar identidad con otro contenido devuelve 409. Las escrituras usan transacciones serializables, con reintentos limitados para conflictos de concurrencia. El evento de auditoría se crea en la misma transacción y referencia el identificador del movimiento. El libro es inmutable por API.

## Pendientes explícitos de Spec 007

- FR-001 parcial: instantánea por turno y vigencia temporal de cobertura.
- FR-002: autorización manual por turno y referencia.
- FR-003 parcial: distinguir consulta/coseguro/diferencia mediante campos estructurados y registrar/aplicar señas.
- FR-005: listado de deudores, totales y filtros del directorio/agenda.
- FR-006 y SC-003: liquidación interna por obra social y período.

No hay integración con cobradores ni con obras sociales. Estos pendientes impiden considerar completa Spec 007.

## Verificación

Las cuatro pruebas de `backend/tests/integration/cobranzas.test.ts` pasaron en PostgreSQL temporal. Cubren conciliación, reversión, idempotencia, pagos concurrentes, moneda, cobertura histórica, aislamiento, CSRF y acceso al módulo.
