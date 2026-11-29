import { baseDatos } from '../../database/cliente.js';
import { Prisma, type Licencia } from '../../generated/prisma/client.js';
import { recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { estadoLicencia, presentarLicencia, presentarPlan } from './comercial.presentador.js';

export function estadoAccesoComercial(
  consultorio: { suspendidoEn: Date | null; accesoHeredado: boolean },
  licencia: Pick<Licencia, 'inicio' | 'fin' | 'revocadaEn'> | null,
  ahora: Date,
) {
  if (consultorio.suspendidoEn !== null) return 'suspended';
  if (licencia && estadoLicencia(licencia, ahora) === 'active') return 'active';
  if (licencia) return 'read_only';
  return consultorio.accesoHeredado ? 'legacy' : 'pending';
}

async function consultarConsultorio(base: Prisma.TransactionClient, consultorioId: string) {
  const consultorio = await base.consultorio.findUnique({
    where: { id: consultorioId },
    select: { suspendidoEn: true, accesoHeredado: true },
  });
  if (!consultorio) throw recursoNoEncontrado('No se encontró el consultorio.');
  return consultorio;
}

async function consultarLicencia(base: Prisma.TransactionClient, consultorioId: string, ahora: Date) {
  const sinRevocacionAlConsultar = { OR: [{ revocadaEn: null }, { revocadaEn: { gt: ahora } }] };
  const select = { id: true, inicio: true, fin: true, revocadaEn: true, cupoPacientes: true } as const;
  const orderBy = [{ inicio: 'desc' }, { creadoEn: 'desc' }, { id: 'asc' }] satisfies Prisma.LicenciaOrderByWithRelationInput[];
  const vigente = await base.licencia.findFirst({
    where: {
      consultorioId, inicio: { lte: ahora },
      AND: [sinRevocacionAlConsultar, { OR: [{ fin: null }, { fin: { gt: ahora } }] }],
    },
    select,
    orderBy,
  });
  return vigente ?? await base.licencia.findFirst({
    where: {
      consultorioId, inicio: { lte: ahora },
      OR: [{ revocadaEn: null }, { revocadaEn: { gt: base.licencia.fields.inicio } }],
    },
    select,
    orderBy,
  });
}

async function consultarPermisos(base: Prisma.TransactionClient, consultorioId: string, ahora: Date) {
  const consultorio = await consultarConsultorio(base, consultorioId);
  const licencia = consultorio.suspendidoEn === null ? await consultarLicencia(base, consultorioId, ahora) : null;
  return { status: estadoAccesoComercial(consultorio, licencia, ahora), patientLimit: licencia?.cupoPacientes ?? null };
}

export async function obtenerPermisosComerciales(consultorioId: string, ahora = new Date(), base?: Prisma.TransactionClient) {
  if (base) return consultarPermisos(base, consultorioId, ahora);
  return baseDatos.$transaction(transaccion => consultarPermisos(transaccion, consultorioId, ahora),
    { isolationLevel: 'RepeatableRead' });
}

async function consultarDerecho(base: Prisma.TransactionClient, consultorioId: string, ahora: Date) {
  const consultorio = await consultarConsultorio(base, consultorioId);
  const registro = await consultarLicencia(base, consultorioId, ahora);
  const licencia = registro && await base.licencia.findUniqueOrThrow({ where: { id: registro.id }, include: { plan: true } });
  const proxima = await base.licencia.findFirst({
    where: {
      consultorioId, inicio: { gt: ahora },
      OR: [{ revocadaEn: null }, { revocadaEn: { gt: ahora } }],
    },
    orderBy: [{ inicio: 'asc' }, { id: 'asc' }],
  });
  const status = estadoAccesoComercial(consultorio, licencia, ahora);
  const reason = status === 'read_only' && licencia ? estadoLicencia(licencia, ahora)
    : status === 'pending' && proxima ? 'scheduled' : status;
  const plan = licencia && presentarPlan({
    ...licencia.plan, cupoPacientes: licencia.cupoPacientes, modulos: licencia.modulos,
  });
  const activePatients = await base.paciente.count({ where: { consultorioId, activo: true } });
  return {
    acceso: {
      clinicId: consultorioId, status, reason, mode: licencia ? 'license' as const : null, plan, activePatients,
      startsAt: licencia?.inicio ?? null, endsAt: licencia?.fin ?? null, nextStartsAt: proxima?.inicio ?? null,
    },
    licencia,
    proxima,
  };
}

export async function obtenerAccesoComercial(consultorioId: string, ahora = new Date(), base?: Prisma.TransactionClient) {
  if (base) return (await consultarDerecho(base, consultorioId, ahora)).acceso;
  return baseDatos.$transaction(async transaccion => (await consultarDerecho(transaccion, consultorioId, ahora)).acceso,
    { isolationLevel: 'RepeatableRead' });
}

export async function obtenerFacturacionAdministrativa(consultorioId: string, ahora = new Date()) {
  return baseDatos.$transaction(async transaccion => {
    const { acceso, licencia, proxima } = await consultarDerecho(transaccion, consultorioId, ahora);
    return {
      access: acceso,
      license: licencia && presentarLicencia(licencia, ahora),
      nextLicense: proxima && presentarLicencia(proxima, ahora),
    };
  }, { isolationLevel: 'RepeatableRead' });
}
