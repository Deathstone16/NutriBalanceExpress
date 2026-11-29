import type { Response } from 'express';
import type { Prisma } from '../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from './errors/error-aplicacion.js';

/** Destino de la agenda pública v1 y de los registros del consultorio original. */
export const CONSULTORIO_INICIAL_ID = '00000000-0000-4000-8000-000000000001';

export async function bloquearConsultorio(base: Prisma.TransactionClient, consultorioId: string) {
  const filas = await base.$queryRaw<{id: string}[]>`SELECT id FROM clinics WHERE id = ${consultorioId}::uuid FOR UPDATE`;
  if (filas.length === 0) throw recursoNoEncontrado('No se encontró el consultorio.');
}

export function obtenerConsultorioProfesional(respuesta: Response): string {
  const consultorioId: unknown = respuesta.locals.consultorioId;
  if (typeof consultorioId !== 'string') {
    throw new ErrorAplicacion(403, 'FORBIDDEN', 'No tenés permiso para realizar esta operación.');
  }
  return consultorioId;
}
