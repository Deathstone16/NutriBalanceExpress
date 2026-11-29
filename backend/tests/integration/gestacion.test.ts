import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';

const consultorioId = randomUUID();
const externoId = randomUUID();
const correo = `gestacion-${randomUUID()}@nutri.test`;
const clave = 'clave-integracion-gestacion';
const pacientes: string[] = [];
let agente: ReturnType<typeof request.agent>;
let csrf: string;
const ruta = (pacienteId: string) => `/api/v1/patients/${pacienteId}/gestations`;
const crear = (pacienteId: string, datos: Record<string, unknown> = {}) => agente.post(ruta(pacienteId)).set('X-CSRF-Token', csrf).send(datos);
const editar = (pacienteId: string, id: string, datos: Record<string, unknown>) => agente.patch(`${ruta(pacienteId)}/${id}`).set('X-CSRF-Token', csrf).send(datos);
const vincular = (pacienteId: string, id: string, measurementId: string) => agente.post(`${ruta(pacienteId)}/${id}/measurements`).set('X-CSRF-Token', csrf).send({ measurementId });

async function paciente(clinica = consultorioId) {
  const registro = await baseDatos.paciente.create({ data: { consultorioId: clinica, nombre: 'Ana', apellido: 'Gestación', telefono: '12345678' } });
  pacientes.push(registro.id);
  return registro.id;
}
async function medicion(pacienteId: string, registradoEn = '2026-02-11T12:00:00Z') {
  return baseDatos.medicion.create({ data: { pacienteId, registradoEn: new Date(registradoEn), pesoKg: 70, alturaCm: 170 } });
}

describe('episodios y controles gestacionales', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    await baseDatos.consultorio.createMany({ data: [{ id: consultorioId, nombre: 'Gestación' }, { id: externoId, nombre: 'Externo gestación' }] });
    await baseDatos.usuario.create({ data: { correo, nombreVisible: 'Gestación', claveHash: await argon2.hash(clave), rol: 'professional', consultorioId } });
  });
  beforeEach(async () => {
    agente = request.agent(crearAplicacion());
    const token = await agente.get('/api/v1/auth/csrf').expect(200);
    const sesion = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', token.body.csrfToken).send({ email: correo, password: clave }).expect(200);
    csrf = sesion.body.csrfToken;
  });
  afterEach(async () => {
    const ids = pacientes.splice(0);
    await baseDatos.controlGestacional.deleteMany({ where: { episodio: { pacienteId: { in: ids } } } });
    await baseDatos.episodioGestacional.deleteMany({ where: { pacienteId: { in: ids } } });
    await baseDatos.medicion.deleteMany({ where: { pacienteId: { in: ids } } });
    await baseDatos.paciente.deleteMany({ where: { id: { in: ids } } });
    await baseDatos.preferenciaModulo.deleteMany({ where: { consultorioId } });
  });
  afterAll(async () => {
    await baseDatos.usuario.deleteMany({ where: { correo } });
    await baseDatos.consultorio.deleteMany({ where: { id: { in: [consultorioId, externoId] } } });
    await cerrarConexiones();
  });

  it('conserva puntos originales y revisiones al corregir referencia sin emitir clasificación', async () => {
    const id = await paciente();
    const control = await medicion(id);
    const episodio = await crear(id, { referenceDate: '2026-01-01' }).expect(201);
    const ligado = await vincular(id, episodio.body.id, control.id).expect(201);
    expect(ligado.body).toMatchObject({ weightKg: 70, heightCm: 170, bmi: 24.22,
      result: { weeks: 5, days: 6, classification: null, clinicalReference: null, classificationStatus: 'reference_not_validated' } });
    await baseDatos.medicion.update({ where: { id: control.id }, data: { pesoKg: 75 } });
    await editar(id, episodio.body.id, { version: 1, referenceDate: '2026-01-02' }).expect(200);
    const curva = await agente.get(`${ruta(id)}/${episodio.body.id}/curve`).expect(200);
    expect(curva.body).toMatchObject({ classificationEnabled: false, units: { weight: 'kg', bmi: 'kg/m2' } });
    expect(curva.body.data[0]).toMatchObject({ weightKg: 70, result: { episodeVersion: 2, weeks: 5, days: 5 } });
    expect(curva.body.data[0].results).toHaveLength(2);
    expect(curva.body.data[0].results[0]).toMatchObject({ episodeVersion: 1, weeks: 5, days: 6 });
    expect(curva.body.episode.history).toHaveLength(2);
    await editar(id, episodio.body.id, { version: 1, referenceDate: null }).expect(409);
  });

  it('mantiene episodios separados, admite referencia ausente y evita asociaciones duplicadas', async () => {
    const id = await paciente();
    const control = await medicion(id);
    const primero = await crear(id).expect(201);
    await crear(id).expect(409);
    const ligado = await vincular(id, primero.body.id, control.id).expect(201);
    expect(ligado.body.result).toMatchObject({ weeks: null, days: null, classificationStatus: 'missing_reference_date' });
    await editar(id, primero.body.id, { version: 1, closedAt: '2026-02-12' }).expect(200);
    const segundo = await crear(id, { referenceDate: '2026-03-01' }).expect(201);
    await vincular(id, segundo.body.id, control.id).expect(409);
    const otroControl = await medicion(id, '2026-03-02T12:00:00Z');
    await vincular(id, segundo.body.id, otroControl.id).expect(201);
    const curva = await agente.get(`${ruta(id)}/${segundo.body.id}/curve`).expect(200);
    expect(curva.body.data.map((punto: { measurementId: string }) => punto.measurementId)).toEqual([otroControl.id]);
    await editar(id, primero.body.id, { version: 2, closedAt: null }).expect(409);
  });

  it('aísla consultorio, paciente, episodio y medición y exige sesión, CSRF y módulo', async () => {
    const id = await paciente();
    const otro = await paciente();
    const externo = await paciente(externoId);
    const episodio = await crear(id).expect(201);
    const controlAjeno = await medicion(otro);
    await agente.get(ruta(externo)).expect(404);
    await crear(externo).expect(404);
    await agente.get(`${ruta(otro)}/${episodio.body.id}`).expect(404);
    await vincular(id, episodio.body.id, controlAjeno.id).expect(404);
    await request(crearAplicacion()).get(ruta(id)).expect(401);
    await agente.post(ruta(otro)).send({}).expect(403);
    await baseDatos.preferenciaModulo.create({ data: { consultorioId, modulo: 'gestation', habilitado: false } });
    await agente.get(ruta(id)).expect(403);
    await crear(otro).expect(403);
    await baseDatos.preferenciaModulo.deleteMany({ where: { consultorioId, modulo: 'gestation' } });
    const recuperado = await agente.get(`${ruta(id)}/${episodio.body.id}`).expect(200);
    expect(recuperado.body.id).toBe(episodio.body.id);
  });

  it('valida fechas reales y conserva controles anteriores a la referencia sin extrapolar', async () => {
    const id = await paciente();
    await crear(id, { referenceDate: '2026-02-30' }).expect(400);
    await crear(id, { classification: 'normal' }).expect(400);
    const episodio = await crear(id, { referenceDate: '2026-03-01' }).expect(201);
    const control = await medicion(id);
    const ligado = await vincular(id, episodio.body.id, control.id).expect(201);
    expect(ligado.body.result).toMatchObject({ weeks: null, days: null, classification: null, classificationStatus: 'before_reference_date' });
    await editar(id, episodio.body.id, { version: 1, closedAt: '2026-02-01' }).expect(400);
  });
});
