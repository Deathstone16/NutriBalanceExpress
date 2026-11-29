import { Prisma } from '../../generated/prisma/client.js';
import { baseDatos } from '../../database/cliente.js';
import { bloquearConsultorio } from '../../shared/consultorio.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { obtenerPermisosComerciales } from '../comercial/comercial.acceso.js';
import type { PacienteRegistro } from './pacientes.presentador.js';

export interface FiltrosPacientes {
  busqueda?: string;
  pagina: number;
  tamanio: number;
}

export interface DatosCreacionPaciente {
  nombre: string;
  apellido: string;
  telefono: string;
  documento?: string | null;
  fechaNacimiento?: Date | null;
  correo?: string | null;
  antecedentes?: string | null;
  alergias?: string | null;
  medicacion?: string | null;
}

export type DatosEdicionPaciente = Partial<DatosCreacionPaciente>;

const seleccionPaciente = {
  id: true,
  nombre: true,
  apellido: true,
  telefono: true,
  documento: true,
  fechaNacimiento: true,
  correo: true,
  antecedentes: true,
  alergias: true,
  medicacion: true,
  activo: true,
  creadoEn: true,
  actualizadoEn: true,
} satisfies Prisma.PacienteSelect;

async function verificarCupo(base: Prisma.TransactionClient, consultorioId: string) {
  const { status, patientLimit } = await obtenerPermisosComerciales(consultorioId, new Date(), base);
  if (status !== 'active' && status !== 'legacy') {
    throw new ErrorAplicacion(403, 'COMMERCIAL_ACCESS_REQUIRED', 'El consultorio no puede activar pacientes.');
  }
  if (patientLimit === null) return;
  const cantidad = await base.paciente.count({ where: { consultorioId, activo: true } });
  if (cantidad >= patientLimit) {
    throw new ErrorAplicacion(409, 'PATIENT_LIMIT_REACHED', 'El consultorio alcanzó el cupo de pacientes activos.');
  }
}

export class PacientesRepositorio {
  async listar(consultorioId: string, filtros: FiltrosPacientes): Promise<{ pacientes: PacienteRegistro[]; total: number }> {
    const filtro: Prisma.PacienteWhereInput = { consultorioId };
    if (filtros.busqueda) {
      filtro.OR = [
        { nombre: { contains: filtros.busqueda, mode: 'insensitive' } },
        { apellido: { contains: filtros.busqueda, mode: 'insensitive' } },
        { documento: { contains: filtros.busqueda, mode: 'insensitive' } },
      ];
    }
    const [pacientes, total] = await baseDatos.$transaction([
      baseDatos.paciente.findMany({
        where: filtro,
        select: seleccionPaciente,
        orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }, { id: 'asc' }],
        skip: (filtros.pagina - 1) * filtros.tamanio,
        take: filtros.tamanio,
      }),
      baseDatos.paciente.count({ where: filtro }),
    ]);
    return { pacientes, total };
  }

  obtenerPorId(consultorioId: string, id: string): Promise<PacienteRegistro | null> {
    return baseDatos.paciente.findUnique({ where: { id, consultorioId }, select: seleccionPaciente });
  }

  crear(consultorioId: string, datos: DatosCreacionPaciente): Promise<PacienteRegistro> {
    return baseDatos.$transaction(async (base) => {
      await bloquearConsultorio(base, consultorioId);
      await verificarCupo(base, consultorioId);
      return base.paciente.create({ data: { ...datos, consultorioId }, select: seleccionPaciente });
    });
  }

  cambiarEstadoActivo(consultorioId: string, id: string, active: boolean) {
    return baseDatos.$transaction(async (base) => {
      await bloquearConsultorio(base, consultorioId);
      const paciente = await base.paciente.findUnique({ where: { id, consultorioId }, select: { activo: true } });
      if (!paciente) throw recursoNoEncontrado('No se encontró el paciente.');
      if (paciente.activo === active) return { id, active };
      if (active) await verificarCupo(base, consultorioId);
      await base.paciente.update({ where: { id, consultorioId }, data: { activo: active } });
      return { id, active };
    });
  }

  actualizar(consultorioId: string, id: string, datos: DatosEdicionPaciente): Promise<PacienteRegistro> {
    const editaClinica = datos.antecedentes !== undefined || datos.alergias !== undefined || datos.medicacion !== undefined;
    return baseDatos.paciente.update({
      where: { id, consultorioId },
      data: { ...datos, versionClinica: editaClinica ? { increment: 1 } : undefined },
      select: seleccionPaciente,
    });
  }
}

