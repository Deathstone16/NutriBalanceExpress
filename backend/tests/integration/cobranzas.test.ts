import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';

const consultorioId = randomUUID();
const externoId = randomUUID();
const correo = `cobranzas-${randomUUID()}@nutri.test`;
const clave = 'clave-integracion-cobranzas';
const pacientes: string[] = [];
let agente: ReturnType<typeof request.agent>;
let servidor: Server | undefined;
let baseValidada = false;
let csrf: string;
const ruta = (id: string) => `/api/v1/patients/${id}`;
const movimiento = (id: string, type: string, amountMinor: number, extra = {}) => agente.post(`${ruta(id)}/billing/movements`)
  .set('X-CSRF-Token', csrf).send({ operationId: randomUUID(), type, amountMinor, currency: 'ARS', description: 'Consulta', ...extra });
async function paciente(clinica = consultorioId) {
  const item = await baseDatos.paciente.create({ data: { consultorioId: clinica, nombre: 'Ana', apellido: 'Cobranza', telefono: '12345678' } });
  pacientes.push(item.id);
  return item.id;
}
describe('coberturas y cuenta manual del paciente', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    baseValidada = true;
    await baseDatos.consultorio.createMany({ data: [{ id: consultorioId, nombre: 'Cobranza' }, { id: externoId, nombre: 'Externo cobranza' }] });
    await baseDatos.usuario.create({ data: { correo, nombreVisible: 'Cobranza', claveHash: await argon2.hash(clave), rol: 'professional', consultorioId } });
    servidor = crearAplicacion().listen(0, '127.0.0.1');
    await once(servidor, 'listening');
  });
  beforeEach(async () => {
    agente = request.agent(servidor!);
    const token = await agente.get('/api/v1/auth/csrf').expect(200);
    const sesion = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', token.body.csrfToken).send({ email: correo, password: clave }).expect(200);
    csrf = sesion.body.csrfToken;
  });
  afterEach(async () => {
    if (!baseValidada) return;
    const ids = pacientes.splice(0);
    await baseDatos.movimientoCobranza.deleteMany({ where: { pacienteId: { in: ids }, tipo: 'reversal' } });
    await baseDatos.movimientoCobranza.deleteMany({ where: { pacienteId: { in: ids } } });
    await baseDatos.coberturaPaciente.deleteMany({ where: { pacienteId: { in: ids } } });
    await baseDatos.paciente.deleteMany({ where: { id: { in: ids } } });
    await baseDatos.eventoAuditoria.deleteMany({ where: { consultorioId } });
    await baseDatos.preferenciaModulo.deleteMany({ where: { consultorioId } });
  });
  afterAll(async () => {
    try {
      if (servidor?.listening) await new Promise<void>((resolve, reject) => {
        servidor!.close(error => error ? reject(error) : resolve());
      });
      if (baseValidada) {
        await baseDatos.usuario.deleteMany({ where: { correo } });
        await baseDatos.consultorio.deleteMany({ where: { id: { in: [consultorioId, externoId] } } });
      }
    } finally {
      await cerrarConexiones();
    }
  });
  it('concilia pagos parciales, conserva movimientos y revierte exactamente una vez', async () => {
    const id = await paciente();
    await movimiento(id, 'charge', 850000).expect(201);
    const pago = await movimiento(id, 'payment', 300000).expect(201);
    expect((await agente.get(`${ruta(id)}/billing/balance`).expect(200)).body.balanceMinor).toBe(550000);
    await movimiento(id, 'reversal', 300000, { reversesId: pago.body.id }).expect(201);
    await movimiento(id, 'reversal', 300000, { reversesId: pago.body.id }).expect(409);
    expect((await agente.get(`${ruta(id)}/billing/balance`).expect(200)).body.balanceMinor).toBe(850000);
    expect(await baseDatos.eventoAuditoria.count({ where: { consultorioId, accion: 'billing.movement.created' } })).toBe(3);
  });
  it('hace idempotentes reintentos concurrentes y protege saldo ante pagos concurrentes', async () => {
    const id = await paciente();
    const operationId = randomUUID();
    const resultados = await Promise.all([movimiento(id, 'charge', 10000, { operationId }), movimiento(id, 'charge', 10000, { operationId })]);
    expect(resultados.map(r => r.status)).toEqual([201, 201]);
    expect(resultados[0]!.body.id).toBe(resultados[1]!.body.id);
    await movimiento(id, 'charge', 9999, { operationId }).expect(409);
    const pagos = await Promise.all([movimiento(id, 'payment', 8000), movimiento(id, 'payment', 8000)]);
    expect(pagos.map(r => r.status).sort()).toEqual([201, 409]);
    expect((await agente.get(`${ruta(id)}/billing/balance`).expect(200)).body.balanceMinor).toBe(2000);
    expect((await agente.get(`${ruta(id)}/billing/movements`).expect(200)).body.data).toHaveLength(2);
  });
  it('conserva historia de cobertura y valida moneda, centavos y referencias', async () => {
    const id = await paciente();
    await agente.post(`${ruta(id)}/coverages`).set('X-CSRF-Token', csrf).send({ type: 'insurance', provider: 'Obra', plan: 'A', memberNumber: '123' }).expect(201);
    await agente.post(`${ruta(id)}/coverages`).set('X-CSRF-Token', csrf).send({ type: 'private' }).expect(201);
    const coberturas = await agente.get(`${ruta(id)}/coverages`).expect(200);
    expect(coberturas.body.data).toHaveLength(2);
    expect(coberturas.body.data.some((c: { provider: string }) => c.provider === 'Obra')).toBe(true);
    await movimiento(id, 'charge', 1.5).expect(400);
    await movimiento(id, 'charge', 10, { currency: 'USD' }).expect(400);
    await movimiento(id, 'reversal', 10, { reversesId: randomUUID() }).expect(404);
  });
  it('aísla consultorios y movimientos y exige sesión, CSRF y módulo efectivo', async () => {
    const id = await paciente();
    const otro = await paciente();
    const externo = await paciente(externoId);
    const cargo = await movimiento(id, 'charge', 100).expect(201);
    await movimiento(otro, 'reversal', 100, { reversesId: cargo.body.id }).expect(404);
    await agente.get(`${ruta(externo)}/coverages`).expect(404);
    await agente.get(`${ruta(externo)}/billing/balance`).expect(404);
    await movimiento(externo, 'charge', 100).expect(404);
    await request(crearAplicacion()).get(`${ruta(id)}/billing/balance`).expect(401);
    await agente.post(`${ruta(id)}/billing/movements`).send({}).expect(403);
    await baseDatos.preferenciaModulo.create({ data: { consultorioId, modulo: 'billing', habilitado: false } });
    await agente.get(`${ruta(id)}/billing/balance`).expect(403);
    await movimiento(id, 'payment', 10).expect(403);
  });
});
