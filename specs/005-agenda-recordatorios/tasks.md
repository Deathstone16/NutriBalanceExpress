# Tareas · Agenda configurable y recordatorios

**Fecha** 2026-11-28 · [Spec](spec.md) · [Plan](plan.md)

El corte de configuración superó la validación aislada tras el ajuste de la restricción SQL. Las ampliaciones de cada historia figuran en las tareas abiertas.

## Fase 1 · Base y compatibilidad

- [x] T001 Revisar preferencias persistidas y defaults de `backend/src/modules/preferencias-consultorio/preferencias.servicio.ts` y contratos actuales de `backend/src/modules/turnos/turnos.esquemas.ts`.
- [x] T002 Documentar compatibilidad de payloads, consultas, respuesta pública y tenant en `specs/005-agenda-recordatorios/contracts/agenda.md`.

## Fase 2 · Historia 1 (P1), corte de configuración

**Prueba independiente**: configurar turnos de 45 minutos en otra zona, reservar pública/internamente y verificar intervalos persistidos, rechazo de solapamientos y conservación del correo.

- [x] T003 [US1] Leer configuración efectiva y generar grillas con defaults, franjas separadas/vacías y reglas DST en `backend/src/modules/turnos/turnos.horarios.ts`.
- [x] T004 [US1] Conectar disponibilidad, reservas públicas/internas y duración persistida en `backend/src/modules/turnos/turnos.servicio.ts` sin nuevos campos de entrada.
- [x] T005 [US1] Consultar intervalos completos y serializar comprobación/creación con expiración dentro del bloqueo del consultorio en `backend/src/modules/turnos/turnos.repositorio.ts`.
- [x] T006 [US1] Ampliar mediante `backend/prisma/migrations/202611280008_agenda_duracion_configurable/migration.sql` el CHECK SQL `appointments_duration_check` en una migración bajo `backend/prisma/migrations/` a duraciones enteras de 5 a 240 minutos, conservando vínculos y restricciones de paciente. Coordinación central; no ejecutar en base operativa.
- [x] T007A [US1] Agregar seis pruebas aisladas en `backend/tests/integration/agenda-configuracion.test.ts`, con fixtures que respetan `appointments_patient_check` y sin alterar las fixtures compartidas.
- [x] T007 [US1] Verificar pruebas de agenda, aislamiento y TypeScript después de aplicar la migración en PostgreSQL temporal.

## Fase 3 · Historia 1 (P1), ampliaciones pendientes

- [ ] T008 [US1] Definir duración elegible por turno, modalidad autorizada y motivo opcional en `specs/005-agenda-recordatorios/contracts/agenda.md` y modelo persistido, con defaults compatibles para registros históricos.
- [ ] T009 [US1] Implementar campos del turno mediante `backend/prisma/schema.prisma`, migración, esquemas/servicio/presentador en `backend/src/modules/turnos/` después de T008.
- [ ] T010 [US1] Extender `backend/tests/integration/agenda-configuracion.test.ts` para duración elegida, modalidad no autorizada, motivo y reservas antiguas/nuevas.

## Fase 4 · Historia 2 (P2), agenda diaria

**Prueba independiente**: consultar un día local con franjas y citas históricas/nuevas, conservando consulta por rango.

- [x] T011 [US2] Aplicar zona del consultorio a filtros por rango y comprobación de fecha clínica en `backend/src/modules/turnos/turnos.servicio.ts`.
- [ ] T012 [US2] Diseñar respuesta diaria agrupada por franjas y filtro de recordatorios pendientes en `specs/005-agenda-recordatorios/contracts/agenda.md`, conservando todos los filtros actuales.
- [ ] T013 [US2] Implementar consulta diaria, modalidades y agrupación en `backend/src/modules/turnos/` con pruebas en `backend/tests/integration/agenda-configuracion.test.ts` tras T009/T012.

## Fase 5 · Historia 3 (P3), recordatorios y respuesta

**Prueba independiente**: preparar texto WhatsApp sin mutaciones; registrar envío y confirmación por acciones separadas sin cambiar correo/asistencia efectiva.

- [ ] T014 [US3] Diseñar persistencia de recordatorio y asistencia declarada, transiciones y contrato de evento para Spec 003 en `specs/005-agenda-recordatorios/contracts/agenda.md` y `backend/prisma/schema.prisma`.
- [ ] T015 [US3] Implementar preparación sin mutaciones y registro manual de envío en `backend/src/modules/turnos/`, con migración y pruebas aisladas.
- [ ] T016 [US3] Implementar confirmación de asistencia independiente y emisión coordinada del evento de avisos en `backend/src/modules/turnos/`, con pruebas de repetición, tenant y transiciones.

## Fase 6 · Cierre

- [ ] T017 Actualizar contrato general/OpenAPI y evidencia de pruebas de las ampliaciones completas tras T010/T013/T016; revisar seguridad, compatibilidad y datos mínimos en `docs/api/` y `specs/005-agenda-recordatorios/`.

## Dependencias y ejecución

T001 → T002/T003 → T004/T005 → T006/T007A → T007 completa la validación del corte. T008 → T009 → T010 completa la ampliación de US1. T012 puede diseñarse mientras se implementa T009; T013 requiere ambos. T014 puede diseñarse junto con T012; T015/T016 dependen de su contrato y persistencia. T017 requiere cierre de las tres historias.

Los ejemplos de trabajo independiente son diseño del contrato diario T012 y diseño del recordatorio T014; no autorizan agentes adicionales ni escrituras simultáneas sobre el mismo archivo. Mantener entregas pequeñas: primero validar el corte de configuración, luego campos del turno, consulta diaria y finalmente recordatorios. No desplegar como parte de estas tareas.
