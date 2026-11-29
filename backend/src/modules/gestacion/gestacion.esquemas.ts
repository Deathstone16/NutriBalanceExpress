import { z } from 'zod';
import { esquemaFecha, esquemaPaginacion, esquemaUuid } from '../../shared/validacion.js';

export const esquemaPaciente = z.object({ patientId: esquemaUuid });
export const esquemaEpisodio = esquemaPaciente.extend({ gestationId: esquemaUuid });
export const esquemaCrearEpisodio = z.object({ referenceDate: esquemaFecha.nullable().optional() }).strict();
export const esquemaEditarEpisodio = z.object({
  version: z.number().int().positive(),
  referenceDate: esquemaFecha.nullable().optional(),
  closedAt: esquemaFecha.nullable().optional(),
}).strict().refine(datos => datos.referenceDate !== undefined || datos.closedAt !== undefined,
  'Ingresá una fecha de referencia o de cierre.');
export const esquemaVincularMedicion = z.object({ measurementId: esquemaUuid }).strict();
export const esquemaListado = esquemaPaginacion;
