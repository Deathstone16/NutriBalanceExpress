# Arquitectura objetivo de la API

**ADR-001** · **Estado** Propuesta para implementación · **Fecha** 2026-11-28

Esta decisión aplica al backlog de NutriBalance. La arquitectura operativa documentada usa Express, Prisma, PostgreSQL local y un gateway de Next.js. El destino propuesto conserva esas fronteras de aplicación y mueve la persistencia desplegada a Supabase. [Arquitectura vigente](../README.md) · [Spec 010](010-arquitectura-api-supabase/spec.md) · [Spec 011](011-seguridad-api/spec.md)

## Decisión

Adoptar una **API HTTP de estilo REST bajo `/api/v1`**, implementada como **monolito modular en Express y TypeScript**, con **Supabase PostgreSQL** y acceso desde el servidor mediante Prisma y el cliente PostgreSQL de sesiones. REST define el contrato externo. El monolito modular define cómo se organiza el backend. Se elige esta combinación porque el cliente existente ya consume recursos HTTP y los módulos clínicos y de agenda comparten transacciones. Se mantiene una sesión autenticada respaldada por el servidor.

```mermaid
flowchart LR
    Client["Navegador: público, profesional o paciente"]
    Gateway["Next.js: gateway /api/v1"]
    Edge["Entrada protegida hacia Express"]
    API["Express: rutas, autorización y dominios"]
    DB[("Supabase PostgreSQL")]
    Provider["Proveedor de facturación"]
    Callback["Entrada dedicada al webhook"]

    Client -->|HTTPS| Gateway --> Edge --> API -->|TLS| DB
    Provider -->|HTTPS| Callback --> API
```

| Responsabilidad | Ubicación |
| --- | --- |
| Misma URL de API para el navegador y control de orígenes, rutas y métodos | Gateway de Next.js y entrada protegida hacia Express. La topología actual utiliza Cloudflare Access entre servidores. |
| Identidad de sesión y permisos del negocio | Express. El gateway comprueba su propio límite de confianza. |
| Validación de contratos y presentación de respuestas | Rutas, esquemas y presentadores del módulo en Express. |
| Reglas, transacciones y persistencia | Servicios de cada dominio y sus repositorios. Las operaciones de agenda, portal y facturación mantienen sus invariantes en el backend. |
| Estado relacional y sesiones persistentes | Supabase PostgreSQL. Los servicios externos se integran mediante adaptadores o entradas dedicadas. |
| Archivos clínicos, fotos y planes | Almacenamiento privado con autorización aplicada por Express. La selección del proveedor queda en las specs de documentos y portal. |

GraphQL podría atender consultas variables de varios clientes si aparece esa necesidad. Separar servicios podría atender requisitos distintos de escalado o despliegue si surgen con el uso. El contrato de recursos y las fronteras modulares permiten reevaluar esas opciones con evidencia.

## Contrato HTTP

- Mantener rutas bajo `/api/v1`, nombres de recursos y el sobre de errores existente. Usar `GET` para consultar, `POST` para crear o ejecutar transiciones documentadas y `PATCH` para cambios parciales. Mantener paginación y orden estables.
- Documentar en OpenAPI cada método, recurso, esquema, error, código HTTP, requisito de autenticación y ejemplo sin datos reales. Tomar el contrato existente como punto de partida y validar su compatibilidad en CI con pruebas de contrato y los flujos del frontend. Tratar cambios incompatibles mediante versionado y migración de clientes. [OpenAPI](https://spec.openapis.org/oas/latest.html) · [Contrato actual del frontend](https://github.com/Deathstone16/nutribalance-tp-web/blob/main/docs/api-externa/openapi.json)
- Para cada ruta, declarar actor, permiso y objeto autorizado. Mantener JSON para operaciones de negocio y tratar archivos y webhooks como contratos específicos.
- Mantener `/health` según el contrato de operación y documentar la comprobación de disponibilidad que se utilice para decidir si la instancia puede atender solicitudes. Cuando la base no esté disponible, devolver un error controlado sin exponer el diagnóstico interno.

## Supabase PostgreSQL

- **Conexiones.** Express usa el endpoint directo con TLS y validación de certificado donde sea alcanzable. En una red IPv4 sin acceso directo, usar el pooler de sesión de Supabase. Configurar por separado el límite de conexiones de Prisma y el almacén de sesiones y probar ambos en el entorno objetivo. Las migraciones de Prisma usan conexión directa o pooler de sesión según la conectividad disponible. [Conexiones de Supabase](https://supabase.com/docs/guides/database/connecting-to-postgres) · [Integración con Prisma](https://supabase.com/docs/guides/database/prisma)
- **Credenciales y exposición.** Usar un rol de ejecución con permisos mínimos para datos de aplicación y otro rol para migraciones. Revisar permisos existentes y por defecto para esquemas, tablas, secuencias y funciones que contienen datos de aplicación. Desactivar la Data API de Supabase para este diseño. Las credenciales de base, de migración y administrativas se administran en el entorno que las necesita. La autorización por consultorio y paciente se aplica en Express. Si en el futuro se expone un recurso por la Data API, requerirá una decisión de arquitectura con esquema, permisos y políticas RLS probadas. [Seguridad de la Data API](https://supabase.com/docs/guides/api/securing-your-api)
- **Entornos.** Separar proyectos y credenciales de ensayo y producción. Usar PostgreSQL local o de CI para desarrollo y pruebas automatizadas y un ambiente Supabase de ensayo para validar la conectividad, los permisos y la migración.
- **Esquema y corte.** Prisma conserva la historia de migraciones como fuente del esquema de aplicación. Ensayar el traslado en una copia y reconciliar el historial, usuarios, identificadores, fechas, conteos, referencias, estados e índices de integridad. Verificar la consistencia de solicitudes pendientes, confirmar el punto de corte y mantener un único destino de escritura. Si ya existen escrituras en Supabase al evaluar un regreso, conciliar esas escrituras antes de habilitar la base anterior.
- **Recuperación.** Sustituir la dependencia del respaldo físico local por un procedimiento de respaldo y restauración comprobado para Supabase. Acordar objetivos de pérdida de datos y tiempo de recuperación cuando se elija el plan. Los archivos de un almacenamiento de objetos requieren respaldo y restauración propios. [Respaldos de Supabase](https://supabase.com/docs/guides/platform/backups)

## Seguridad por tipo de acceso

| Actor | Operaciones permitidas y controles |
| --- | --- |
| Público | Disponibilidad, solicitud de turno, confirmación, reenvío y entradas de autenticación declaradas. Validar origen y CSRF según el flujo del navegador, limitar consumo y devolver información mínima. |
| Profesional | Sesión y rol vigentes, pertenencia al consultorio y permiso sobre el objeto, módulo y acción. Para datos clínicos reales se exige segundo factor. |
| Paciente | Sesión vinculada expresamente a una ficha. Usar el paciente de la sesión y devolver solo información propia y publicada. |
| Proveedor | Entrada dedicada con autenticidad verificada por integración, idempotencia y trazabilidad. Esta identidad solo habilita su operación. |
| Operación y migración | Credenciales separadas y permisos mínimos por responsabilidad. El acceso a la infraestructura se administra aparte del acceso clínico de la aplicación. |

Evaluar permisos y titularidad también en listados, exportaciones y descargas. Aplicar validación de campos, límites, auditoría sin contenido clínico y pruebas negativas de autorización antes del corte. Cada módulo registra su cobertura en sus criterios de aceptación. [Spec de seguridad](011-seguridad-api/spec.md) · [OWASP API Security Top 10](https://api-security.owasp.org/editions/2023/en/0x00-header/)
