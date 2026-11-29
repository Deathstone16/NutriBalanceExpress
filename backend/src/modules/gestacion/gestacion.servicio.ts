import { DateTime } from 'luxon';
import { baseDatos } from '../../database/cliente.js';
import { Prisma, type EpisodioGestacional, type ControlGestacional } from '../../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { ZONA_CONSULTORIO } from '../../shared/fechas.js';
import { crearMetadatos } from '../../shared/validacion.js';
import { exigirModuloHabilitado } from '../preferencias-consultorio/preferencias.servicio.js';

type Alcance = { pacienteId: string; consultorioId: string };
type Instantanea = { recordedAt: string; date: string; timeZone: string; weightKg: number | null; heightCm: number | null; bmi: number | null };
const fecha = (valor: Date | null) => valor?.toISOString().slice(0, 10) ?? null;
const json = (valor: unknown) => JSON.parse(JSON.stringify(valor)) as Prisma.InputJsonValue;
const historial = (valor: Prisma.JsonValue) => Array.isArray(valor) ? valor : [];
const conflicto = () => new ErrorAplicacion(409, 'GESTATION_WRITE_CONFLICT', 'El episodio cambió. Actualizá la ficha antes de guardar.');

async function exigirAlcance(tx: Prisma.TransactionClient, alcance: Alcance) {
  const paciente = await tx.paciente.findFirst({ where: { id: alcance.pacienteId, consultorioId: alcance.consultorioId }, select: { id: true } });
  if (!paciente) throw recursoNoEncontrado('No se encontró el paciente.');
  await exigirModuloHabilitado(alcance.consultorioId, 'gestation', tx);
}

async function exigirEpisodio(tx: Prisma.TransactionClient, alcance: Alcance, id: string) {
  await exigirAlcance(tx, alcance);
  const episodio = await tx.episodioGestacional.findFirst({ where: { id, pacienteId: alcance.pacienteId, paciente: { consultorioId: alcance.consultorioId } } });
  if (!episodio) throw recursoNoEncontrado('No se encontró el episodio gestacional.');
  return episodio;
}

function presentarEpisodio(episodio: EpisodioGestacional) {
  return { id: episodio.id, patientId: episodio.pacienteId, referenceDate: fecha(episodio.fechaReferencia),
    referenceType: 'gestational_day_zero', closedAt: fecha(episodio.cerradoEn), version: episodio.version,
    history: episodio.historial, createdAt: episodio.creadoEn.toISOString(), updatedAt: episodio.actualizadoEn.toISOString() };
}

function calcularResultado(episodio: EpisodioGestacional, datos: Instantanea) {
  const referencia = fecha(episodio.fechaReferencia);
  const diferencia = referencia === null ? null : Math.round(DateTime.fromISO(datos.date, { zone: 'UTC' })
    .diff(DateTime.fromISO(referencia, { zone: 'UTC' }), 'days').days);
  const edadDisponible = diferencia !== null && diferencia >= 0;
  return { episodeVersion: episodio.version, referenceDate: referencia,
    weeks: edadDisponible ? Math.floor(diferencia / 7) : null,
    days: edadDisponible ? diferencia % 7 : null,
    classification: null, clinicalReference: null, clinicalReferenceVersion: null,
    classificationStatus: referencia === null ? 'missing_reference_date' : !edadDisponible ? 'before_reference_date' : 'reference_not_validated',
    calculatedAt: new Date().toISOString() };
}

function presentarControl(control: ControlGestacional) {
  const resultados = historial(control.resultados);
  return { id: control.id, episodeId: control.episodioId, measurementId: control.medicionId,
    ...(control.datosOriginales as unknown as Instantanea), result: resultados.at(-1) ?? null, results: resultados,
    createdAt: control.creadoEn.toISOString() };
}

async function escribir<T>(operacion: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let intento = 0; ; intento++) {
    try { return await baseDatos.$transaction(operacion, { isolationLevel: 'Serializable' }); }
    catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError)) throw error;
      if (error.code === 'P2002') throw new ErrorAplicacion(409, 'GESTATION_CONFLICT', 'Ya existe un episodio activo o la medición está vinculada a un episodio.');
      if (error.code === 'P2025') throw conflicto();
      if (error.code !== 'P2034') throw error;
      if (intento >= 2) throw conflicto();
    }
  }
}

export function listarEpisodios(alcance: Alcance, pagina: number, tamanio: number) {
  return baseDatos.$transaction(async tx => {
    await exigirAlcance(tx, alcance);
    const where = { pacienteId: alcance.pacienteId, paciente: { consultorioId: alcance.consultorioId } };
    const episodios = await tx.episodioGestacional.findMany({ where, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * tamanio, take: tamanio });
    return { data: episodios.map(presentarEpisodio), meta: crearMetadatos(pagina, tamanio, await tx.episodioGestacional.count({ where })) };
  }, { isolationLevel: 'RepeatableRead' });
}

export function consultarEpisodio(alcance: Alcance, id: string) {
  return baseDatos.$transaction(async tx => presentarEpisodio(await exigirEpisodio(tx, alcance, id)), { isolationLevel: 'RepeatableRead' });
}

