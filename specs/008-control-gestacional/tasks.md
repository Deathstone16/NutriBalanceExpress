# Tareas · Seguimiento gestacional

- [x] T001 Definir contratos, alcance clínico y semántica del día cero.
- [x] T002 Persistir episodios, controles y revisiones en Prisma con índice parcial para un episodio activo.
- [x] T003 Crear listado paginado, apertura, consulta, corrección, cierre y reapertura con versión optimista.
- [x] T004 Vincular mediciones de la ficha autorizada y preservar su instantánea original.
- [x] T005 Calcular semanas y días por fecha civil y persistir resultados originales y revisados.
- [x] T006 Exponer curva por episodio con unidades, zona horaria y clasificación explícitamente no disponible.
- [x] T007 Verificar autorización de consultorio y disponibilidad efectiva del módulo en las transacciones.
- [x] T008 Escribir pruebas de integración de aislamiento, conflictos, instantáneas, revisiones y disponibilidad.
- [x] T009 Aplicar la migración y verificar cuatro pruebas de integración en PostgreSQL temporal.
- [ ] T010 Aprobar con la profesional tablas/versiones clínicas y conjunto sintético antes de implementar clasificación.
- [ ] T011 Incorporar tablas aprobadas, rangos y trazabilidad de cambios de referencia clínica, y validar SC-001.

La historia de registro y la curva básica se entregan sin clasificación. FR-004, la actualización de tablas de FR-005 y SC-001 quedan sujetos a T010–T011. La interfaz de usuario y la integración de eventos en una línea de tiempo global de ficha quedan fuera del alcance de estas rutas; el historial del episodio y de cada control sí se conserva y expone.
