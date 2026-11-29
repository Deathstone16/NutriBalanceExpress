# Contrato · Preferencias profesionales

Base `/api/v1`. Todas las operaciones requieren sesión profesional y consultorio autorizado; PATCH requiere CSRF y acceso comercial de escritura. Ninguna ruta recibe el identificador del consultorio ni otro usuario. Las claves no admitidas responden 400. Errores comunes: 401 sin sesión, 403 rol/estado comercial, 409 `PREFERENCES_CONFLICT` para versión obsoleta o escritura concurrente.

| Ruta | Contrato |
| --- | --- |
| `GET /clinic/settings` | `{clinicId,name,timeZone,address,onlineRoomUrl,modalities,defaultDurationMinutes,weeklySlots,version,updatedAt}`. Valores iniciales versión 0 si todavía no se configuró. |
| `PATCH /clinic/settings` | Todos los campos de configuración más `version`; excluye `clinicId`, `updatedAt`. Retorna la proyección anterior con versión nueva. |
| `GET /clinic/modules` | `{version,data:[{module,enabled,granted,effective,reason}]}` para los cuatro módulos conocidos. |
| `PATCH /clinic/modules` | `{version,modules:{bioimpedance:false}}`; requiere al menos un booleano y admite cambios de varios módulos juntos. Retorna todos los estados. |
| `GET /professional/profile` | `{displayName,specialty,registrations,photoUrl,version,updatedAt}` de la cuenta de sesión. |
| `PATCH /professional/profile` | `{version,displayName,specialty,registrations}` completos; foto read-only en este corte. Retorna la proyección individual actualizada. |

`weeklySlots` contiene `{day,start,end}`, día ISO 1–7, HH:mm. Se admiten días sin atención y varios bloques diarios. Inicio anterior a fin, sin solapamientos y con espacio para un turno de duración base. Duración entera entre 5 y 240 minutos. Zona IANA válida; enlace remoto nulo o HTTPS; modalidades únicas `in_person` y/o `online`. Una configuración inválida no cambia el nombre ni las franjas anteriores.

Configuración y módulos comparten versión; después de editar cualquiera, recargar la otra pantalla si responde 409. Las matrículas son una lista individual de hasta 20 textos únicos; una profesional no modifica el perfil de otra cuenta.

`enabled` expresa preferencia, `granted` permiso comercial contratado, `effective` además requiere estado active/legacy. Reasons: disabled, plan_restriction, pending, read_only, suspended o null. El legado mantiene los módulos originales. La edición de preferencias no concede módulos fuera de la licencia ni elimina datos. Las acciones especializadas deben verificar el módulo en su transacción; las lecturas históricas conservan el alcance del paciente.

Pendientes: `POST /professional/profile/photo`, avisos persistentes y deduplicación de eventos (FR-006), y proyección mínima de perfil para consumidores externos autorizados. La búsqueda global usa el listado profesional existente por nombre/DNI con sus filtros y paginación.
