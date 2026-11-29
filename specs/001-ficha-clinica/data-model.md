# Modelo · Ficha clínica

**Paciente** conserva antecedentes, alergias y medicación. Agrega `diagnosticoNutricional`, `patologias`, `intolerancias`, `recordatorioAlimentario24h` y `versionClinica` inicial 1. Los campos ampliados son anulables.

**AntecedenteFamiliar** pertenece al paciente. Guarda identificador, descripción, parentesco opcional, fecha de alta, modificación y archivo. Hereda el consultorio de la ficha.
