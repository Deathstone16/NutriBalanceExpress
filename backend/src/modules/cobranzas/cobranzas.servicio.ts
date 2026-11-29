import { createHash } from 'node:crypto';
import { baseDatos } from '../../database/cliente.js';
import { Prisma, type CoberturaPaciente, type MovimientoCobranza } from '../../generated/prisma/client.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearMetadatos } from '../../shared/validacion.js';
import { exigirModuloHabilitado } from '../preferencias-consultorio/preferencias.servicio.js';
import type { DatosCobertura, DatosMovimiento } from './cobranzas.esquemas.js';

type Alcance = { pacienteId: string; consultorioId: string };
async function exigirAlcance(tx: Prisma.TransactionClient, alcance: Alcance) {
  if (!await tx.paciente.findFirst({ where: { id: alcance.pacienteId, consultorioId: alcance.consultorioId }, select: { id: true } })) {
    throw recursoNoEncontrado('No se encontró el paciente.');
  }
  await exigirModuloHabilitado(alcance.consultorioId, 'billing', tx);
}
function presentarCobertura(item: CoberturaPaciente) {
  return { id: item.id, patientId: item.pacienteId, type: item.tipo, provider: item.obraSocial,
    plan: item.plan, memberNumber: item.afiliado, createdAt: item.creadoEn.toISOString() };
}
function presentarMovimiento(item: MovimientoCobranza) {
  return { id: item.id, patientId: item.pacienteId, operationId: item.operacionId, type: item.tipo,
    amountMinor: item.importeMinor, currency: item.moneda, description: item.concepto,
    reversesId: item.revierteId, createdAt: item.creadoEn.toISOString() };
}
async function saldo(tx: Prisma.TransactionClient, pacienteId: string) {
  return (await tx.movimientoCobranza.aggregate({ where: { pacienteId }, _sum: { importeMinor: true } }))._sum.importeMinor ?? 0;
}
async function escribir<T>(operacion: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T> {
  for (let intento = 0; ; intento++) {
    try { return await baseDatos.$transaction(operacion, { isolationLevel: 'Serializable' }); }
    catch (error) {
      // A unique-operation race is retried so the winning persisted fingerprint can be compared.
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || !['P2034', 'P2002'].includes(error.code)) throw error;
      if (intento >= 3) throw new ErrorAplicacion(409, 'BILLING_CONFLICT', 'La cuenta cambió. Reintentá la operación con la misma identidad.');
    }
  }
}
export function listarCoberturas(alcance: Alcance, pagina: number, tamanio: number) {
  return baseDatos.$transaction(async tx => {
    await exigirAlcance(tx, alcance);
    const where = { pacienteId: alcance.pacienteId };
    const items = await tx.coberturaPaciente.findMany({ where, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * tamanio, take: tamanio });
    return { data: items.map(presentarCobertura), meta: crearMetadatos(pagina, tamanio, await tx.coberturaPaciente.count({ where })) };
  }, { isolationLevel: 'RepeatableRead' });
}
export function registrarCobertura(alcance: Alcance, datos: DatosCobertura) {
  return escribir(async tx => {
    await exigirAlcance(tx, alcance);
    return presentarCobertura(await tx.coberturaPaciente.create({ data: { pacienteId: alcance.pacienteId,
      tipo: datos.type, obraSocial: datos.type === 'insurance' ? datos.provider : null,
      plan: datos.type === 'insurance' ? datos.plan : null, afiliado: datos.type === 'insurance' ? datos.memberNumber : null } }));
  });
}
export function consultarSaldo(alcance: Alcance) {
  return baseDatos.$transaction(async tx => {
    await exigirAlcance(tx, alcance);
    return { patientId: alcance.pacienteId, currency: 'ARS', balanceMinor: await saldo(tx, alcance.pacienteId) };
  }, { isolationLevel: 'RepeatableRead' });
}
export function listarMovimientos(alcance: Alcance, pagina: number, tamanio: number) {
  return baseDatos.$transaction(async tx => {
    await exigirAlcance(tx, alcance);
    const where = { pacienteId: alcance.pacienteId };
    const items = await tx.movimientoCobranza.findMany({ where, orderBy: [{ creadoEn: 'desc' }, { id: 'desc' }], skip: (pagina - 1) * tamanio, take: tamanio });
    return { data: items.map(presentarMovimiento), meta: crearMetadatos(pagina, tamanio, await tx.movimientoCobranza.count({ where })) };
  }, { isolationLevel: 'RepeatableRead' });
}
export function registrarMovimiento(alcance: Alcance, actorId: string, datos: DatosMovimiento) {
  const huella = createHash('sha256').update(JSON.stringify([datos.type, datos.amountMinor, datos.currency, datos.description,
    datos.type === 'reversal' ? datos.reversesId : null])).digest('hex');
  return escribir(async tx => {
    await exigirAlcance(tx, alcance);
    const existente = await tx.movimientoCobranza.findUnique({ where: { pacienteId_operacionId: { pacienteId: alcance.pacienteId, operacionId: datos.operationId } } });
    if (existente) {
      if (existente.huella !== huella) throw new ErrorAplicacion(409, 'IDEMPOTENCY_CONFLICT', 'La identidad de operación ya se utilizó con otros datos.');
      return presentarMovimiento(existente);
    }
    let importeMinor = datos.type === 'payment' ? -datos.amountMinor : datos.amountMinor;
    if (datos.type === 'reversal') {
      const original = await tx.movimientoCobranza.findFirst({ where: { id: datos.reversesId, pacienteId: alcance.pacienteId }, include: { reversion: true } });
      if (!original) throw recursoNoEncontrado('No se encontró el movimiento original.');
      if (original.tipo === 'reversal' || original.reversion || Math.abs(original.importeMinor) !== datos.amountMinor) {
        throw new ErrorAplicacion(409, 'INVALID_REVERSAL', 'La reversión debe cancelar exactamente un movimiento sin reversión previa.');
      }
      importeMinor = -original.importeMinor;
    }
    const nuevoSaldo = await saldo(tx, alcance.pacienteId) + importeMinor;
    if (nuevoSaldo < 0) throw new ErrorAplicacion(409, 'INSUFFICIENT_BALANCE', 'El movimiento dejaría un saldo negativo.');
    if (nuevoSaldo > 2_000_000_000) throw new ErrorAplicacion(409, 'BALANCE_LIMIT_EXCEEDED', 'El saldo excede el límite admitido.');
    const item = await tx.movimientoCobranza.create({ data: { pacienteId: alcance.pacienteId, tipo: datos.type,
      importeMinor, moneda: 'ARS', concepto: datos.description, operacionId: datos.operationId, huella,
      revierteId: datos.type === 'reversal' ? datos.reversesId : null } });
    await tx.eventoAuditoria.create({ data: { actorId, consultorioId: alcance.consultorioId,
      accion: 'billing.movement.created', recurso: 'billing_movement', recursoId: item.id,
      detalles: { type: datos.type, amountMinor: importeMinor, currency: 'ARS' } } });
    return presentarMovimiento(item);
  });
}
