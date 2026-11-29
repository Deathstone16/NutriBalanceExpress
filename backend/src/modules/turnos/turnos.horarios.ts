import { DateTime } from 'luxon';
import { baseDatos } from '../../database/cliente.js';
import { ErrorAplicacion } from '../../shared/errors/error-aplicacion.js';
import { obtenerAhora } from '../../shared/fechas.js';
import { CONFIGURACION_INICIAL } from '../preferencias-consultorio/preferencias.servicio.js';

export type ConfiguracionAgenda = Pick<typeof CONFIGURACION_INICIAL, 'zonaHoraria' | 'duracionBaseMinutos' | 'franjas'>;

export async function consultarConfiguracionAgenda(consultorioId: string): Promise<ConfiguracionAgenda> {
  const configuracion = await baseDatos.configuracionConsultorio.findUnique({ where: { consultorioId },
    select: { zonaHoraria: true, duracionBaseMinutos: true, franjas: true } });
  return configuracion ? { ...configuracion, franjas: configuracion.franjas as ConfiguracionAgenda['franjas'] } : CONFIGURACION_INICIAL;
}

/** Grilla civil del consultorio; los intervalos guardados siempre son instantes UTC. */
export function generarHorarios(fecha: string, ahora = obtenerAhora(), configuracion: ConfiguracionAgenda = CONFIGURACION_INICIAL) {
  const dia = DateTime.fromISO(fecha, { zone: configuracion.zonaHoraria }).startOf('day');
  const hoy = ahora.setZone(configuracion.zonaHoraria).startOf('day');
  if (!dia.isValid || dia.toISODate() !== fecha || dia < hoy || dia > hoy.plus({ days: 60 })) {
    throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'Elegí una fecha entre hoy y los próximos 60 días.', [{ field: 'date', message: 'Fecha fuera del rango disponible.' }]);
  }
  const minutos = (hora: string) => Number(hora.slice(0, 2)) * 60 + Number(hora.slice(3));
  const horarios = new Map<number, { startsAt: string; endsAt: string }>();
  for (const franja of configuracion.franjas.filter(franja => franja.day === dia.weekday)) {
    const desde = minutos(franja.start);
    const hasta = minutos(franja.end);
    for (let minuto = desde; minuto + configuracion.duracionBaseMinutos <= hasta; minuto += configuracion.duracionBaseMinutos) {
      const civil = DateTime.fromISO(`${fecha}T${String(Math.floor(minuto / 60)).padStart(2, '0')}:${String(minuto % 60).padStart(2, '0')}`, { zone: configuracion.zonaHoraria });
      // Luxon normaliza las horas inexistentes al adelantar el reloj: no ofrecerlas desplazadas.
      if (!civil.isValid || civil.toISODate() !== fecha || civil.hour * 60 + civil.minute !== minuto) continue;
      for (const inicio of civil.getPossibleOffsets()) {
        const fin = inicio.plus({ minutes: configuracion.duracionBaseMinutos });
        const minutoFin = fin.hour * 60 + fin.minute;
        if (inicio <= ahora || fin.toISODate() !== fecha || minutoFin > hasta || minutoFin < desde) continue;
        horarios.set(inicio.toMillis(), { startsAt: inicio.toUTC().toISO()!, endsAt: fin.toUTC().toISO()! });
      }
    }
  }
  return [...horarios.entries()].sort(([a], [b]) => a - b).map(([, horario]) => horario);
}
