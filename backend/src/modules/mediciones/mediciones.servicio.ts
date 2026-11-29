import { DateTime } from 'luxon';
import { baseDatos } from '../../database/cliente.js';
import { Prisma, type Medicion } from '../../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { fechaCivil, ZONA_CONSULTORIO } from '../../shared/fechas.js';
import { crearMetadatos } from '../../shared/validacion.js';
import { exigirModuloHabilitado } from '../preferencias-consultorio/preferencias.servicio.js';
import type { CambioMedicion, DatosMedicion, RangoMediciones } from './mediciones.esquemas.js';
import { presentarMedicion, presentarSerie } from './mediciones.presentador.js';

type AlcanceFicha = { pacienteId: string; consultorioId: string };

const alcancePaciente = ({ pacienteId, consultorioId }: AlcanceFicha) => ({ id: pacienteId, consultorioId });
const alcanceRegistro = ({ pacienteId, consultorioId }: AlcanceFicha) => ({ pacienteId, paciente: { consultorioId } });

async function exigirPaciente(transaccion: Prisma.TransactionClient, alcance: AlcanceFicha) {
  const paciente = await transaccion.paciente.findUnique({ where: alcancePaciente(alcance), select: { id: true } });
  if (!paciente) throw recursoNoEncontrado('No se encontró el paciente.');
}

async function exigirConsulta(transaccion: Prisma.TransactionClient, alcance: AlcanceFicha, consultaId?: string | null) {
  if (consultaId == null) return;
  const consulta = await transaccion.consulta.findUnique({
    where: { id: consultaId, ...alcanceRegistro(alcance) }, select: { id: true },
  });
  if (!consulta) throw recursoNoEncontrado('No se encontró la consulta.');
}

const camposNumericos = [
  'pesoKg', 'alturaCm', 'cinturaCm', 'grasaCorporalPct', 'masaMuscularPct', 'grasaVisceralNivel',
] as const;

function convertirCambio(datos: CambioMedicion) {
  return {
    registradoEn: datos.recordedAt,
    consultaId: datos.consultationId,
    pesoKg: datos.weightKg,
    alturaCm: datos.heightCm,
    cinturaCm: datos.waistCm,
    grasaCorporalPct: datos.bodyFatPct,
    masaMuscularPct: datos.muscleMassPct,
    grasaVisceralNivel: datos.visceralFatLevel,
    grasaVisceralEscala: datos.visceralFatScale,
  };
}

function validarMedidas(cambios: ReturnType<typeof convertirCambio>, anterior?: Medicion) {
  const combinado = (campo: typeof camposNumericos[number] | 'grasaVisceralEscala') =>
    cambios[campo] === undefined ? anterior?.[campo] : cambios[campo];
  if (camposNumericos.every(campo => combinado(campo) == null)) {
    throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'Ingresá al menos una medida.');
  }
  if (combinado('grasaVisceralEscala') != null && combinado('grasaVisceralNivel') == null) {
    throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'Ingresá el nivel de grasa visceral para registrar su escala.', [
      { field: 'visceralFatLevel', message: 'La escala requiere un nivel de grasa visceral.' },
    ]);
  }
}

async function verificarBioimpedancia(
  transaccion: Prisma.TransactionClient, consultorioId: string, cambios: ReturnType<typeof convertirCambio>, anterior?: Medicion,
) {
  const campos = ['grasaCorporalPct', 'masaMuscularPct', 'grasaVisceralNivel', 'grasaVisceralEscala'] as const;
  if (campos.some(campo => cambios[campo] !== undefined && (cambios[campo] !== null || anterior?.[campo] != null))) {
    await exigirModuloHabilitado(consultorioId, 'bioimpedance', transaccion);
  }
}

async function escribirMedicion(operacion: (transaccion: Prisma.TransactionClient) => Promise<Medicion>) {
  for (let intento = 1; ; intento += 1) {
    try {
      return presentarMedicion(await baseDatos.$transaction(operacion, { isolationLevel: 'Serializable' }));
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
      if (error.code === 'P2002') {
        throw new ErrorAplicacion(409, 'MEASUREMENT_ALREADY_LINKED', 'La consulta ya tiene una medición vinculada.');
      }
      if (error.code !== 'P2034') throw error;
      if (intento >= 3) {
        throw new ErrorAplicacion(409, 'MEASUREMENT_WRITE_CONFLICT', 'No se pudo guardar la medición debido a otra edición simultánea.');
      }
    }
  }
}

