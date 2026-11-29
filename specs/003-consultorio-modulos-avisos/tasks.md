# Tareas · Consultorio, perfil, módulos y avisos

## Primer corte

- [X] T001 Revisar aislamiento de consultorio, perfiles individuales y snapshot comercial en specs 009/012.
- [X] T002 Documentar modelo, contrato y alcance del corte en este directorio.
- [X] T003 Validar zona IANA, modalidades, duración y franjas sin superposiciones en `preferencias.esquemas.ts`.
- [X] T004 Implementar GET/PATCH de configuración con versión y transacción atómica.
- [X] T005 Implementar perfil individual sin identificadores de usuario suministrados por cliente.
- [X] T006 Persistir preferencias de módulos y calcular intersección con permisos comerciales.
- [X] T007 Exportar guard de módulo para mutaciones especializadas en su transacción.
- [X] T008 Integrar modelos Prisma, migración, política profesional y montaje de rutas en archivos centrales (integración coordinada con el agente principal).
- [x] T009 Integrar el control de módulo en bioimpedancia, seguimiento gestacional y cobranzas.
- [x] T010 Verificar franjas, versiones, perfiles, aislamiento y permisos en PostgreSQL temporal.
- [X] T011 Validar TypeScript con cliente Prisma generado sin acceso a base operativa (`npm run typecheck`, 2026-11-28).

## Continuación de la spec

- [x] T012 Consumir zona, duración y franjas configuradas desde agenda, disponibilidad y reserva, preservando los turnos existentes.
- [ ] T013 Implementar carga protegida de foto con almacenamiento y conservación de foto previa ante fallo.
- [ ] T014 Incorporar avisos persistentes por destinataria, evento único, listado, contador y marcado individual/múltiple.
- [ ] T015 Conectar eventos de asistencia, fotos del portal y saldos cuando existan sus productores.
- [ ] T016 Publicar proyección autorizada del perfil para los consumidores que la necesiten y conectar frontend de configuración/búsqueda global.
