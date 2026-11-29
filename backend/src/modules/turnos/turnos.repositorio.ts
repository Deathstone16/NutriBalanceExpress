import { baseDatos } from '../../database/cliente.js';
import type { Paciente, Prisma } from '../../generated/prisma/client.js';
import type { SolicitudTurno } from './turnos.esquemas.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';

// El bloqueo del consultorio serializa reservas con distintos inicios pero intervalos solapados.
async function reservarIntervalo<T>(consultorioId: string, inicio: Date, fin: Date, crear: (base: Prisma.TransactionClient) => Promise<T>) {
  return baseDatos.$transaction(async base => {
    const clinicas = await base.$queryRaw<{ id: string }[]>`SELECT id FROM clinics WHERE id = ${consultorioId}::uuid FOR UPDATE`;
    if (!clinicas.length) throw recursoNoEncontrado();
    await base.turno.updateMany({ where: { consultorioId, estado: 'pending', correoConfirmadoEn: null,
      confirmacionVenceEn: { lt: new Date() } }, data: { estado: 'cancelled' } });
    const ocupado = await base.turno.findFirst({ where: {
      consultorioId, inicio: { lt: fin }, fin: { gt: inicio }, estado: { not: 'cancelled' },
    }, select: { id: true } });
    if (ocupado) throw new ErrorAplicacion(409, 'SLOT_UNAVAILABLE', 'El horario ya no está disponible.');
    return crear(base);
  });
}

export const repositorioTurnos = {
  buscar: (consultorioId: string, id: string) => baseDatos.turno.findUnique({ where: { id, consultorioId } }),
  buscarOcupados: (consultorioId: string, desde: Date, hasta: Date) => baseDatos.turno.findMany({
    where: { consultorioId, inicio: { lt: hasta }, fin: { gt: desde }, estado: { not: 'cancelled' } }, select: { inicio: true, fin: true },
  }),
  crear: (consultorioId: string, datos: SolicitudTurno, pacienteId: string | null, inicio: Date, fin: Date, tokenHash: string, venceEn: Date) => reservarIntervalo(consultorioId, inicio, fin, base => base.turno.create({ data: {
    consultorioId, pacienteId, nombreContacto: datos.contactName, telefonoContacto: datos.contactPhone,
    correoContacto: datos.contactEmail, documentoContacto: datos.contactDocumentNumber, inicio, fin,
    tokenConfirmacionHash: tokenHash, confirmacionVenceEn: venceEn,
  } })),
  // Turno de la profesional: ya confirmado y vinculado a la ficha; los datos de contacto salen de ella.
  crearConfirmado: (paciente: Paciente, inicio: Date, fin: Date) => reservarIntervalo(paciente.consultorioId, inicio, fin, base => base.turno.create({ data: {
    consultorioId: paciente.consultorioId, pacienteId: paciente.id, nombreContacto: `${paciente.nombre} ${paciente.apellido}`.slice(0, 160),
    telefonoContacto: paciente.telefono, correoContacto: paciente.correo, documentoContacto: paciente.documento,
    inicio, fin, estado: 'confirmed', correoConfirmadoEn: new Date(),
  } })),
  buscarPorToken: (consultorioId: string, tokenHash: string) => baseDatos.turno.findFirst({ where: { consultorioId, tokenConfirmacionHash: tokenHash }, select: { id: true } }),
  // Libera horarios de solicitudes cuyo correo no se confirmó a tiempo.
  expirarSinConfirmar: (consultorioId: string) => baseDatos.turno.updateMany({
    where: { consultorioId, estado: 'pending', correoConfirmadoEn: null, confirmacionVenceEn: { lt: new Date() } },
    data: { estado: 'cancelled' },
  }),
  actualizarConfirmacion: (consultorioId: string, id: string, datos: { correoContacto: string; tokenConfirmacionHash: string; pacienteId: string | null }) =>
    baseDatos.turno.update({ where: { id, consultorioId }, data: datos }),
  cancelar: (consultorioId: string, id: string) => baseDatos.turno.update({ where: { id, consultorioId }, data: { estado: 'cancelled' } }),
  // Reconoce a quien ya es paciente: primero por DNI (único); si no, por correo solo cuando
  // hay una única ficha con ese correo y sin DNI cargado (un DNI distinto indica otra persona).
  reconocerPaciente: async (consultorioId: string, documento: string, correo?: string | null) => {
    const porDocumento = await baseDatos.paciente.findUnique({
      where: { consultorioId_documento: { consultorioId, documento } }, select: { id: true },
    });
    if (porDocumento) return porDocumento.id;
    if (!correo) return null;
    const porCorreo = await baseDatos.paciente.findMany({
      where: { consultorioId, correo: { equals: correo, mode: 'insensitive' }, documento: null }, select: { id: true }, take: 2,
    });
    return porCorreo.length === 1 ? porCorreo[0]!.id : null;
  },
  listar: (consultorioId: string, condicion: Prisma.TurnoWhereInput, pagina: number, tamanio: number) => {
    const where = { ...condicion, consultorioId };
    return baseDatos.$transaction([
      baseDatos.turno.findMany({ where, skip: (pagina - 1) * tamanio, take: tamanio, orderBy: [{ inicio: 'asc' }, { id: 'asc' }] }),
      baseDatos.turno.count({ where }),
    ]);
  },
};

// Bloqueo compartido por los casos de uso que escriben sobre un turno.
export async function bloquearTurno(transaccion: Prisma.TransactionClient, consultorioId: string, id: string) {
  const filas = await transaccion.$queryRaw<{ id: string }[]>`
    SELECT id FROM appointments WHERE id = ${id}::uuid AND clinic_id = ${consultorioId}::uuid FOR UPDATE
  `;
  if (filas.length === 0) return null;
  return transaccion.turno.findUnique({ where: { id, consultorioId } });
}
