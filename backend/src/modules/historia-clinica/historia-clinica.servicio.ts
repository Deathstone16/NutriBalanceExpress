import { baseDatos } from '../../database/cliente.js';
import { Prisma } from '../../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearMetadatos } from '../../shared/validacion.js';
import type { CrearAntecedente, EditarAntecedente, EditarHistoria } from './historia-clinica.esquemas.js';
import { presentarConsulta } from '../consultas/consultas.presentador.js';
import { presentarPaciente } from '../pacientes/pacientes.presentador.js';

const seleccionHistoria = {
  id: true,
  antecedentes: true,
  alergias: true,
  medicacion: true,
  diagnosticoNutricional: true,
  patologias: true,
  intolerancias: true,
  recordatorioAlimentario24h: true,
  versionClinica: true,
} satisfies Prisma.PacienteSelect;

const seleccionAntecedente = {
  id: true,
  descripcion: true,
  parentesco: true,
  archivadoEn: true,
  creadoEn: true,
  actualizadoEn: true,
} satisfies Prisma.AntecedenteFamiliarSelect;

type AlcancePaciente = { id: string; consultorioId: string };
type Historia = Prisma.PacienteGetPayload<{ select: typeof seleccionHistoria }>;
type Antecedente = Prisma.AntecedenteFamiliarGetPayload<{ select: typeof seleccionAntecedente }>;

function presentarHistoria(historia: Historia) {
  return {
    patientId: historia.id,
    background: historia.antecedentes,
    allergies: historia.alergias,
    medication: historia.medicacion,
    nutritionalDiagnosis: historia.diagnosticoNutricional,
    pathologies: historia.patologias,
    intolerances: historia.intolerancias,
    foodRecall24h: historia.recordatorioAlimentario24h,
    version: historia.versionClinica,
  };
}

function presentarAntecedente(antecedente: Antecedente) {
  return {
    id: antecedente.id,
    description: antecedente.descripcion,
    relationship: antecedente.parentesco,
    archivedAt: antecedente.archivadoEn?.toISOString() ?? null,
    createdAt: antecedente.creadoEn.toISOString(),
    updatedAt: antecedente.actualizadoEn.toISOString(),
  };
}

export async function obtenerHistoria(alcance: AlcancePaciente) {
  const historia = await baseDatos.paciente.findUnique({ where: alcance, select: seleccionHistoria });
  if (!historia) throw recursoNoEncontrado();
  return presentarHistoria(historia);
}

export async function editarHistoria(alcance: AlcancePaciente, datos: EditarHistoria) {
  const [historia] = await baseDatos.paciente.updateManyAndReturn({
    where: { ...alcance, versionClinica: datos.version },
    data: {
      antecedentes: datos.background,
      alergias: datos.allergies,
      medicacion: datos.medication,
      diagnosticoNutricional: datos.nutritionalDiagnosis,
      patologias: datos.pathologies,
      intolerancias: datos.intolerances,
      recordatorioAlimentario24h: datos.foodRecall24h,
      versionClinica: { increment: 1 },
    },
    select: seleccionHistoria,
  });
  if (historia) return presentarHistoria(historia);
  const paciente = await baseDatos.paciente.findUnique({ where: alcance, select: { id: true } });
  if (!paciente) throw recursoNoEncontrado();
  throw new ErrorAplicacion(409, 'CLINICAL_HISTORY_CONFLICT', 'La historia clínica cambió. Volvé a consultarla antes de guardar.');
}

