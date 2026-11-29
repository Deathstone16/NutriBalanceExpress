# Investigación · Ficha clínica

- Conservar `background`, `allergies` y `medication` en el modelo Paciente para evitar duplicaciones. El PATCH anterior incrementa la versión solo cuando modifica esos campos.
- Usar una actualización atómica con la versión esperada. Resolver conflicto y ficha inexistente dentro del alcance del consultorio.
- Archivar antecedentes familiares para una baja rastreable. Los listados activos usan paginación y orden estable.
