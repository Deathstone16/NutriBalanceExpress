# Decisiones · Consultorio, perfil y módulos

## Identidad y aislamiento

La spec 012 admite equipos de varias profesionales en un consultorio. La configuración y módulos pertenecen al consultorio, pero especialidad, matrículas y foto pertenecen a la cuenta. Todas las rutas resuelven ambos identificadores desde sesión; no se crea selector de cuenta arbitraria.

## Actualización y horarios

Se exige una representación completa de configuración para validar solapamientos antes de la transacción. La versión compartida entre configuración y módulos evita pisar cambios de otra integrante. El perfil tiene su propia versión. Horarios locales e IANA se guardan sin convertirlos a instantes; la spec 005 hará la conversión al reservar para tratar correctamente cambios de zona o de horario estacional.

## Permisos comerciales

Las preferencias nunca amplían derechos de licencia. El módulo efectivo es la intersección de preferencia, módulo del snapshot comercial y estado de escritura. Se conserva el acceso heredado actual para consultorios migrados. La comprobación se exporta con soporte de transacción para evitar una consulta comercial separada de la mutación. La lectura histórica conserva autorización clínica y datos al desactivar una función.

## Alcance posterior

La foto requiere almacenamiento privado y validación de contenido; aceptar una URL arbitraria desde perfil no satisface el requisito de carga. Los avisos requieren una identidad estable del evento y destinataria para deduplicar; se implementarán con los productores de agenda, portal y cobranzas. La búsqueda global reutiliza el listado de pacientes vigente.
