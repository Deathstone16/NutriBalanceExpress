import { DateTime } from 'luxon';
import { z } from 'zod';
import { ZONA_CONSULTORIO } from '../../shared/fechas.js';
import { esquemaFecha, esquemaPaginacion, esquemaUuid, texto } from '../../shared/validacion.js';

function medida(minimo: number, maximo: number, incluirMinimo = true) {
  const numero = z.number().max(maximo).multipleOf(0.01, 'Usá como máximo dos decimales.');
  return (incluirMinimo ? numero.min(minimo) : numero.gt(minimo)).nullable().optional();
}

const campos = {
  recordedAt: z.iso.datetime({ offset: true }).refine(valor => Number.isFinite(Date.parse(valor)), 'El instante no es válido.')
    .transform(valor => new Date(valor)),
  consultationId: esquemaUuid.nullable().optional(),
  weightKg: medida(0, 500, false),
  heightCm: medida(0, 250, false),
  waistCm: medida(0, 300, false),
  bodyFatPct: medida(0, 100),
  muscleMassPct: medida(0, 100),
  visceralFatLevel: medida(0, 9999.99),
  visceralFatScale: texto(80).nullable().optional(),
};

export const esquemaPaciente = z.object({ patientId: esquemaUuid }).strict();
export const esquemaMedicion = esquemaPaciente.extend({ measurementId: esquemaUuid }).strict();
export const esquemaListado = esquemaPaginacion.strict();
export const esquemaCrearMedicion = z.object(campos).strict();
export const esquemaEditarMedicion = esquemaCrearMedicion.partial().refine(
  datos => Object.keys(datos).length > 0, 'Enviá al menos un campo para actualizar.',
);
export const esquemaRango = z.object({ from: esquemaFecha, to: esquemaFecha }).strict().refine(({ from, to }) => {
  const inicio = DateTime.fromISO(from, { zone: ZONA_CONSULTORIO });
  const finExclusivo = DateTime.fromISO(to, { zone: ZONA_CONSULTORIO }).plus({ days: 1 });
  return from <= to && finExclusivo.diff(inicio, 'days').days <= 366;
}, { path: ['to'], message: 'El rango debe estar ordenado y abarcar como máximo 366 días.' });

export type DatosMedicion = z.infer<typeof esquemaCrearMedicion>;
export type CambioMedicion = z.infer<typeof esquemaEditarMedicion>;
export type RangoMediciones = z.infer<typeof esquemaRango>;

export const esquemaInterpretacion = z.object({
  text: z.string().trim().max(20000).nullable(),
  version: z.number().int().min(0),
}).strict();
export const esquemaActividad = z.object({ months: z.enum(['6', '12']).default('6').transform(Number) }).strict();
