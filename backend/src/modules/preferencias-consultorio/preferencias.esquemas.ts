import { z } from 'zod';
import { IANAZone } from 'luxon';
import { texto } from '../../shared/validacion.js';

export const MODULOS = ['gestation', 'bioimpedance', 'laboratories', 'billing'] as const;
export type Modulo = typeof MODULOS[number];
const hora = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const franja = z.object({ day: z.number().int().min(1).max(7), start: hora, end: hora }).strict();
export const esquemaConfiguracion = z.object({
  version: z.number().int().min(0),
  name: texto(100),
  timeZone: texto(100).refine(valor => IANAZone.isValidZone(valor), 'Zona horaria inválida.'),
  address: z.string().trim().max(300).nullable(),
  onlineRoomUrl: z.url().max(2000).refine(valor => new URL(valor).protocol === 'https:', 'Usá un enlace HTTPS.').nullable(),
  modalities: z.array(z.enum(['in_person', 'online'])).min(1).max(2).refine(valores => new Set(valores).size === valores.length),
  defaultDurationMinutes: z.number().int().min(5).max(240),
  weeklySlots: z.array(franja).max(70),
}).strict().superRefine((datos, contexto) => {
  const ordenadas = [...datos.weeklySlots].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  for (let indice = 0; indice < ordenadas.length; indice += 1) {
    const actual = ordenadas[indice]!;
    const anterior = ordenadas[indice - 1];
    if (actual.start >= actual.end || (anterior?.day === actual.day && anterior.end > actual.start)) {
      contexto.addIssue({ code: 'custom', path: ['weeklySlots'], message: 'Las franjas deben tener inicio anterior al fin y no superponerse.' });
    }
    const minutos = (valor: string) => Number(valor.slice(0, 2)) * 60 + Number(valor.slice(3));
    if (minutos(actual.end) - minutos(actual.start) < datos.defaultDurationMinutes) {
      contexto.addIssue({ code: 'custom', path: ['weeklySlots'], message: 'Cada franja debe admitir al menos un turno de la duración base.' });
    }
  }
});

export const esquemaModulos = z.object({
  version: z.number().int().min(0),
  modules: z.object({ gestation: z.boolean().optional(), bioimpedance: z.boolean().optional(), laboratories: z.boolean().optional(), billing: z.boolean().optional() })
    .strict().refine(valor => Object.values(valor).some(campo => campo !== undefined), 'Indicá al menos un módulo.'),
}).strict();
export const esquemaPerfil = z.object({
  version: z.number().int().min(0), displayName: texto(100), specialty: z.string().trim().max(120).nullable(),
  registrations: z.array(texto(100)).max(20).refine(valores => new Set(valores).size === valores.length),
}).strict();
export type Configuracion = z.infer<typeof esquemaConfiguracion>;
export type CambioModulos = z.infer<typeof esquemaModulos>;
export type Perfil = z.infer<typeof esquemaPerfil>;
