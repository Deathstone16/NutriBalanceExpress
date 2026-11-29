# Modelo de acceso

- **Usuario.rol** se consulta en el servidor para las operaciones profesionales. El valor `professional` habilita el conjunto profesional vigente.
- **Sesion.usuarioId** y **Sesion.venceEn** identifican una sesión autenticada vigente. El verificador CSRF usa el token ligado a la sesión para las mutaciones.
- **PoliticaRuta.metodo**, **PoliticaRuta.patron** y **PoliticaRuta.acceso** clasifican la operación como pública, sesión propia o profesional. Las rutas de paciente y proveedor se incorporan con sus módulos.
- **Consultorio** agrupa usuarios, pacientes y turnos. La API deriva el consultorio de la cuenta profesional autenticada. Consultas, antecedentes familiares y mediciones heredan la pertenencia de la ficha. Los turnos vinculados comparten consultorio con su paciente.
- **Auditoria** se concreta en las tareas de trazabilidad.
