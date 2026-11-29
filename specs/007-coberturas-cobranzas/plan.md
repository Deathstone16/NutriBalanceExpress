# Plan de implementación · Coberturas y cobranzas

[Spec](spec.md) · [Contrato implementado](implementacion.md) · [Tareas](tasks.md)

La cuenta manual registra movimientos inmutables por paciente en centavos de ARS. Una transacción serializable valida el módulo, el alcance, la clave de operación y el saldo resultante. Un movimiento de reversión corrige un cargo o pago anterior con efecto igual y de signo contrario.

La cobertura se guarda como historial de afiliación y atención particular. La siguiente fase agrega la instantánea y autorización de cobertura por turno, los anticipos, el directorio de deudores y la liquidación de obras sociales.

Express y OpenAPI conservan el alcance profesional bajo `/api/v1`. PostgreSQL almacena los movimientos y la auditoría. Las pruebas usan pacientes ficticios en una instancia temporal.
