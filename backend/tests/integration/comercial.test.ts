import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { obtenerAccesoComercial } from '../../src/modules/comercial/comercial.acceso.js';
import { crearPrecio, listarPlanes, publicarPrecio } from '../../src/modules/comercial/comercial.catalogo.js';
import { cambiarLicencia, emitirLicencia } from '../../src/modules/comercial/comercial.licencias.js';

const actorId = randomUUID();
const idsConsultorios = [randomUUID(), randomUUID(), randomUUID()] as const;
const [consultorioId, otroConsultorioId, tercerConsultorioId] = idsConsultorios;
const planId = randomUUID();
const fecha = (dia: number) => new Date(Date.UTC(2030, 0, dia));
const oferta = { mode: 'license', currency: 'ARS', termDays: 3 } as const;
let baseValidada = false;

describe('catálogo comercial y licencias', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    baseValidada = true;
    await baseDatos.$transaction([
      baseDatos.planComercial.create({ data: { id: planId, codigo: planId, nombre: 'Plan de prueba', cupoPacientes: 5, modulos: ['portal'] } }),
      baseDatos.consultorio.createMany({ data: idsConsultorios.map(id => ({ id, nombre: 'Consultorio de prueba', accesoHeredado: false })) }),
    ]);
  });

  afterAll(async () => {
    try {
      if (baseValidada) await baseDatos.$transaction([
        baseDatos.eventoAuditoria.deleteMany({ where: { actorId } }),
        baseDatos.licencia.deleteMany({ where: { planId } }),
        baseDatos.precioComercial.deleteMany({ where: { planId } }),
        baseDatos.planComercial.deleteMany({ where: { id: planId } }),
        baseDatos.consultorio.deleteMany({ where: { id: { in: [...idsConsultorios] } } }),
      ]);
    } finally {
      await cerrarConexiones();
    }
  });

  it('publica revisiones por oferta y conserva los acuerdos previos', async () => {
    const anterior = await crearPrecio(actorId, planId, { ...oferta, amountMinor: 100, effectiveAt: fecha(1) });
    const nuevo = await crearPrecio(actorId, planId, { ...oferta, amountMinor: 200, effectiveAt: fecha(4) });
    const duplicado = await crearPrecio(actorId, planId, { ...oferta, amountMinor: 300, effectiveAt: fecha(4) });
    const mensual = await crearPrecio(actorId, planId, {
      mode: 'subscription', currency: 'ARS', intervalMonths: 1, amountMinor: 400, effectiveAt: fecha(4),
    });
    const catalogo = async (ahora: Date) => (await listarPlanes(ahora)).data.find(plan => plan.id === planId)?.prices;
    expect(await catalogo(fecha(1))).toEqual([]);
    await publicarPrecio(actorId, anterior.id, fecha(1));
    await publicarPrecio(actorId, nuevo.id, fecha(2));
    await publicarPrecio(actorId, mensual.id, fecha(2));
    await expect(publicarPrecio(actorId, duplicado.id, fecha(2))).rejects.toMatchObject({ codigo: 'PRICE_EFFECTIVE_DATE_CONFLICT' });
    expect(await catalogo(fecha(3))).toMatchObject([{ id: anterior.id }]);
    expect(await catalogo(fecha(4))).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: nuevo.id }), expect.objectContaining({ id: mensual.id }),
    ]));
    expect(await catalogo(fecha(4))).toHaveLength(2);

    const datos = {
      planId, saleReference: randomUUID(), idempotencyKey: randomUUID(), currency: 'ARS', startsAt: fecha(3), endsAt: fecha(6),
    };
    const resultado = await emitirLicencia(actorId, consultorioId, datos, fecha(3));
    expect(resultado.licencia).toMatchObject({ amountMinor: 100, priceId: anterior.id });
    expect(await emitirLicencia(actorId, consultorioId, datos, fecha(5))).toEqual({ ...resultado, creada: false });
    await expect(emitirLicencia(actorId, consultorioId, { ...datos, startsAt: fecha(4) }, fecha(4)))
      .rejects.toMatchObject({ codigo: 'IDEMPOTENCY_CONFLICT' });
    await expect(emitirLicencia(actorId, otroConsultorioId, datos, fecha(4)))
      .rejects.toMatchObject({ codigo: 'SALE_ALREADY_LINKED' });
    expect((await emitirLicencia(actorId, otroConsultorioId, { ...datos, saleReference: randomUUID() }, fecha(4))).licencia)
      .toMatchObject({ amountMinor: 200, priceId: nuevo.id });
  });

  it('resuelve vigencia, prórroga, revocación y suspensión con límites exactos', async () => {
    const inicio = fecha(3);
    const fin = fecha(6);
    const datos = { planId, idempotencyKey: randomUUID(), courtesyReason: 'Convenio', startsAt: inicio, endsAt: fin };
    const resultado = await emitirLicencia(actorId, tercerConsultorioId, datos, fecha(1));
    const id = resultado.licencia.id;

    expect(await obtenerAccesoComercial(tercerConsultorioId, fecha(2))).toMatchObject({ status: 'pending', reason: 'scheduled' });
    expect(await obtenerAccesoComercial(tercerConsultorioId, inicio)).toMatchObject({ status: 'active', plan: { patientLimit: 5 } });
    expect(await obtenerAccesoComercial(tercerConsultorioId, fin)).toMatchObject({ status: 'read_only', reason: 'expired' });

    await cambiarLicencia(actorId, id, { version: 1, action: 'updateValidity', reason: 'Prórroga', startsAt: inicio, endsAt: null }, fecha(5));
    expect(await obtenerAccesoComercial(tercerConsultorioId, fin)).toMatchObject({ status: 'active' });
    await expect(cambiarLicencia(actorId, id, { version: 1, action: 'revoke', reason: 'Devolución' }, fecha(8)))
      .rejects.toMatchObject({ codigo: 'LICENSE_WRITE_CONFLICT' });
    await cambiarLicencia(actorId, id, { version: 2, action: 'revoke', reason: 'Devolución' }, fecha(8));
    expect(await obtenerAccesoComercial(tercerConsultorioId, fecha(7))).toMatchObject({ status: 'active' });
    expect(await obtenerAccesoComercial(tercerConsultorioId, fecha(8))).toMatchObject({ status: 'read_only', reason: 'revoked' });

    await baseDatos.consultorio.update({ where: { id: tercerConsultorioId }, data: { suspendidoEn: fecha(9) } });
    expect(await obtenerAccesoComercial(tercerConsultorioId, fecha(10))).toMatchObject({ status: 'suspended' });
    const eventos = await baseDatos.eventoAuditoria.findMany({ where: { actorId, recursoId: id } });
    expect(eventos.map(evento => evento.accion)).toEqual(expect.arrayContaining(['license.issued', 'license.validity_updated', 'license.revoked']));
  });

  it('serializa licencias superpuestas del mismo consultorio', async () => {
    const base = { planId, courtesyReason: 'Convenio', startsAt: fecha(10), endsAt: fecha(13) };
    const resultados = await Promise.allSettled([
      emitirLicencia(actorId, consultorioId, { ...base, idempotencyKey: randomUUID() }, fecha(9)),
      emitirLicencia(actorId, consultorioId, { ...base, idempotencyKey: randomUUID() }, fecha(9)),
    ]);
    expect(resultados).toEqual(expect.arrayContaining([
      expect.objectContaining({ status: 'fulfilled' }),
      expect.objectContaining({ status: 'rejected', reason: expect.objectContaining({ codigo: 'LICENSE_OVERLAP' }) }),
    ]));
  });
});
