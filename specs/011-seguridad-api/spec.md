# Seguridad transversal de la API

**Spec** `011-seguridad-api` · **Fecha** 2026-11-28 · **Estado** Borrador

Protecciones verificables para la API existente y las funciones nuevas de Figma. [Decisión de arquitectura](../arquitectura-api.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Proteger datos por rol, consultorio y paciente (P1)

Como profesional o paciente quiero que la API entregue únicamente los registros y campos que tengo permiso de consultar o modificar.

**Prueba independiente** Probar, con registros ficticios, dos profesionales de consultorios diferentes, dos pacientes y una sesión anónima.

1. Dada una profesional autorizada, puede operar sobre fichas de su consultorio según sus permisos y el estado del módulo.
2. Dado un paciente autenticado, solo puede recuperar objetivos compartidos, plan vigente y turnos propios. Ignorar o cambiar un identificador de ruta o consulta no amplía su alcance.
3. Dada una identidad ajena a un recurso, la lectura, escritura, exportación y descarga quedan denegadas y su respuesta no revela datos del recurso.

### Historia 2 · Proteger sesiones y operaciones públicas (P1)

Como operador quiero controlar el abuso de reservas, activaciones e inicios de sesión y conservar el acceso de los usuarios autorizados.

**Prueba independiente** Ejercitar sesiones vigentes, expiradas y revocadas, mutaciones válidas e inválidas y límites con reloj controlado.

1. Con una sesión vigente y los controles de origen y CSRF correspondientes, la mutación autorizada pasa.
2. Con sesión vencida, rol incorrecto o verificación requerida ausente, se deniega la operación antes de modificar datos.
3. Superado un límite se informa cuándo intentar otra vez y queda registrado el resultado sin datos personales innecesarios.
4. Dado un evento de proveedor verificado y duplicado, su efecto se aplica una sola vez. Un evento no verificado se descarta.

### Historia 3 · Auditar cambios y revisar exposición (P2)

Como operador quiero saber quién accedió o modificó información clínica sensible y comprobar que los datos solo se sirven por las rutas autorizadas.

**Prueba independiente** Revisar eventos de auditoría y verificar accesos en un entorno Supabase de pruebas.

1. Dada una edición clínica o descarga autorizada, queda un evento con actor, recurso, acción, fecha y resultado, sin copiar el contenido clínico.
2. Las credenciales de aplicación pueden usar las tablas necesarias, y los permisos administrativos y rutas de datos directas desde el navegador quedan fuera de su acceso.
3. Tras retirar la publicación de un archivo o revocar una cuenta, se rechaza la próxima descarga que intente usar el acceso previo.

### Edge Cases

- Los permisos se comprueban al acceder, incluso si hubo cambios concurrentes de cuenta, pertenencia, plan, módulo o visibilidad.
- El correo de confirmación o la activación de portal conservan uso único, vencimiento y respuestas que evitan revelar cuentas.
- Las descargas privadas quedan protegidas también si cambian el plan o el titular. Los registros operativos solo guardan metadatos necesarios.
- La indisponibilidad del almacén de sesiones o de la fuente de permisos devuelve un fallo controlado en las operaciones protegidas.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Inventariar las rutas por acceso público, profesional, paciente o proveedor. Denegar toda combinación de ruta, actor o acción que carezca de permiso declarado.
- **FR-002** Verificar rol, pertenencia al consultorio, relación con el paciente y visibilidad del objeto y de cada campo en lecturas, listados, escrituras, exportaciones y descargas. Derivar el alcance de la identidad autenticada.
- **FR-003** Usar sesiones de servidor con expiración y revocación, regenerar identificadores al autenticar y aplicar cookies protegidas, HTTPS y CSRF a las mutaciones que usan sesión de navegador. Exigir segundo factor a profesionales antes de habilitar datos clínicos reales.
- **FR-004** Validar esquema, tipo de contenido, paginación y tamaño de solicitudes. Aceptar para cada mutación solo los campos previstos y devolver respuestas y errores que eviten filtrar información interna.
- **FR-005** Limitar intentos según la operación. Cubrir inicio de sesión, reservas, correos, activación de portal, cargas y descargas costosas. Aplicar los límites coherentemente cuando corra más de una instancia.
- **FR-006** Mantener separadas las credenciales de aplicación, los permisos de migración y la administración de Supabase. Restringir el acceso de las cuentas de ejecución a los recursos que usan.
- **FR-007** Servir archivos privados solo después de verificar permisos, estado y vigencia. Clasificar los callbacks de proveedor como entradas separadas y verificar su autenticidad e idempotencia.
- **FR-008** Registrar eventos auditables de sesión y acceso sensible, descargas, cambios clínicos y administrativos. Incluir identificador de petición, actor, identificador de recurso, acción, fecha y resultado. Excluir credenciales, tokens y contenido clínico.
- **FR-009** Incorporar pruebas de autorización, abuso básico y exposición en entornos de prueba. Revisar dependencias y secretos en CI según el flujo existente y documentar la respuesta ante revocación o rotación.

### Key Entities *(include if feature involves data)*

- Identidad autenticada, sesión y pertenencia al consultorio.
- Permiso por operación, objeto y visibilidad.
- Política de consumo y evento de auditoría.
- Credencial de ejecución, rol de migración y registro de evento de proveedor.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Todos los casos de la matriz de autorización de las rutas clínicas y del portal responden según su rol, titularidad y nivel de exposición.
- **SC-002** En los escenarios probados, ninguna sesión expirada ni identidad revocada puede modificar datos ni acceder a una descarga protegida.
- **SC-003** Las pruebas de límites verifican respuestas controladas en cada flujo público crítico. Todos los eventos verificados y repetidos de prueba producen un solo efecto de negocio.
- **SC-004** El total de eventos de auditoría de la muestra tiene actor o contexto anónimo, recurso, acción y resultado. La muestra contiene cero cuerpos clínicos, credenciales o tokens.

## Assumptions

- Se conserva la autenticación profesional de Express como punto de partida. La identidad del paciente requiere el vínculo explícito previsto en la spec 006.
- El consultorio actual se registra como dueño de sus fichas y se ensaya el aislamiento con dos consultorios ficticios. El alcance incluye aislamiento, sin requerir administración comercial de múltiples sedes.
- El segundo factor profesional, los plazos de conservación de auditoría y los umbrales de consumo se concretan en el plan y se validan antes de operar con datos reales.
- Esta spec usa las fronteras de API, gateway y Supabase definidas en la spec 010. Cada nueva función entrega las pruebas de permisos que correspondan a sus rutas.

[Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [OWASP API Security Top 10](https://api-security.owasp.org/editions/2023/en/0x00-header/)
