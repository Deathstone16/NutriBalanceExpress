# Documentos clínicos, planes y laboratorios

**Spec** `004-documentos-laboratorios` · **Fecha** 2026-11-28 · **Estado** Borrador

**Origen en Figma** Ficha · Documentos y estudios; Personalizar módulos; Plan Clínica Pro. [Operaciones de API propuestas](../contrato-api-propuesto.md#documentos).

**Base transversal** Comprobar titularidad en la carga y la descarga, y volver a verificar publicación y vigencia al servir un plan. [Spec 010 · Arquitectura y Supabase](../010-arquitectura-api-supabase/spec.md) · [Spec 011 · Seguridad](../011-seguridad-api/spec.md)

## User Scenarios & Testing *(mandatory)*

### Historia 1 · Publicar un plan alimentario (P1)

Como profesional quiero adjuntar un PDF, definirlo como plan vigente y retirarlo o reemplazarlo cuando corresponda. Permite entregar el plan correcto sin confundir versiones.

**Prueba independiente** Publicar dos versiones sucesivas y retirar la segunda.

1. Dado un plan ya publicado, al publicar otro válido, solo el nuevo queda vigente y ambos se conservan en el historial profesional.
2. Una vez retirado el plan, deja de estar disponible para el paciente.

### Historia 2 · Archivar estudios y generar órdenes (P2)

Como profesional quiero adjuntar estudios y seleccionar determinaciones para emitir una orden con mis datos profesionales. Centraliza los documentos de laboratorio y permite reproducir una orden emitida.

**Prueba independiente** Cargar un resultado y emitir una orden con dos determinaciones.

1. Dado un estudio archivado, únicamente la profesional autorizada puede recuperarlo.
2. Dada una orden emitida, al cambiar la matrícula en el perfil el documento previo conserva la identidad registrada al emitirlo.
3. Dada una carga de estudio interrumpida, el documento queda fuera de los estudios disponibles y se puede reintentar la carga.

### Edge Cases

- Un archivo inválido, incompleto o demasiado grande no se publica. Se mantiene el plan vigente previo si falla el reemplazo.
- Dos publicaciones simultáneas dejan como máximo un plan vigente.
- Una orden vacía o sin los datos profesionales requeridos se rechaza antes de quedar emitida.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001** Conservar metadatos y versiones de cada archivo vinculado a un paciente. Restringir acceso por perfil, consultorio y finalidad.
- **FR-002** Permitir cargar planes en PDF, publicarlos, sustituirlos y retirarlos. Solo una versión por paciente puede estar vigente.
- **FR-003** Verificar permisos y publicación al descargar un plan. Los estudios y órdenes se mantienen en el ámbito profesional.
- **FR-004** Conservar estudios de laboratorio con título y fecha. El listado profesional identifica qué archivos pueden recuperarse.
- **FR-005** Emitir órdenes con una o más determinaciones, datos del paciente, fecha e identidad profesional tomada al emitir, y permitir descargar el documento emitido.
- **FR-006** Separar la emisión con nombre y matrícula de la firma digital integrada con certificado, que requiere definir proveedor y mecanismo antes de su entrega.

### Key Entities *(include if feature involves data)*

- Documento clínico, archivo y versión.
- Publicación de plan vigente.
- Estudio de laboratorio.
- Orden de laboratorio, determinación e identidad profesional al emitir.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001** Después de cada publicación concurrente de prueba, como máximo una versión figura como vigente.
- **SC-002** En todos los casos de acceso de otro paciente o sin sesión se deniega la entrega del archivo.
- **SC-003** Una orden emitida recuperada posteriormente conserva las determinaciones y la identidad original.

## Assumptions

- El PDF clínico es el formato de primera entrega para planes, estudios y órdenes. El prototipo ofrece una orden de ejemplo en texto.
- El portal consume archivos publicados mediante la spec 006. La identidad y la configuración de módulos provienen de la spec 003.
