# Plan de implementación · Agenda configurable y recordatorios

**Fecha** 2026-11-28 · [Spec](spec.md) · **Estado** Corte inicial implementado; validación aislada pendiente

## Summary

Conectar la configuración persistida de Spec 003 a la disponibilidad pública y a las reservas públicas/internas existentes. El corte implementa franjas semanales, zona horaria y duración base; conserva los contratos HTTP, confirmación por correo y aislamiento por consultorio. El alcance completo de modalidad, motivo, duración elegible por turno y recordatorios queda en tareas pendientes explícitas.

## Technical Context

- **Lenguaje/plataforma**: TypeScript, Node.js 24, API Express 5 existente.
- **Dependencias**: Luxon 3 para fechas civiles y cambios estacionales; Zod 4 para contratos vigentes; Prisma 7 y PostgreSQL para persistencia y transacciones; Vitest para pruebas aisladas.
- **Persistencia**: `ConfiguracionConsultorio` provee `zonaHoraria`, `duracionBaseMinutos` y `franjas`. `Turno` guarda `inicio`/`fin` efectivos como instantes UTC. Los valores históricos no se recalculan al cambiar preferencias.
- **Restricción encontrada**: el CHECK SQL histórico `appointments_duration_check` exige 30 minutos. El agente principal agregó `backend/prisma/migrations/202611280008_agenda_duracion_configurable/migration.sql`, que permite duraciones enteras de 5 a 240 minutos; se debe aplicar únicamente en la base aislada antes de validar el corte. No debe modificarse `appointments_patient_check`: turnos confirmados requieren paciente del mismo consultorio.
- **Escala y límites**: una reserva activa por intervalo y consultorio, consultas de disponibilidad entre hoy y 60 días; agenda por rango de 1 a 31 días con paginación existente. No se incorporan objetivos de rendimiento sin medición.

## Constitution Check

La constitución del repositorio todavía contiene marcadores de plantilla; no se presentan como reglas ratificadas. Se mantienen las garantías transversales existentes: sesión y política central determinan el consultorio interno; el público v1 permanece en el consultorio inicial; datos privados no aparecen en disponibilidad; CSRF, límites, autorización y estado comercial conservan su coordinación central. El corte no despliega ni ejecuta migraciones sobre bases operativas. La comprobación posterior al diseño no introduce nuevas rutas ni amplía permisos.

## Project Structure

```text
backend/src/modules/turnos/
  turnos.horarios.ts       # Configuración efectiva y grilla civil
  turnos.servicio.ts       # Disponibilidad, validación, intervalos, correo y filtros
  turnos.repositorio.ts    # Ocupación por intervalo y reservas serializadas
backend/tests/integration/
  agenda-configuracion.test.ts
specs/005-agenda-recordatorios/
  spec.md
  plan.md
  tasks.md
  contracts/agenda.md
```

## Diseño del corte

1. Sin fila de configuración, reutilizar los valores de Spec 003: lunes a viernes de 09:00 a 17:00, Buenos Aires y 30 minutos. Una lista vacía cierra la agenda.
2. Construir cada franja desde su inicio civil y avanzar por la duración base. Excluir remanentes insuficientes, horas inexistentes y turnos que no terminan dentro de la franja. En horas repetidas se ofrecen instantes UTC distintos.
3. Comparar el día solicitado con el día actual en la zona del consultorio. Interpretar también los filtros de agenda y la fecha clínica del turno en esa zona.
4. Descartar disponibilidad cuando `inicioExistente < finCandidato && finExistente > inicioCandidato`; incluir turnos que comienzan antes del día consultado. Admitir intervalos contiguos.
5. Serializar reservas del consultorio mediante bloqueo de su fila en una transacción. Dentro del bloqueo, cancelar solicitudes vencidas, consultar intervalos activos y crear el turno. Esta coordinación debe respetarse en futuras importaciones o escrituras directas.
6. Leer configuración al iniciar la solicitud y guardar el intervalo efectivo calculado. Una edición concurrente afecta las solicitudes que lean su nueva versión; no reescribe turnos existentes. El correo usa la zona vigente y conserva vencimiento y flujo de confirmación.

## Contrato y compatibilidad

[Contrato vigente y cambios semánticos](contracts/agenda.md). Se conservan los cuerpos de reserva actuales, los parámetros `from`, `to`, `status`, `patientId`, `page`, `pageSize`, los campos de respuesta y el enlace público al consultorio inicial. No se agrega selector de consultorio público.

## Validación y siguientes entregas

Las seis pruebas de `agenda-configuracion.test.ts` pasaron en PostgreSQL temporal. Cubren valores iniciales, cierre de agenda, reservas públicas e internas, conservación de intervalos, concurrencia, aislamiento y cambios estacionales. La comprobación de tipos también pasó con el cliente Prisma regenerado.

El plan no da por completadas las historias 2 y 3. [Tareas](tasks.md) distingue el código implementado de su verificación y de las ampliaciones pendientes.
