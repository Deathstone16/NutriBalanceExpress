import { createHash, randomBytes, randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { DateTime } from 'luxon';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { CONSULTORIO_INICIAL_ID } from '../../src/shared/consultorio.js';

const otroConsultorio = randomUUID();
const clave = 'clave-segura-consultorios';
const correoInicial = `alcance-inicial-${otroConsultorio}@nutri.test`;
const correoAlternativo = `alcance-alternativo-${otroConsultorio}@nutri.test`;
const correoPaciente = `alcance-paciente-${otroConsultorio}@nutri.test`;
let baseValidada = false;

describe('aislamiento HTTP entre consultorios', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    baseValidada = true;
    await baseDatos.consultorio.create({ data: { id: otroConsultorio, nombre: 'Consultorio de integración' } });
    const claveHash = await argon2.hash(clave);
    await baseDatos.usuario.createMany({ data: [
      { correo: correoInicial, nombreVisible: 'Profesional inicial', claveHash, consultorioId: CONSULTORIO_INICIAL_ID },
      { correo: correoAlternativo, nombreVisible: 'Profesional alternativo', claveHash, consultorioId: otroConsultorio },
    ] });
  });

  afterAll(async () => {
    try {
      if (baseValidada) {
        const paciente = { correo: correoPaciente, consultorioId: { in: [CONSULTORIO_INICIAL_ID, otroConsultorio] } };
        await baseDatos.$transaction([
          baseDatos.consulta.deleteMany({ where: { paciente } }),
          baseDatos.turno.deleteMany({ where: { paciente } }),
          baseDatos.paciente.deleteMany({ where: paciente }),
          baseDatos.usuario.deleteMany({ where: { correo: { in: [correoInicial, correoAlternativo] } } }),
          baseDatos.consultorio.deleteMany({ where: { id: otroConsultorio } }),
        ]);
      }
    } finally {
      await cerrarConexiones();
    }
  });

  it('aísla lecturas, cambios, identificadores vinculados y la agenda pública heredada', async () => {
    const app = crearAplicacion();
    async function iniciarSesion(correo: string) {
      const agente = request.agent(app);
      const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
      const login = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
        .send({ email: correo, password: clave }).expect(200);
      return { agente, csrf: login.body.csrfToken as string };
    }
    const inicial = await iniciarSesion(correoInicial);
    const alternativo = await iniciarSesion(correoAlternativo);
    const datosPaciente = {
      firstName: 'Alicia', lastName: 'Aislamiento', phone: '+5493624012300',
      documentNumber: '54876210', email: correoPaciente,
    };
    const pacienteInicial = (await inicial.agente.post('/api/v1/patients').set('X-CSRF-Token', inicial.csrf)
      .send(datosPaciente).expect(201)).body.id as string;
    const pacienteAlternativo = (await alternativo.agente.post('/api/v1/patients').set('X-CSRF-Token', alternativo.csrf)
      .send(datosPaciente).expect(201)).body.id as string;
    const listado = await inicial.agente.get('/api/v1/patients').query({ q: datosPaciente.documentNumber }).expect(200);
    expect(listado.body.data.map((fila: { id: string }) => fila.id)).toEqual([pacienteInicial]);
    expect(listado.body.meta.total).toBe(1);
    const pacienteAjeno = `/api/v1/patients/${pacienteAlternativo}`;
    await inicial.agente.get(pacienteAjeno).expect(404);
    await inicial.agente.patch(pacienteAjeno).set('X-CSRF-Token', inicial.csrf).send({ background: 'Cambio ajeno' }).expect(404);
    await inicial.agente.get(`${pacienteAjeno}/consultations`).expect(404);
    const leerVersionAlternativa = async () => (await baseDatos.paciente.findUniqueOrThrow({
      where: { id: pacienteAlternativo }, select: { versionClinica: true },
    })).versionClinica;
    expect(await leerVersionAlternativa()).toBe(1);
    await alternativo.agente.patch(pacienteAjeno).set('X-CSRF-Token', alternativo.csrf).send({ firstName: 'Alicia María' }).expect(200);
    expect(await leerVersionAlternativa()).toBe(1);
    await alternativo.agente.patch(pacienteAjeno).set('X-CSRF-Token', alternativo.csrf)
      .send({ background: 'Antecedente', allergies: null }).expect(200);
    expect(await leerVersionAlternativa()).toBe(2);

    const fecha = DateTime.now().setZone('America/Argentina/Buenos_Aires');
    const consulta = { date: fecha.toISODate(), reason: 'Control', instructions: 'Seguimiento' };
    await inicial.agente.post(`${pacienteAjeno}/consultations`).set('X-CSRF-Token', inicial.csrf).send(consulta).expect(404);
    await alternativo.agente.post(`${pacienteAjeno}/consultations`).set('X-CSRF-Token', alternativo.csrf).send(consulta).expect(201);

    let dia = fecha.startOf('day').plus({ days: 1 });
    while (dia.weekday > 5) dia = dia.plus({ days: 1 });
    const fechaAgenda = dia.toISODate()!;
    const publico = request.agent(app);
    const consultaDisponibilidad = () => publico.get('/api/v1/availability').query({ date: fechaAgenda }).expect(200);
    const horarios = (await consultaDisponibilidad()).body.slots;
    const startsAt = horarios[0].startsAt as string;
    await inicial.agente.post('/api/v1/appointments').set('X-CSRF-Token', inicial.csrf)
      .send({ patientId: pacienteAlternativo, startsAt }).expect(404);
    const turnoAlternativo = (await alternativo.agente.post('/api/v1/appointments').set('X-CSRF-Token', alternativo.csrf)
      .send({ patientId: pacienteAlternativo, startsAt }).expect(201)).body.id as string;
    expect((await consultaDisponibilidad()).body.slots[0].startsAt).toBe(startsAt);
    const turnoInicial = (await inicial.agente.post('/api/v1/appointments').set('X-CSRF-Token', inicial.csrf)
      .send({ patientId: pacienteInicial, startsAt }).expect(201)).body.id as string;
    const agenda = await inicial.agente.get('/api/v1/appointments').query({ from: fechaAgenda, to: fechaAgenda }).expect(200);
    expect(agenda.body.data.map((fila: { id: string }) => fila.id)).toEqual([turnoInicial]);
    expect(agenda.body.meta.total).toBe(1);
    const turnoAjeno = `/api/v1/appointments/${turnoAlternativo}`;
    await inicial.agente.get(turnoAjeno).expect(404);
    await inicial.agente.patch(turnoAjeno).set('X-CSRF-Token', inicial.csrf).send({ status: 'cancelled' }).expect(404);
    await inicial.agente.post(`/api/v1/patients/${pacienteInicial}/consultations`).set('X-CSRF-Token', inicial.csrf)
      .send({ ...consulta, appointmentId: turnoAlternativo }).expect(404);
    expect((await alternativo.agente.get(turnoAjeno).expect(200)).body.status).toBe('confirmed');

    const csrfPublico = (await publico.get('/api/v1/auth/csrf').expect(200)).body.csrfToken;
    await publico.post('/api/v1/appointment-requests/resend-confirmation').set('X-CSRF-Token', csrfPublico)
      .send({ id: turnoAlternativo }).expect(404);
    const token = randomBytes(32).toString('base64url');
    await baseDatos.turno.update({ where: { id: turnoAlternativo }, data: {
      tokenConfirmacionHash: createHash('sha256').update(token).digest('hex'),
    } });
    await publico.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrfPublico)
      .send({ token }).expect(404);

    const solicitudPublica = await publico.post('/api/v1/appointment-requests').set('X-CSRF-Token', csrfPublico).send({
      contactName: 'Alicia Aislamiento', contactPhone: datosPaciente.phone, contactEmail: datosPaciente.email,
      contactDocumentNumber: datosPaciente.documentNumber, startsAt: horarios[1].startsAt,
    }).expect(201);
    const idSolicitud = solicitudPublica.body.id as string;
    const solicitud = await baseDatos.turno.update({ where: { id: idSolicitud }, data: { correoConfirmadoEn: new Date() } });
    expect(solicitud.consultorioId).toBe(CONSULTORIO_INICIAL_ID);
    expect(solicitud.pacienteId).toBe(pacienteInicial);
    await inicial.agente.patch(`/api/v1/appointments/${idSolicitud}`).set('X-CSRF-Token', inicial.csrf)
      .send({ status: 'confirmed', patientId: pacienteAlternativo }).expect(404);
    await inicial.agente.patch(`/api/v1/appointments/${idSolicitud}`).set('X-CSRF-Token', inicial.csrf)
      .send({ status: 'confirmed', patientId: pacienteInicial }).expect(200);
  });
});
