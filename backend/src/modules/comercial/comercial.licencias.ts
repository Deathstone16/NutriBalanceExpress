import { createHash } from 'node:crypto';
import { baseDatos } from '../../database/cliente.js';
import { Prisma } from '../../generated/prisma/client.js';
import { bloquearConsultorio } from '../../shared/consultorio.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearMetadatos } from '../../shared/validacion.js';
import { claveOfertaLicencia, exigirPlan } from './comercial.catalogo.js';
import type { CambioLicencia, DatosEmision } from './comercial.esquemas.js';
import { presentarLicencia } from './comercial.presentador.js';

function conflicto(codigo: string, mensaje: string) {
  return new ErrorAplicacion(409, codigo, mensaje);
}

async function exigirVigenciaDisponible(
  base: Prisma.TransactionClient, consultorioId: string, inicio: Date, fin: Date | null, excluirId?: string,
) {
  const superpuesta = await base.licencia.findFirst({
    where: {
      consultorioId, id: excluirId ? { not: excluirId } : undefined, revocadaEn: null,
      inicio: fin ? { lt: fin } : undefined, OR: [{ fin: null }, { fin: { gt: inicio } }],
    },
    select: { id: true },
  });
  if (superpuesta) {
    throw conflicto('LICENSE_OVERLAP', 'El consultorio ya tiene una licencia que coincide con esta vigencia.');
  }
}

function calcularHuella(datos: DatosEmision) {
  const origen = 'saleReference' in datos ? [datos.saleReference, datos.currency] : [datos.courtesyReason];
  return createHash('sha256')
    .update(JSON.stringify([datos.planId, datos.startsAt, datos.endsAt, origen])).digest('hex');
}

async function determinarPrecio(base: Prisma.TransactionClient, datos: DatosEmision, ahora: Date) {
  if (!('saleReference' in datos)) return null;
  const plazo = datos.endsAt === null ? null : (datos.endsAt.getTime() - datos.startsAt.getTime()) / 86_400_000;
  const precio = Number.isInteger(plazo) || plazo === null ? await base.precioComercial.findFirst({
    where: {
      planId: datos.planId, modalidad: 'license', moneda: datos.currency,
      claveOferta: claveOfertaLicencia(plazo), vigenteDesde: { lte: ahora }, publicadoEn: { lte: ahora },
    },
    orderBy: { vigenteDesde: 'desc' },
  }) : null;
  if (!precio) throw conflicto('LICENSE_PRICE_UNAVAILABLE', 'No hay un precio vigente para el plan, la moneda y el plazo elegidos.');
  return precio;
}