export async function listarMediciones(alcance: AlcanceFicha, pagina: number, tamanio: number) {
  return baseDatos.$transaction(async transaccion => {
    await exigirPaciente(transaccion, alcance);
    const where = alcanceRegistro(alcance);
    const mediciones = await transaccion.medicion.findMany({
      where, skip: (pagina - 1) * tamanio, take: tamanio, orderBy: [{ registradoEn: 'desc' }, { id: 'desc' }],
    });
    const total = await transaccion.medicion.count({ where });
    return { data: mediciones.map(presentarMedicion), meta: crearMetadatos(pagina, tamanio, total) };
  }, { isolationLevel: 'RepeatableRead' });
}

export function registrarMedicion(alcance: AlcanceFicha, datos: DatosMedicion) {
  const cambios = convertirCambio(datos);
  return escribirMedicion(async transaccion => {
    await exigirPaciente(transaccion, alcance);
    await exigirConsulta(transaccion, alcance, cambios.consultaId);
    validarMedidas(cambios);
    await verificarBioimpedancia(transaccion, alcance.consultorioId, cambios);
    return transaccion.medicion.create({
      data: { ...cambios, pacienteId: alcance.pacienteId, registradoEn: datos.recordedAt },
    });
  });
}

export function editarMedicion(alcance: AlcanceFicha, id: string, datos: CambioMedicion) {
  const cambios = convertirCambio(datos);
  return escribirMedicion(async transaccion => {
    const where = { id, ...alcanceRegistro(alcance) };
    const anterior = await transaccion.medicion.findUnique({ where });
    if (!anterior) throw recursoNoEncontrado('No se encontró la medición.');
    await exigirConsulta(transaccion, alcance, cambios.consultaId);
    validarMedidas(cambios, anterior);
    await verificarBioimpedancia(transaccion, alcance.consultorioId, cambios, anterior);
    return transaccion.medicion.update({ where, data: cambios });
  });
}

export async function consultarTendencias(alcance: AlcanceFicha, { from, to }: RangoMediciones) {
  const inicio = DateTime.fromISO(from, { zone: ZONA_CONSULTORIO });
  const finExclusivo = DateTime.fromISO(to, { zone: ZONA_CONSULTORIO }).plus({ days: 1 });
  const alcanceConsulta = alcanceRegistro(alcance);
  return baseDatos.$transaction(async transaccion => {
    await exigirPaciente(transaccion, alcance);
    const mediciones = await transaccion.medicion.findMany({
      where: { ...alcanceConsulta, registradoEn: { gte: inicio.toJSDate(), lt: finExclusivo.toJSDate() } },
    });
    const consultas = await transaccion.consulta.findMany({
      where: {
        ...alcanceConsulta, fecha: { gte: fechaCivil(from), lte: fechaCivil(to) }, medicion: { is: null },
        OR: [{ pesoKg: { not: null } }, { alturaCm: { not: null } }, { cinturaCm: { not: null } }],
      },
      select: { id: true, fecha: true, pesoKg: true, alturaCm: true, cinturaCm: true },
    });
    return { from, to, timeZone: ZONA_CONSULTORIO, ...presentarSerie(mediciones, consultas) };
  }, { isolationLevel: 'RepeatableRead' });
}

function presentarInterpretacion(pacienteId: string, registro: { texto: string | null; version: number; actualizadoEn: Date; autorId: string } | null) {
  return { patientId: pacienteId, text: registro?.texto ?? null, version: registro?.version ?? 0,
    updatedAt: registro?.actualizadoEn.toISOString() ?? null, authorId: registro?.autorId ?? null };
}

export async function consultarInterpretacion(alcance: AlcanceFicha) {
  return baseDatos.$transaction(async transaccion => {
    await exigirPaciente(transaccion, alcance);
    const registro = await transaccion.interpretacionMedicion.findUnique({ where: { pacienteId: alcance.pacienteId } });
    return presentarInterpretacion(alcance.pacienteId, registro);
  }, { isolationLevel: 'RepeatableRead' });
}

