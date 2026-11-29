import { z } from 'zod';
import { esquemaPaginacion, esquemaUuid, texto } from '../../shared/validacion.js';

const instante = z.iso.datetime({ offset: true }).transform(valor => new Date(valor));
const moneda = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/);
const motivo = texto(500);
const vigencia = { startsAt: instante, endsAt: instante.nullable() };

export const esquemaPlan = z.object({ planId: esquemaUuid }).strict();
export const esquemaConsultorio = z.object({ clinicId: esquemaUuid }).strict();
export const esquemaRecurso = z.object({ id: esquemaUuid }).strict();
export const esquemaListado = esquemaPaginacion.strict();

const basePrecio = {
  amountMinor: z.number().int().min(1).max(2_147_483_647),
  currency: moneda,
  effectiveAt: instante,
};
export const esquemaPrecio = z.discriminatedUnion('mode', [
  z.object({ ...basePrecio, mode: z.literal('subscription'), intervalMonths: z.literal(1) }).strict(),
  z.object({ ...basePrecio, mode: z.literal('license'), termDays: z.number().int().positive().max(36500).nullable() }).strict(),
]);

const baseEmision = { ...vigencia, planId: esquemaUuid, idempotencyKey: texto(100) };
export const esquemaEmision = z.union([
  z.object({ ...baseEmision, saleReference: texto(150), currency: moneda }).strict(),
  z.object({ ...baseEmision, courtesyReason: motivo }).strict(),
]).refine(datos => datos.endsAt === null || datos.startsAt < datos.endsAt, {
  path: ['endsAt'], message: 'El fin debe ser posterior al inicio.',
});

const baseCambio = { version: z.number().int().positive(), reason: motivo };
export const esquemaCambioLicencia = z.discriminatedUnion('action', [
  z.object({ ...baseCambio, action: z.literal('revoke') }).strict(),
  z.object({ ...baseCambio, action: z.literal('updateValidity'), ...vigencia }).strict(),
]).refine(datos => datos.action === 'revoke' || datos.endsAt === null || datos.startsAt < datos.endsAt, {
  path: ['endsAt'], message: 'El fin debe ser posterior al inicio.',
});

export type DatosPrecio = z.infer<typeof esquemaPrecio>;
export type DatosEmision = z.infer<typeof esquemaEmision>;
export type CambioLicencia = z.infer<typeof esquemaCambioLicencia>;
