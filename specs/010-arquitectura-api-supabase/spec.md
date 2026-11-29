# Arquitectura de API y migración a Supabase

**Spec** `010-arquitectura-api-supabase` · **Fecha** 2026-11-28 · **Estado** Borrador

Alcance transversal incorporado al backlog de Figma. Define el contrato que consumen el frontend y el portal, y el cambio de base de datos operativa. [Decisión de arquitectura](../arquitectura-api.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Formalizar el contrato de integración (P1)

Como desarrollador quiero un contrato versionado que defina recursos y respuestas para integrar el frontend y desarrollar módulos de forma independiente.

**Prueba independiente** Comparar el contrato documentado con los flujos vigentes de sesión, pacientes, agenda y consultas.

1. Dado un cliente actual, al solicitar disponibilidad, reservar o consultar una ficha autorizada, recibe la respuesta documentada para su versión.
2. Dado un módulo nuevo, al agregar sus operaciones se puede identificar su dueño, los permisos de cada ruta y su contrato sin depender de la estructura de tablas.

### Historia 2 · Ensayar la migración de datos (P1)

Como operador quiero trasladar a Supabase los datos ya registrados y verificar que los flujos sigan funcionando antes de cambiar la base operativa.

**Prueba independiente** Migrar una copia de ensayo con datos ficticios y comparar registros, relaciones y resultados desde el cliente actual.

1. Dados usuarios, pacientes, turnos y consultas, al migrarlos se preservan identificadores, fechas, estados y vínculos.
2. Dada una solicitud pendiente con confirmación válida, después del cambio conserva su capacidad de confirmarse hasta el vencimiento original.
3. Dado un fallo de conectividad con el destino, se informa indisponibilidad y el flujo de ensayo evita crear registros en una base alternativa.

### Historia 3 · Recuperar el servicio y los datos (P2)

Como operador quiero verificar respaldos y reversión para recuperar la API ante un fallo del corte o de la base.

**Prueba independiente** Restaurar un respaldo en un ambiente aislado y simular un fallo antes y después de habilitar escrituras en el destino.

1. Ante un fallo antes de habilitar escrituras, se puede volver a la base anterior con los datos reconciliados.
2. Si el destino ya recibió escrituras, la recuperación registra esas operaciones y las concilia antes de habilitar nuevamente el servicio.
3. Dada la pérdida simulada de la base operativa, se restaura en un entorno aislado y se mide el tiempo y la antigüedad del punto recuperado.

### Edge Cases

- Migraciones previas pendientes o estructuras que difieren entre entornos deben detectarse antes del corte.
- La sesión profesional puede requerir iniciar sesión de nuevo por el cambio. Las cuentas, sus permisos y sus credenciales vigentes se preservan.
- Los intentos de reserva concurrentes, vencimientos de turno y consultas vinculadas deben conservar sus garantías después del cambio.
- Los respaldos deben poder restaurarse en un ambiente aislado antes de usarse para operar la recuperación.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Publicar un contrato HTTP REST versionado y comprobable para la API. Incluir operaciones públicas y protegidas, carga y descarga, formas de error y requisitos de acceso.
- **FR-002** Mantener la compatibilidad de los flujos actuales y concentrar las reglas de cada dominio en la API de aplicación.
- **FR-003** Usar Supabase PostgreSQL como base operativa de los entornos desplegados, con configuraciones y permisos diferenciados de ejecución y migración.
- **FR-004** Conciliar la historia de migraciones y preservar identificadores, relaciones, fechas, estados, integridad y solicitudes pendientes válidas al trasladar datos.
- **FR-005** Ensayar la migración y restauración con datos ficticios y registrar respaldo, ventana, conciliación, comprobaciones y reversión antes de cambiar la base activa.
- **FR-006** Mantener una única base habilitada para escrituras durante el cambio y conciliar cualquier operación registrada después del corte antes de volver a la anterior.
- **FR-007** Exponer estado operativo del servicio, medir la recuperación y documentar el procedimiento de respaldo, restauración y verificación de datos.
- **FR-008** Validar las fronteras de acceso y el aislamiento acordados en la spec 011 antes de abrir el entorno migrado a sus usuarios.

### Key Entities *(include if feature involves data)*

- Contrato versionado y módulos dueños de cada operación.
- Proyecto y ambiente de persistencia administrada.
- Historial de migraciones y registro de conciliación.
- Punto de recuperación y evidencia de restauración.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Los recorridos de aceptación definidos para sesión, pacientes, disponibilidad, reserva, confirmación e historial pasan en la base de ensayo migrada.
- **SC-002** El 100 % de los registros de negocio en la muestra de ensayo conserva su estado, identidad y vínculos, con cero relaciones huérfanas tras el corte.
- **SC-003** Se completa al menos un ensayo de reversión y uno de restauración aislada, con tiempos y punto recuperado registrados.
- **SC-004** Toda operación del contrato validado tiene dueño, esquema, reglas de error y nivel de acceso documentados.

## Assumptions

- Se propone API REST HTTP en Express como monolito modular. El gateway actual conserva la misma entrada para el navegador. El alcance comprende el traslado de la base de datos, mientras la ubicación del proceso Express sigue siendo una decisión de despliegue independiente.
- Se propone emitir sesiones nuevas después del corte. La continuidad de cuentas, turnos pendientes y datos se verifica de forma independiente.
- Los ensayos usan datos ficticios. Antes de utilizar datos reales se definen región, retención, disponibilidad y objetivos de recuperación con el responsable del servicio.
- El ensayo de migración puede avanzar en paralelo con el diseño de seguridad. Los controles de la spec 011 se verifican antes de abrir el entorno desplegado.

[Spec 011 · Seguridad transversal](../011-seguridad-api/spec.md)