export async function listarLicencias(consultorioId: string, pagina: number, tamanio: number, ahora = new Date()) {
  return baseDatos.$transaction(async transaccion => {
    const consultorio = await transaccion.consultorio.findUnique({ where: { id: consultorioId }, select: { id: true } });
    if (!consultorio) throw recursoNoEncontrado('No se encontró el consultorio.');
    const where = { consultorioId };
    const licencias = await transaccion.licencia.findMany({
      where, skip: (pagina - 1) * tamanio, take: tamanio,
      orderBy: [{ inicio: 'desc' }, { id: 'desc' }],
    });
    const total = await transaccion.licencia.count({ where });
    return { data: licencias.map(licencia => presentarLicencia(licencia, ahora)), meta: crearMetadatos(pagina, tamanio, total) };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function emitirLicencia(actorId: string, consultorioId: string, datos: DatosEmision, ahora = new Date()) {
  const huellaSolicitud = calcularHuella(datos);
  try {
    return await baseDatos.$transaction(async transaccion => {
      await bloquearConsultorio(transaccion, consultorioId);
      const existente = await transaccion.licencia.findUnique({
        where: { consultorioId_claveIdempotencia: { consultorioId, claveIdempotencia: datos.idempotencyKey } },
      });
      if (existente) {
        if (existente.huellaSolicitud !== huellaSolicitud) {
          throw conflicto('IDEMPOTENCY_CONFLICT', 'La clave de operación ya se usó con otros datos.');
        }
        return { licencia: presentarLicencia(existente, ahora), creada: false };
      }

      const referenciaVenta = 'saleReference' in datos ? datos.saleReference : null;
      if (referenciaVenta && await transaccion.licencia.findUnique({ where: { referenciaVenta }, select: { id: true } })) {
        throw conflicto('SALE_ALREADY_LINKED', 'La referencia de venta ya está vinculada a una licencia.');
      }
      await exigirVigenciaDisponible(transaccion, consultorioId, datos.startsAt, datos.endsAt);
      const plan = await exigirPlan(transaccion, datos.planId);
      const precio = await determinarPrecio(transaccion, datos, ahora);
      const motivoCortesia = 'courtesyReason' in datos ? datos.courtesyReason : null;
      const licencia = await transaccion.licencia.create({
        data: {
          consultorioId, planId: plan.id, precioId: precio?.id, importeMinor: precio?.importeMinor, moneda: precio?.moneda,
          cupoPacientes: plan.cupoPacientes, modulos: plan.modulos, referenciaVenta, motivoCortesia,
          claveIdempotencia: datos.idempotencyKey, huellaSolicitud, inicio: datos.startsAt, fin: datos.endsAt,
        },
      });
      await transaccion.eventoAuditoria.create({
        data: {
          actorId, consultorioId, accion: 'license.issued', recurso: 'license', recursoId: licencia.id, motivo: motivoCortesia,
          detalles: { planId: plan.id, priceId: precio?.id ?? null, startsAt: datos.startsAt.toISOString(), endsAt: datos.endsAt?.toISOString() ?? null },
        },
      });
      return { licencia: presentarLicencia(licencia, ahora), creada: true };
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw conflicto('SALE_ALREADY_LINKED', 'La referencia de venta ya está vinculada a una licencia.');
    }
    throw error;
  }
}

export async function cambiarLicencia(actorId: string, id: string, datos: CambioLicencia, ahora = new Date()) {
  return baseDatos.$transaction(async transaccion => {
    const alcance = await transaccion.licencia.findUnique({ where: { id }, select: { consultorioId: true } });
    if (!alcance) throw recursoNoEncontrado('No se encontró la licencia.');
    await bloquearConsultorio(transaccion, alcance.consultorioId);
    const anterior = await transaccion.licencia.findUniqueOrThrow({ where: { id } });
    if (anterior.version !== datos.version) {
      throw conflicto('LICENSE_WRITE_CONFLICT', 'La licencia cambió desde que la consultaste.');
    }
    if (anterior.revocadaEn) throw conflicto('LICENSE_REVOKED', 'La licencia ya fue revocada.');
    if (datos.action === 'updateValidity') {
      await exigirVigenciaDisponible(transaccion, alcance.consultorioId, datos.startsAt, datos.endsAt, id);
    }
    const licencia = await transaccion.licencia.update({
      where: { id },
      data: {
        version: { increment: 1 },
        ...(datos.action === 'revoke' ? { revocadaEn: ahora } : { inicio: datos.startsAt, fin: datos.endsAt }),
      },
    });
    await transaccion.eventoAuditoria.create({
      data: {
        actorId, consultorioId: alcance.consultorioId,
        accion: datos.action === 'revoke' ? 'license.revoked' : 'license.validity_updated',
        recurso: 'license', recursoId: id, motivo: datos.reason,
        detalles: {
          previousStartsAt: anterior.inicio.toISOString(), previousEndsAt: anterior.fin?.toISOString() ?? null,
          startsAt: licencia.inicio.toISOString(), endsAt: licencia.fin?.toISOString() ?? null,
          revokedAt: licencia.revocadaEn?.toISOString() ?? null, version: licencia.version,
        },
      },
    });
    return presentarLicencia(licencia, ahora);
  });
}
