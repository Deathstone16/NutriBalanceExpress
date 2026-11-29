import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { CONSULTORIO_INICIAL_ID } from '../../src/shared/consultorio.js';

const correo = 'mediciones-integracion@nutri.test';
const clave = 'clave-segura-mediciones-integracion';
const instante = '2025-02-10T09:00:00-03:00';
const otroConsultorio = randomUUID();
const pacientes: string[] = [];
let agente: ReturnType<typeof request.agent>;
let csrfToken: string;

async function crearPaciente(consultorioId = CONSULTORIO_INICIAL_ID) {
  const paciente = await baseDatos.paciente.create({ data: {
    nombre: 'Ana', apellido: 'Mediciones', telefono: '+5493624000000', consultorioId,
  } });
  pacientes.push(paciente.id);
  return paciente.id;
}

function crearConsulta(pacienteId: string, fecha = '2025-02-10', pesoKg: number | null = 70, alturaCm: number | null = 170) {
  return baseDatos.consulta.create({ data: {
    pacienteId, fecha: new Date(fecha), motivo: 'Control', indicaciones: 'Indicaciones', pesoKg, alturaCm,
  } });
}

const ficha = (id: string) => `/api/v1/patients/${id}`;
const controles = (id: string) => `${ficha(id)}/measurements`;
const tendencias = (id: string) => `${ficha(id)}/measurement-trends`;
const registrar = (pacienteId: string, datos: Record<string, unknown>) =>
  agente.post(controles(pacienteId)).set('X-CSRF-Token', csrfToken).send({ recordedAt: instante, ...datos });
const editar = (pacienteId: string, medicionId: string, datos: Record<string, unknown>) =>
  agente.patch(`${controles(pacienteId)}/${medicionId}`).set('X-CSRF-Token', csrfToken).send(datos);