export async function listarFamilia(alcance: AlcancePaciente, pagina: number, tamanio: number) {
  const activos = { paciente: alcance, archivadoEn: null } satisfies Prisma.AntecedenteFamiliarWhereInput;
  const [paciente, antecedentes, total] = await baseDatos.$transaction([
    baseDatos.paciente.findUnique({ where: alcance, select: { id: true } }),
    baseDatos.antecedenteFamiliar.findMany({
      where: activos,
      orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
      skip: (pagina - 1) * tamanio,
      take: tamanio,
      select: seleccionAntecedente,
    }),
    baseDatos.antecedenteFamiliar.count({ where: activos }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  if (!paciente) throw recursoNoEncontrado();
  return { data: antecedentes.map(presentarAntecedente), meta: crearMetadatos(pagina, tamanio, total) };
}

export async function crearAntecedente(alcance: AlcancePaciente, datos: CrearAntecedente) {
  try {
    const antecedente = await baseDatos.antecedenteFamiliar.create({
      data: {
        paciente: { connect: alcance },
        descripcion: datos.description,
        parentesco: datos.relationship,
      },
      select: seleccionAntecedente,
    });
    return presentarAntecedente(antecedente);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2018', 'P2025'].includes(error.code)) {
      throw recursoNoEncontrado();
    }
    throw error;
  }
}

export async function editarAntecedente(alcance: AlcancePaciente, id: string, datos: EditarAntecedente) {
  const where = { id, paciente: alcance };
  const [antecedente] = await baseDatos.antecedenteFamiliar.updateManyAndReturn({
    where: { ...where, archivadoEn: null },
    data: {
      descripcion: datos.description,
      parentesco: datos.relationship,
      archivadoEn: datos.archived ? new Date() : undefined,
    },
    select: seleccionAntecedente,
  });
  if (antecedente) return presentarAntecedente(antecedente);
  if (datos.archived) {
    const archivado = await baseDatos.antecedenteFamiliar.findUnique({ where, select: seleccionAntecedente });
    if (archivado) return presentarAntecedente(archivado);
  }
  throw recursoNoEncontrado();
}

export async function comprobarPaciente(alcance: AlcancePaciente) {
  if (!await baseDatos.paciente.findUnique({ where: alcance, select: { id: true } })) throw recursoNoEncontrado();
}

function presentarNota(consulta: { id: string; notaPrivada: string | null; notaPrivadaActualizadaEn: Date | null }) {
  return { consultationId: consulta.id, note: consulta.notaPrivada, updatedAt: consulta.notaPrivadaActualizadaEn?.toISOString() ?? null };
}

export async function obtenerNota(alcance: AlcancePaciente, consultaId: string) {
  const consulta = await baseDatos.consulta.findUnique({ where: { id: consultaId, paciente: alcance } });
  if (!consulta) throw recursoNoEncontrado();
  return presentarNota(consulta);
}

export async function guardarNota(alcance: AlcancePaciente, consultaId: string, nota: string | null) {
  // A private note has its own timestamp; preserve the historical consultation timestamp.
  const [consulta] = await baseDatos.$queryRaw<Array<{ id: string; notaPrivada: string | null; notaPrivadaActualizadaEn: Date }>>(Prisma.sql`
    UPDATE consultations AS c SET private_note = ${nota}, private_note_updated_at = now()
    FROM patients AS p
    WHERE c.id = ${consultaId}::uuid AND c.patient_id = p.id
      AND p.id = ${alcance.id}::uuid AND p.clinic_id = ${alcance.consultorioId}::uuid
    RETURNING c.id, c.private_note AS "notaPrivada", c.private_note_updated_at AS "notaPrivadaActualizadaEn"
  `);
  if (!consulta) throw recursoNoEncontrado();
  return presentarNota(consulta);
}

function presentarObjetivo(objetivo: {
  id: string; descripcion: string; visibilidad: string; archivadoEn: Date | null; creadoEn: Date; actualizadoEn: Date;
}) {
  return {
    id: objetivo.id, description: objetivo.descripcion, visibility: objetivo.visibilidad,
    status: objetivo.archivadoEn ? 'archived' : 'active', archivedAt: objetivo.archivadoEn?.toISOString() ?? null,
    createdAt: objetivo.creadoEn.toISOString(), updatedAt: objetivo.actualizadoEn.toISOString(),
  };
}

export async function listarObjetivos(alcance: AlcancePaciente, pagina: number, tamanio: number) {
  const where = { paciente: alcance };
  const [paciente, objetivos, total] = await baseDatos.$transaction([
    baseDatos.paciente.findUnique({ where: alcance, select: { id: true } }),
    baseDatos.objetivoSeguimiento.findMany({ where, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * tamanio, take: tamanio }),
    baseDatos.objetivoSeguimiento.count({ where }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  if (!paciente) throw recursoNoEncontrado();
  return { data: objetivos.map(presentarObjetivo), meta: crearMetadatos(pagina, tamanio, total) };
}

export async function crearObjetivo(alcance: AlcancePaciente, descripcion: string) {
  try {
    return presentarObjetivo(await baseDatos.objetivoSeguimiento.create({ data: {
      paciente: { connect: alcance }, descripcion, visibilidad: 'private',
    } }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2018', 'P2025'].includes(error.code)) throw recursoNoEncontrado();
    throw error;
  }
}

export async function editarObjetivo(alcance: AlcancePaciente, id: string, datos: {
  description?: string; visibility?: 'private' | 'shared'; status?: 'active' | 'archived';
}) {
  const [objetivo] = await baseDatos.objetivoSeguimiento.updateManyAndReturn({
    where: { id, paciente: alcance, archivadoEn: null }, data: {
      descripcion: datos.description, visibilidad: datos.visibility,
      archivadoEn: datos.status === undefined ? undefined : datos.status === 'archived' ? new Date() : null,
    },
  });
  if (objetivo) return presentarObjetivo(objetivo);
  if (datos.status === 'archived' && datos.description === undefined && datos.visibility === undefined) {
    const archivado = await baseDatos.objetivoSeguimiento.findUnique({ where: { id, paciente: alcance } });
    if (archivado) return presentarObjetivo(archivado);
  }
  throw recursoNoEncontrado();
}

/** The portal must obtain its patient scope from the authenticated patient session. */
export async function proyectarObjetivosPortal(alcance: AlcancePaciente) {
  await comprobarPaciente(alcance);
  const objetivos = await baseDatos.objetivoSeguimiento.findMany({
    where: { paciente: alcance, visibilidad: 'shared', archivadoEn: null },
    select: { id: true, descripcion: true, actualizadoEn: true }, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }],
  });
  return objetivos.map(objetivo => ({ id: objetivo.id, description: objetivo.descripcion, updatedAt: objetivo.actualizadoEn.toISOString() }));
}

export async function listarObjetivosCompartidos(alcance: AlcancePaciente) {
  return (await proyectarObjetivosPortal(alcance)).map(({ id, description }) => ({ id, description }));
}

export async function exportarHistoria(alcance: AlcancePaciente, actorId: string) {
  return baseDatos.$transaction(async transaccion => {
    const paciente = await transaccion.paciente.findUnique({ where: alcance });
    if (!paciente) throw recursoNoEncontrado();
    const familiares = await transaccion.antecedenteFamiliar.findMany({ where: { pacienteId: alcance.id }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }] });
    const consultas = await transaccion.consulta.findMany({ where: { pacienteId: alcance.id }, orderBy: [{ fecha: 'asc' }, { id: 'asc' }] });
    const objetivos = await transaccion.objetivoSeguimiento.findMany({ where: { pacienteId: alcance.id }, orderBy: [{ creadoEn: 'asc' }, { id: 'asc' }] });
    const documento = {
      generatedAt: new Date().toISOString(), patient: presentarPaciente(paciente), clinicalHistory: presentarHistoria(paciente),
      familyHistory: familiares.map(presentarAntecedente),
      consultations: consultas.map(consulta => ({ ...presentarConsulta(consulta), privateNote: consulta.notaPrivada })),
      goals: objetivos.map(presentarObjetivo),
    };
    await transaccion.eventoAuditoria.create({ data: {
      actorId, consultorioId: alcance.consultorioId, accion: 'clinical_history.export', recurso: 'patient', recursoId: alcance.id,
    } });
    return documento;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
