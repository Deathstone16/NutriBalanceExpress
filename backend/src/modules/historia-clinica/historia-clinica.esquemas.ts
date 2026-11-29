import { z } from 'zod';
import { esquemaPaginacion, esquemaUuid, texto, textoOpcional } from '../../shared/validacion.js';
import { esquemaIdPaciente } from '../pacientes/pacientes.esquemas.js';

export const esquemaIdAntecedente = esquemaIdPaciente.extend({ id: esquemaUuid });
export const esquemaListadoFamiliar = esquemaPaginacion.strict();

export const esquemaEditarHistoria = z.object({
  version: z.number().int().min(1).max(2_147_483_647),
  background: textoOpcional(4000),
  allergies: textoOpcional(4000),
  medication: textoOpcional(4000),
  nutritionalDiagnosis: textoOpcional(4000),
  pathologies: textoOpcional(4000),
  intolerances: textoOpcional(4000),
  foodRecall24h: textoOpcional(8000),
}).strict().refine(
  ({ version: _version, ...campos }) => Object.keys(campos).length > 0,
  'Enviá al menos un campo para actualizar.',
);

const camposAntecedente = {
  description: texto(500),
  relationship: textoOpcional(80),
};

export const esquemaCrearAntecedente = z.object(camposAntecedente).strict();
export const esquemaEditarAntecedente = z.object({
  ...camposAntecedente,
  archived: z.literal(true),
}).partial().strict().refine(
  datos => Object.keys(datos).length > 0,
  'Enviá al menos un campo para actualizar.',
);

export type EditarHistoria = z.infer<typeof esquemaEditarHistoria>;
export type CrearAntecedente = z.infer<typeof esquemaCrearAntecedente>;
export type EditarAntecedente = z.infer<typeof esquemaEditarAntecedente>;

export const esquemaIdNota = esquemaIdPaciente.extend({ consultationId: esquemaUuid });
export const esquemaNota = z.object({ note: z.string().trim().max(8000).nullable() }).strict();
export const esquemaIdObjetivo = esquemaIdPaciente.extend({ goalId: esquemaUuid });
export const esquemaCrearObjetivo = z.object({ description: texto(1000) }).strict();
export const esquemaEditarObjetivo = z.object({
  description: texto(1000), visibility: z.enum(['private', 'shared']), status: z.enum(['active', 'archived']),
}).partial().strict().refine(datos => Object.keys(datos).length > 0, 'Enviá al menos un campo para actualizar.');
