# Plan de implementación · Seguimiento gestacional

## Alcance entregado

API profesional de episodios y controles, persistida en PostgreSQL mediante Prisma. Las rutas se montan en `/api/v1/patients/:patientId/gestations` y heredan sesión, CSRF, acceso comercial y autorización profesional. Cada servicio verifica el paciente del consultorio y el módulo `gestation` dentro de la misma transacción que lee o escribe.

`EpisodioGestacional` guarda referencia opcional, cierre, versión optimista e historial de revisiones. `ControlGestacional` vincula una medición del mismo paciente y conserva una instantánea de fecha, zona horaria, peso, talla e IMC. La fecha local se determina con la configuración del consultorio al vincular el control; la instantánea conserva esa interpretación aunque luego cambie la configuración o la medición.

La referencia representa el **día cero gestacional** indicado por la profesional. La API no interpreta una fecha probable de parto ni transforma otros tipos de referencia. La edad se calcula por diferencia de fechas civiles, sin horas ni cambios de horario: cociente y resto de siete días. Sin referencia o para controles anteriores a ella se conservan los datos con edad nula.

## Concurrencia e historial

Las escrituras usan transacciones serializables con tres intentos como máximo. Un índice único parcial de PostgreSQL limita a un episodio sin cierre por paciente. Una medición solo puede vincularse a un episodio. Corregir la referencia incrementa la versión, agrega una entrada al historial y agrega resultados revisados a todos los controles en la misma transacción; nunca reemplaza los resultados originales. Editar o reabrir exige la versión actual. Un cierre no puede anteceder a la referencia o a controles ya guardados; se permiten registros retrospectivos hasta la fecha de cierre.

## Límite clínico

La curva ofrece puntos, unidades y procedencia, con clasificación y referencia clínica explícitamente nulas. No se incorporan umbrales de Atalah u OMS. La habilitación de clasificación requiere una referencia versionada, tabla aprobada y conjunto sintético validado por la profesional, aún pendientes. El IMC es un cociente aritmético de la medición; no implica recomendación ni categoría clínica.

## Validación

Se agregan pruebas de integración para separación de episodios, aislamiento de consultorio y paciente, asociación de mediciones ajenas, sesión y CSRF, módulo desactivado, revisiones conservadas, fecha inválida, datos sin referencia y conflictos de versión. Se verifican tipos con `npm run typecheck`. Las pruebas de base de datos y la migración no se ejecutan en esta entrega por instrucción expresa del usuario.
