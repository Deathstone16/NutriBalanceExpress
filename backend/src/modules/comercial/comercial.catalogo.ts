import { baseDatos } from '../../database/cliente.js';
import { Prisma } from '../../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearMetadatos } from '../../shared/validacion.js';
import type { DatosPrecio } from './comercial.esquemas.js';
import { presentarPlan, presentarPrecio } from './comercial.presentador.js';

export async function exigirPlan(base: Prisma.TransactionClient, planId: string) {
  const plan = await base.planComercial.findUnique({ where: { id: planId } });
  if (!plan) throw recursoNoEncontrado('No se encontró el plan.');
  return plan;
}

export function claveOfertaLicencia(plazo: number | null) {
  return plazo === null ? 'license:permanent' : `license:${plazo}`;
}

export async function listarPlanes(ahora = new Date()) {
  const planes = await baseDatos.planComercial.findMany({
    include: {
      precios: {
        where: { publicadoEn: { lte: ahora }, vigenteDesde: { lte: ahora } },
        orderBy: [{ vigenteDesde: 'desc' }, { id: 'asc' }],
        distinct: ['modalidad', 'moneda', 'claveOferta'],
      },
    },
    orderBy: [{ cupoPacientes: 'asc' }, { codigo: 'asc' }],
  });
  return { data: planes.map(plan => ({ ...presentarPlan(plan), prices: plan.precios.map(presentarPrecio) })) };
}

export async function listarPrecios(planId: string, pagina: number, tamanio: number) {
  return baseDatos.$transaction(async transaccion => {
    await exigirPlan(transaccion, planId);
    const where = { planId };
    const precios = await transaccion.precioComercial.findMany({
      where, skip: (pagina - 1) * tamanio, take: tamanio,
      orderBy: [{ vigenteDesde: 'desc' }, { id: 'desc' }],
    });
    const total = await transaccion.precioComercial.count({ where });
    return { data: precios.map(presentarPrecio), meta: crearMetadatos(pagina, tamanio, total) };
  }, { isolationLevel: 'RepeatableRead' });
}

export async function crearPrecio(actorId: string, planId: string, datos: DatosPrecio) {
  return baseDatos.$transaction(async transaccion => {
    await exigirPlan(transaccion, planId);
    const precio = await transaccion.precioComercial.create({
      data: {
        planId, modalidad: datos.mode, moneda: datos.currency, importeMinor: datos.amountMinor,
        vigenteDesde: datos.effectiveAt,
        ...(datos.mode === 'subscription'
          ? { intervaloMeses: datos.intervalMonths, claveOferta: 'subscription:1' }
          : { plazoDias: datos.termDays, claveOferta: claveOfertaLicencia(datos.termDays) }),
      },
    });
    await transaccion.eventoAuditoria.create({
      data: { actorId, accion: 'price.created', recurso: 'price', recursoId: precio.id, detalles: { planId } },
    });
    return presentarPrecio(precio);
  });
}

export async function publicarPrecio(actorId: string, id: string, ahora = new Date()) {
  try {
    return await baseDatos.$transaction(async transaccion => {
      const cambio = await transaccion.precioComercial.updateMany({
        where: { id, publicadoEn: null }, data: { publicadoEn: ahora },
      });
      const precio = await transaccion.precioComercial.findUnique({ where: { id } });
      if (!precio) throw recursoNoEncontrado('No se encontró el precio.');
      if (cambio.count > 0) {
        await transaccion.eventoAuditoria.create({
          data: {
            actorId, accion: 'price.published', recurso: 'price', recursoId: id,
            detalles: { planId: precio.planId, effectiveAt: precio.vigenteDesde.toISOString() },
          },
        });
      }
      return presentarPrecio(precio);
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ErrorAplicacion(409, 'PRICE_EFFECTIVE_DATE_CONFLICT', 'Ya existe un precio publicado para esa oferta y fecha.');
    }
    throw error;
  }
}
