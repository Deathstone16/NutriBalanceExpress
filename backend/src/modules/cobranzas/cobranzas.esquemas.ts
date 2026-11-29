import { z } from 'zod';

export const esquemaPaciente = z.object({ patientId: z.uuid() });
export const esquemaListado = z.object({ page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(100).default(20) });
export const esquemaCobertura = z.discriminatedUnion('type', [
  z.object({ type: z.literal('private') }).strict(),
  z.object({ type: z.literal('insurance'), provider: z.string().trim().min(1).max(160),
    plan: z.string().trim().min(1).max(160), memberNumber: z.string().trim().min(1).max(100) }).strict(),
]);
const movimiento = { operationId: z.uuid(), amountMinor: z.number().int().positive().max(2_000_000_000),
  currency: z.literal('ARS'), description: z.string().trim().min(1).max(500) };
export const esquemaMovimiento = z.discriminatedUnion('type', [
  z.object({ ...movimiento, type: z.enum(['charge', 'payment']) }).strict(),
  z.object({ ...movimiento, type: z.literal('reversal'), reversesId: z.uuid() }).strict(),
]);
export type DatosCobertura = z.infer<typeof esquemaCobertura>;
export type DatosMovimiento = z.infer<typeof esquemaMovimiento>;