export function crearEpisodio(alcance: Alcance, datos: { referenceDate?: string | null }) {
  return escribir(async tx => {
    await exigirAlcance(tx, alcance);
    if (await tx.episodioGestacional.findFirst({ where: { pacienteId: alcance.pacienteId, cerradoEn: null } })) {
      throw new ErrorAplicacion(409, 'GESTATION_ACTIVE_EXISTS', 'El paciente ya tiene un episodio gestacional activo.');
    }
    const episodio = await tx.episodioGestacional.create({ data: { pacienteId: alcance.pacienteId,
      fechaReferencia: datos.referenceDate ? new Date(datos.referenceDate) : null,
      historial: json([{ version: 1, referenceDate: datos.referenceDate ?? null, closedAt: null, changedAt: new Date().toISOString() }]) } });
    return presentarEpisodio(episodio);
  });
}

export function editarEpisodio(alcance: Alcance, id: string, datos: { version: number; referenceDate?: string | null; closedAt?: string | null }) {
  return escribir(async tx => {
    const anterior = await exigirEpisodio(tx, alcance, id);
    if (anterior.version !== datos.version) throw conflicto();
    const referenceDate = datos.referenceDate === undefined ? fecha(anterior.fechaReferencia) : datos.referenceDate;
    const closedAt = datos.closedAt === undefined ? fecha(anterior.cerradoEn) : datos.closedAt;
    if (closedAt && referenceDate && closedAt < referenceDate) throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'La fecha de cierre no puede ser anterior a la referencia.');
    const controles = await tx.controlGestacional.findMany({ where: { episodioId: id } });
    if (closedAt && controles.some(control => (control.datosOriginales as unknown as Instantanea).date > closedAt)) {
      throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'La fecha de cierre no puede ser anterior a un control registrado.');
    }
    const episodio = await tx.episodioGestacional.update({ where: { id, version: datos.version }, data: {
      fechaReferencia: referenceDate ? new Date(referenceDate) : null, cerradoEn: closedAt ? new Date(closedAt) : null,
      version: { increment: 1 }, historial: json([...historial(anterior.historial), { version: datos.version + 1, referenceDate, closedAt, changedAt: new Date().toISOString() }]),
    } });
    if (referenceDate !== fecha(anterior.fechaReferencia)) {
      for (const control of controles) await tx.controlGestacional.update({ where: { id: control.id }, data: {
        resultados: json([...historial(control.resultados), calcularResultado(episodio, control.datosOriginales as unknown as Instantanea)]),
      } });
    }
    return presentarEpisodio(episodio);
  });
}

export function vincularMedicion(alcance: Alcance, id: string, medicionId: string) {
  return escribir(async tx => {
    const episodio = await exigirEpisodio(tx, alcance, id);
    const medicion = await tx.medicion.findFirst({ where: { id: medicionId, pacienteId: alcance.pacienteId, paciente: { consultorioId: alcance.consultorioId } } });
    if (!medicion) throw recursoNoEncontrado('No se encontró la medición.');
    const configuracion = await tx.configuracionConsultorio.findUnique({ where: { consultorioId: alcance.consultorioId }, select: { zonaHoraria: true } });
    const zona = configuracion?.zonaHoraria ?? ZONA_CONSULTORIO;
    const dia = DateTime.fromJSDate(medicion.registradoEn, { zone: zona }).toISODate()!;
    if (episodio.cerradoEn && dia > fecha(episodio.cerradoEn)!) throw new ErrorAplicacion(400, 'VALIDATION_ERROR', 'El control es posterior al cierre del episodio.');
    const peso = medicion.pesoKg === null ? null : Number(medicion.pesoKg);
    const altura = medicion.alturaCm === null ? null : Number(medicion.alturaCm);
    const datos: Instantanea = { recordedAt: medicion.registradoEn.toISOString(), date: dia, timeZone: zona, weightKg: peso, heightCm: altura,
      bmi: peso !== null && altura !== null && altura > 0 ? Math.round(peso / (altura / 100) ** 2 * 100) / 100 : null };
    return presentarControl(await tx.controlGestacional.create({ data: { episodioId: id, medicionId,
      datosOriginales: json(datos), resultados: json([calcularResultado(episodio, datos)]) } }));
  });
}

export function consultarCurva(alcance: Alcance, id: string) {
  return baseDatos.$transaction(async tx => {
    const episodio = await exigirEpisodio(tx, alcance, id);
    const configuracion = await tx.configuracionConsultorio.findUnique({ where: { consultorioId: alcance.consultorioId }, select: { zonaHoraria: true } });
    const controles = await tx.controlGestacional.findMany({ where: { episodioId: id } });
    const puntos = controles.map(presentarControl).sort((a, b) => a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id));
    return { episode: presentarEpisodio(episodio), timeZone: configuracion?.zonaHoraria ?? ZONA_CONSULTORIO,
      units: { weight: 'kg', height: 'cm', bmi: 'kg/m2', gestationalAge: 'weeks_days' },
      classificationEnabled: false, classificationReason: 'reference_not_validated', data: puntos };
  }, { isolationLevel: 'RepeatableRead' });
}