export async function guardarInterpretacion(alcance: AlcanceFicha, autorId: string, datos: { text: string | null; version: number }) {
  const conflicto = () => new ErrorAplicacion(409, 'MEASUREMENT_INTERPRETATION_CONFLICT', 'La interpretación cambió. Recargá antes de guardar.');
  try {
    return await baseDatos.$transaction(async transaccion => {
      await exigirPaciente(transaccion, alcance);
      if (datos.version === 0) {
        const registro = await transaccion.interpretacionMedicion.create({ data: {
          pacienteId: alcance.pacienteId, autorId, texto: datos.text,
        } });
        return presentarInterpretacion(alcance.pacienteId, registro);
      }
      const actualizado = await transaccion.interpretacionMedicion.updateMany({
        where: { ...alcanceRegistro(alcance), version: datos.version },
        data: { texto: datos.text, autorId, version: { increment: 1 } },
      });
      if (actualizado.count !== 1) throw conflicto();
      const registro = await transaccion.interpretacionMedicion.findUniqueOrThrow({ where: { pacienteId: alcance.pacienteId } });
      return presentarInterpretacion(alcance.pacienteId, registro);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw conflicto();
    throw error;
  }
}

export async function consultarActividadMediciones(consultorioId: string, months: number) {
  // Un único snapshot PostgreSQL define el reloj, los límites y todos los conteos.
  const filas = await baseDatos.$queryRaw<Array<{ month: string; patientCount: bigint; totalUniquePatients: bigint; from: string; to: string }>>(Prisma.sql`
    WITH limites AS (
      SELECT NOW() AS ahora,
        (date_trunc('month', NOW() AT TIME ZONE ${ZONA_CONSULTORIO}) - (${months} - 1) * interval '1 month')::date AS desde,
        (NOW() AT TIME ZONE ${ZONA_CONSULTORIO})::date AS hasta
    ), actividad AS (
      SELECT m.patient_id, (m.recorded_at AT TIME ZONE ${ZONA_CONSULTORIO})::date AS dia
      FROM measurements m JOIN patients p ON p.id = m.patient_id CROSS JOIN limites l
      WHERE p.clinic_id = ${consultorioId}::uuid
        AND m.recorded_at >= l.desde::timestamp AT TIME ZONE ${ZONA_CONSULTORIO} AND m.recorded_at < l.ahora
      UNION ALL
      SELECT c.patient_id, c.date AS dia
      FROM consultations c JOIN patients p ON p.id = c.patient_id CROSS JOIN limites l
      WHERE p.clinic_id = ${consultorioId}::uuid AND c.date >= l.desde AND c.date <= l.hasta
        AND (c.weight_kg IS NOT NULL OR c.height_cm IS NOT NULL OR c.waist_cm IS NOT NULL)
        AND NOT EXISTS (SELECT 1 FROM measurements m WHERE m.consultation_id = c.id AND m.patient_id = c.patient_id)
    ), meses AS (
      SELECT generate_series(l.desde::timestamp, date_trunc('month', l.hasta::timestamp), interval '1 month') AS mes FROM limites l
    )
    SELECT to_char(mes, 'YYYY-MM') AS month, count(DISTINCT a.patient_id) AS "patientCount",
      (SELECT count(DISTINCT patient_id) FROM actividad) AS "totalUniquePatients",
      to_char(l.desde, 'YYYY-MM-DD') AS "from", to_char(l.hasta, 'YYYY-MM-DD') AS "to"
    FROM meses CROSS JOIN limites l LEFT JOIN actividad a ON date_trunc('month', a.dia::timestamp) = meses.mes
    GROUP BY mes, l.desde, l.hasta ORDER BY mes
  `);
  return { months, timeZone: ZONA_CONSULTORIO, from: filas[0]!.from, to: filas[0]!.to,
    data: filas.map(fila => ({ month: fila.month, patientCount: Number(fila.patientCount) })),
    totalUniquePatients: Number(filas[0]!.totalUniquePatients) };
}
