import { DateTime } from 'luxon';
import { Prisma, type Consulta, type Medicion } from '../../generated/prisma/client.js';
import { fechaLocal, mostrarFechaCivil, ZONA_CONSULTORIO } from '../../shared/fechas.js';

type DatosAntropometricos = Pick<Medicion, 'pesoKg' | 'alturaCm' | 'cinturaCm'>;
export type ConsultaHistorica = Pick<Consulta, 'id' | 'fecha'> & DatosAntropometricos;

function redondear(valor: number) {
  return Number(valor.toFixed(2));
}

function medidasAntropometricas(registro: DatosAntropometricos) {
  return {
    weightKg: registro.pesoKg?.toNumber() ?? null,
    heightCm: registro.alturaCm?.toNumber() ?? null,
    waistCm: registro.cinturaCm?.toNumber() ?? null,
  };
}

function pesoValido(peso: number | null): peso is number {
  return peso !== null && peso > 0 && peso <= 500;
}

function calcularImc({ weightKg, heightCm }: ReturnType<typeof medidasAntropometricas>) {
  return pesoValido(weightKg) && heightCm !== null && heightCm > 0 && heightCm <= 250
    ? new Prisma.Decimal(weightKg).div(new Prisma.Decimal(heightCm).div(100).pow(2)).toDecimalPlaces(2).toNumber()
    : null;
}

function medidasControl(registro: Medicion) {
  const antropometricas = medidasAntropometricas(registro);
  return {
    ...antropometricas,
    bodyFatPct: registro.grasaCorporalPct?.toNumber() ?? null,
    muscleMassPct: registro.masaMuscularPct?.toNumber() ?? null,
    visceralFatLevel: registro.grasaVisceralNivel?.toNumber() ?? null,
    visceralFatScale: registro.grasaVisceralEscala,
    bmi: calcularImc(antropometricas),
  };
}

export function presentarMedicion(registro: Medicion) {
  return {
    id: registro.id,
    recordedAt: registro.registradoEn.toISOString(),
    consultationId: registro.consultaId,
    ...medidasControl(registro),
    createdAt: registro.creadoEn.toISOString(),
    updatedAt: registro.actualizadoEn.toISOString(),
  };
}

function presentarPuntoMedicion(registro: Medicion) {
  return {
    id: registro.id,
    date: fechaLocal(registro.registradoEn),
    recordedAt: registro.registradoEn.toISOString(),
    consultationId: registro.consultaId,
    source: 'measurement' as const,
    ...medidasControl(registro),
  };
}

function presentarPuntoHistorico(registro: ConsultaHistorica) {
  const date = mostrarFechaCivil(registro.fecha);
  const antropometricas = medidasAntropometricas(registro);
  // La consulta histórica guarda el día civil sin hora de atención.
  const recordedAt = DateTime.fromISO(date, { zone: ZONA_CONSULTORIO }).toUTC().toISO()!;
  return {
    id: registro.id,
    date,
    recordedAt,
    consultationId: registro.id,
    source: 'consultation' as const,
    ...antropometricas,
    bodyFatPct: null,
    muscleMassPct: null,
    visceralFatLevel: null,
    visceralFatScale: null,
    bmi: calcularImc(antropometricas),
  };
}

export function presentarSerie(mediciones: Medicion[], consultas: ConsultaHistorica[]) {
  const puntos = [...mediciones.map(presentarPuntoMedicion), ...consultas.map(presentarPuntoHistorico)]
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt) || a.id.localeCompare(b.id));
  let primerPeso: number | null = null;
  let pesoAnterior: number | null = null;
  let weightCount = 0;
  let totalWeightChangeKg: number | null = null;
  const data = puntos.map(punto => {
    const peso = punto.weightKg;
    let weightChangeFromPreviousKg = null;
    let weightChangeFromFirstKg = null;
    if (pesoValido(peso)) {
      weightChangeFromPreviousKg = pesoAnterior === null ? null : redondear(peso - pesoAnterior);
      weightChangeFromFirstKg = primerPeso === null ? null : redondear(peso - primerPeso);
      totalWeightChangeKg = weightChangeFromFirstKg;
      primerPeso ??= peso;
      pesoAnterior = peso;
      weightCount += 1;
    }
    return { ...punto, weightChangeFromPreviousKg, weightChangeFromFirstKg };
  });
  return {
    data,
    summary: { measurementCount: data.length, weightCount, totalWeightChangeKg },
  };
}