describe('mediciones y evolución', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    const datos = { nombreVisible: 'Profesional Mediciones', claveHash: await argon2.hash(clave), rol: 'professional' };
    await baseDatos.usuario.upsert({ where: { correo }, create: { correo, ...datos }, update: datos });
    await baseDatos.consultorio.create({ data: { id: otroConsultorio, nombre: 'Consultorio externo de prueba' } });
  });

  beforeEach(async () => {
    agente = request.agent(crearAplicacion());
    const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
    const sesion = await agente.post('/api/v1/auth/login')
      .set('X-CSRF-Token', csrf.body.csrfToken).send({ email: correo, password: clave }).expect(200);
    csrfToken = sesion.body.csrfToken;
  });

  afterEach(async () => {
    const pacienteId = { in: pacientes.splice(0) };
    await baseDatos.interpretacionMedicion.deleteMany({ where: { pacienteId } });
    await baseDatos.medicion.deleteMany({ where: { pacienteId } });
    await baseDatos.consulta.deleteMany({ where: { pacienteId } });
    await baseDatos.paciente.deleteMany({ where: { id: pacienteId } });
  });

  afterAll(async () => {
    await baseDatos.usuario.deleteMany({ where: { correo } });
    await baseDatos.consultorio.deleteMany({ where: { id: otroConsultorio } });
    await cerrarConexiones();
  });

  it('registra los valores, pagina en orden estable y conserva campos omitidos al editar', async () => {
    const pacienteId = await crearPaciente();
    const valores = { weightKg: 72, heightCm: 180, waistCm: 74, bodyFatPct: 22.25, muscleMassPct: 33,
      visceralFatLevel: 8, visceralFatScale: 'Escala del equipo' };
    const primero = await registrar(pacienteId, valores).expect(201);
    expect(primero.body).toMatchObject({ ...valores, bmi: 22.22, consultationId: null, recordedAt: '2025-02-10T12:00:00.000Z' });
    const segundo = await registrar(pacienteId, { weightKg: 70, recordedAt: '2025-02-13T12:00:00Z' }).expect(201);
    expect(segundo.body.bmi).toBeNull();

    const lista = await agente.get(controles(pacienteId)).query({ page: 1, pageSize: 1 }).expect(200);
    expect(lista.body).toEqual({ data: [segundo.body], meta: { page: 1, pageSize: 1, total: 2, totalPages: 2 } });
    const editado = await editar(pacienteId, primero.body.id, { weightKg: null, waistCm: 75 }).expect(200);
    expect(editado.body).toMatchObject({ ...valores, bmi: null, weightKg: null, waistCm: 75 });
    await editar(pacienteId, segundo.body.id, { weightKg: null }).expect(400);
    await editar(pacienteId, primero.body.id, { visceralFatLevel: null }).expect(400);
    await editar(pacienteId, primero.body.id, { visceralFatLevel: null, visceralFatScale: null }).expect(200);
  });

  it('valida fecha con zona, límites, precisión y presencia de datos', async () => {
    const pacienteId = await crearPaciente();
    for (const datos of [
      {}, { weightKg: 0 }, { weightKg: 500.01 }, { heightCm: 250.01 }, { waistCm: 300.01 },
      { bodyFatPct: -1 }, { muscleMassPct: 100.01 }, { visceralFatLevel: 10000 },
      { weightKg: 70.001 }, { weightKg: 0.0000000001 }, { recordedAt: '2025-02-10T09:00:00', weightKg: 70 },
      { recordedAt: '2025-02-30T09:00:00Z', weightKg: 70 },
      { weightKg: 70, visceralFatScale: 'Requiere nivel' }, { weightKg: 70, bmi: 23 },
    ]) await registrar(pacienteId, datos).expect(400);
    await registrar(pacienteId, { bodyFatPct: 0, muscleMassPct: 100, visceralFatLevel: 9999.99 }).expect(201);
    const redondeado = await registrar(pacienteId, { weightKg: 64.02, heightCm: 200 }).expect(201);
    expect(redondeado.body.bmi).toBe(16.01);
    await agente.get(controles(pacienteId)).query({ pageSize: 101 }).expect(400);
  });

  it('rechaza consultas ajenas y asociaciones duplicadas y permite desvincular', async () => {
    const pacienteId = await crearPaciente();
    const otroPaciente = await crearPaciente();
    const pacienteExterno = await crearPaciente(otroConsultorio);
    const consulta = await crearConsulta(pacienteId);
    const consultaAjena = await crearConsulta(otroPaciente);
    const consultaExterna = await crearConsulta(pacienteExterno);
    await registrar(pacienteId, { consultationId: consultaAjena.id, weightKg: 70 }).expect(404);
    await registrar(pacienteId, { consultationId: consultaExterna.id, weightKg: 70 }).expect(404);
    const vinculado = await registrar(pacienteId, { consultationId: consulta.id, weightKg: 71 }).expect(201);
    const duplicado = await registrar(pacienteId, { consultationId: consulta.id, weightKg: 72 }).expect(409);
    expect(duplicado.body.error.code).toBe('MEASUREMENT_ALREADY_LINKED');
    await editar(otroPaciente, vinculado.body.id, { weightKg: 72 }).expect(404);
    await editar(pacienteId, vinculado.body.id, { consultationId: consultaAjena.id }).expect(404);
    const desvinculado = await editar(pacienteId, vinculado.body.id, { consultationId: null }).expect(200);
    expect(desvinculado.body.consultationId).toBeNull();
  });

  it('aísla las fichas de otro consultorio y exige sesión y CSRF', async () => {
    const pacienteId = await crearPaciente();
    const pacienteExterno = await crearPaciente(otroConsultorio);
    const externo = await baseDatos.medicion.create({ data: {
      pacienteId: pacienteExterno, registradoEn: new Date(instante), pesoKg: 75,
    } });
    await agente.get(controles(pacienteExterno)).expect(404);
    await registrar(pacienteExterno, { weightKg: 70 }).expect(404);
    await editar(pacienteExterno, externo.id, { weightKg: 72 }).expect(404);
    await agente.get(tendencias(pacienteExterno)).query({ from: '2025-02-01', to: '2025-02-28' }).expect(404);
    await request(crearAplicacion()).get(controles(pacienteId)).expect(401);
    await agente.post(controles(pacienteId)).send({ recordedAt: instante, weightKg: 70 }).expect(403);
  });

  it('protege los valores combinados frente a ediciones parciales simultáneas', async () => {
    const pacienteId = await crearPaciente();
    const control = await registrar(pacienteId, { weightKg: 70, heightCm: 170 }).expect(201);
    const respuestas = await Promise.all([
      editar(pacienteId, control.body.id, { weightKg: null }),
      editar(pacienteId, control.body.id, { heightCm: null }),
    ]);
    expect(respuestas.map(respuesta => respuesta.status).sort()).toEqual([200, 400]);
    const registro = await baseDatos.medicion.findUniqueOrThrow({ where: { id: control.body.id } });
    expect([registro.pesoKg, registro.alturaCm].filter(valor => valor !== null)).toHaveLength(1);
  });

  it('concilia el histórico, aplica días locales inclusivos y calcula diferencias entre pesos válidos', async () => {
    const pacienteId = await crearPaciente();
    const historica = await crearConsulta(pacienteId, '2025-02-10', 70, 170);
    const vinculada = await crearConsulta(pacienteId, '2025-02-11', 99, 170);
    const vinculadaFuera = await crearConsulta(pacienteId, '2025-02-12', 99, 170);
    await crearConsulta(pacienteId, '2025-02-12', null, null);
    const ultimo = await registrar(pacienteId, { weightKg: 65.75, recordedAt: '2025-02-13T02:59:59Z' }).expect(201);
    const parcial = await registrar(pacienteId, { bodyFatPct: 24, recordedAt: '2025-02-11T06:00:00Z' }).expect(201);
    const reemplazo = await registrar(pacienteId, { consultationId: vinculada.id, weightKg: 68.5, recordedAt: '2025-02-11T05:00:00Z' }).expect(201);
    await registrar(pacienteId, { consultationId: vinculadaFuera.id, weightKg: 66, recordedAt: '2025-02-13T03:00:00Z' }).expect(201);
    await registrar(pacienteId, { weightKg: 80, recordedAt: '2025-02-10T02:59:59Z' }).expect(201);
    const serie = await agente.get(tendencias(pacienteId)).query({ from: '2025-02-10', to: '2025-02-12' }).expect(200);
    expect(serie.body).toMatchObject({
      from: '2025-02-10', to: '2025-02-12', timeZone: 'America/Argentina/Buenos_Aires',
      summary: { measurementCount: 4, weightCount: 3, totalWeightChangeKg: -4.25 },
    });
    expect(serie.body.data).toMatchObject([
      { id: historica.id, consultationId: historica.id, source: 'consultation', date: '2025-02-10', weightKg: 70,
        bmi: 24.22, weightChangeFromPreviousKg: null, weightChangeFromFirstKg: null },
      { id: reemplazo.body.id, source: 'measurement', date: '2025-02-11', weightChangeFromPreviousKg: -1.5, weightChangeFromFirstKg: -1.5 },
      { id: parcial.body.id, source: 'measurement', bmi: null, weightChangeFromPreviousKg: null, weightChangeFromFirstKg: null },
      { id: ultimo.body.id, source: 'measurement', date: '2025-02-12', weightChangeFromPreviousKg: -2.75, weightChangeFromFirstKg: -4.25 },
    ]);
    expect((await baseDatos.consulta.findUniqueOrThrow({ where: { id: vinculada.id } })).pesoKg?.toNumber()).toBe(99);
  });

  it('ordena empates por identificador y devuelve nulo con un solo peso válido', async () => {
    const pacienteId = await crearPaciente();
    const primero = await registrar(pacienteId, { weightKg: 70 }).expect(201);
    const segundo = await registrar(pacienteId, { heightCm: 170 }).expect(201);
    const ids = [primero.body.id, segundo.body.id].sort();
    const serie = await agente.get(tendencias(pacienteId)).query({ from: '2025-02-10', to: '2025-02-10' }).expect(200);
    expect(serie.body.data.map((punto: { id: string }) => punto.id)).toEqual(ids);
    expect(serie.body.summary).toEqual({ measurementCount: 2, weightCount: 1, totalWeightChangeKg: null });
    const lista = await agente.get(controles(pacienteId)).expect(200);
    expect(lista.body.data.map((punto: { id: string }) => punto.id)).toEqual([...ids].reverse());
    await agente.get(tendencias(pacienteId)).query({ from: '2025-01-01', to: '2026-01-02' }).expect(400);
    await agente.get(tendencias(pacienteId)).query({ from: '2025-02-11', to: '2025-02-10' }).expect(400);
    await agente.get(tendencias(pacienteId)).query({ from: '2025-02-10' }).expect(400);
  });
  it('guarda interpretación nullable con autor, controla versiones y aísla consultorios', async () => {
    const pacienteId = await crearPaciente();
    const externo = await crearPaciente(otroConsultorio);
    const ruta = `${ficha(pacienteId)}/measurement-interpretation`;
    const guardar = (text: string | null, version: number) => agente.patch(ruta)
      .set('X-CSRF-Token', csrfToken).send({ text, version });
    expect((await agente.get(ruta).expect(200)).body).toEqual({
      patientId: pacienteId, text: null, version: 0, updatedAt: null, authorId: null,
    });
    const resultados = await Promise.all([guardar('Primera lectura', 0), guardar('Otra lectura', 0)]);
    expect(resultados.map(r => r.status).sort()).toEqual([200, 409]);
    expect(resultados.find(r => r.status === 409)!.body.error.code).toBe('MEASUREMENT_INTERPRETATION_CONFLICT');
    const guardada = (await agente.get(ruta).expect(200)).body;
    const autor = await baseDatos.usuario.findUniqueOrThrow({ where: { correo } });
    expect(guardada).toMatchObject({ version: 1, authorId: autor.id });
    expect(Number.isFinite(Date.parse(guardada.updatedAt))).toBe(true);
    const ediciones = await Promise.all([guardar('Seguimiento', 1), guardar(null, 1)]);
    expect(ediciones.map(r => r.status).sort()).toEqual([200, 409]);
    expect((await guardar(null, 2).expect(200)).body).toMatchObject({ text: null, version: 3 });
    await guardar('Obsoleta', 1).expect(409);
    await guardar('Inválida', -1).expect(400);
    await agente.patch(ruta).set('X-CSRF-Token', csrfToken).send({ text: 'Sin versión' }).expect(400);
    await agente.get(`${ficha(externo)}/measurement-interpretation`).expect(404);
    await agente.patch(`${ficha(externo)}/measurement-interpretation`).set('X-CSRF-Token', csrfToken)
      .send({ text: 'Ajena', version: 0 }).expect(404);
    await request(crearAplicacion()).get(ruta).expect(401);
    await agente.patch(ruta).send({ text: null, version: 3 }).expect(403);
  });

  it('agrega pacientes únicos por mes y período, concilia histórico y excluye fechas futuras y consultorios ajenos', async () => {
    const zona = 'America/Argentina/Buenos_Aires';
    const hoy = DateTime.now().setZone(zona);
    const inicio = hoy.startOf('month').minus({ months: 5 });
    const mesDos = inicio.plus({ months: 1 });
    const uno = await crearPaciente();
    const dos = await crearPaciente();
    const externo = await crearPaciente(otroConsultorio);
    const control = (pacienteId: string, fecha: DateTime, consultaId?: string) => baseDatos.medicion.create({
      data: { pacienteId, registradoEn: fecha.toJSDate(), pesoKg: 70, consultaId },
    });
    await control(uno, inicio);
    await control(uno, inicio.plus({ hours: 1 }));
    await control(uno, mesDos);
    await crearConsulta(dos, inicio.toISODate()!);
    await crearConsulta(dos, inicio.toISODate()!, null, null);
    const reemplazada = await crearConsulta(dos, mesDos.toISODate()!);
    await control(dos, hoy.plus({ days: 2 }), reemplazada.id);
    await control(externo, inicio);
    await control(dos, inicio.minus({ milliseconds: 1 }));
    await crearConsulta(dos, hoy.plus({ days: 2 }).toISODate()!);
    const respuesta = await agente.get('/api/v1/clinical-metrics/measurement-activity').query({ months: 6 }).expect(200);
    expect(respuesta.body).toMatchObject({ months: 6, timeZone: zona, from: inicio.toISODate(), to: hoy.toISODate(), totalUniquePatients: 2 });
    expect(respuesta.body.data).toEqual(Array.from({ length: 6 }, (_, i) => ({
      month: inicio.plus({ months: i }).toFormat('yyyy-MM'), patientCount: i === 0 ? 2 : i === 1 ? 1 : 0,
    })));
    expect((await agente.get('/api/v1/clinical-metrics/measurement-activity').query({ months: 12 }).expect(200)).body.data).toHaveLength(12);
    await agente.get('/api/v1/clinical-metrics/measurement-activity').query({ months: 7 }).expect(400);
    await request(crearAplicacion()).get('/api/v1/clinical-metrics/measurement-activity').expect(401);
  });

});
