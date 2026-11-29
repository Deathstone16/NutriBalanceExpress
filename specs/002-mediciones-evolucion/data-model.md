# Modelo · Mediciones

**Medicion** pertenece a un paciente. Tiene `registradoEn`, `consultaId` opcional y único, `pesoKg`, `alturaCm`, `cinturaCm`, `grasaCorporalPct`, `masaMuscularPct`, `grasaVisceralNivel` y `grasaVisceralEscala` opcionales, más fecha de creación y actualización.

**Consulta** conserva el histórico. Una asociación de medición exige que la consulta tenga el mismo paciente. El consultorio se deriva de la ficha.

**Serie** conserva el instante, fecha civil, fuente, medidas, IMC y diferencias de peso derivadas. Una diferencia queda sin dato cuando faltan dos pesos válidos.
