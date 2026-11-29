# Investigación · Control de acceso

- **Inventario.** La rama base declara 18 pares de método y ruta bajo `/api/v1`. Un punto de control central evita que módulos apliquen niveles distintos por accidente. Los métodos sin política devuelven 404 y la evaluación usa el método y la ruta real, excluida la consulta.
- **Rol vigente.** Las sesiones ya conservan identidad y expiración. Consultar el usuario actual con el repositorio existente permite detectar eliminación o cambio de rol antes del manejador, incluso con una sesión iniciada previamente.
- **Compatibilidad.** Mantener `HEAD` implícito de `GET` y el preflight de CORS. Separar sesión propia de acciones profesionales para permitir cierre de sesión después de un cambio de rol. Conservar CSRF y límites para login y turnos públicos.
- **Alcance.** La base actual incluye rol de usuario. El aislamiento entre consultorios requiere relaciones e integridad adicionales y debe comprobarse antes de incorporar datos clínicos reales.
