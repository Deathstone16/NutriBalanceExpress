import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import argon2 from 'argon2';
import { DateTime } from 'luxon';
import { crearAplicacion } from '../../src/app.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { crearConfiguracionHttp } from '../../src/config/http.js';
import { esquemaEntorno } from '../../src/config/entorno.js';
import { crearEntornoTunel, ORIGEN_FRONTEND } from '../../scripts/perfil-tunel.js';
import { correosDePrueba } from '../../src/shared/correo/transporte.js';

const correoPrueba = 'integracion@nutri.test';
const clavePrueba = 'clave-integracion-segura';
const nombreProfesional = 'Profesional de integración';
type AgentePrueba = ReturnType<typeof request.agent>;

function exigirBasePruebas() {
  validarUrlPruebas(process.env.DATABASE_URL);
}

async function credencialesPrivadas(agente: AgentePrueba, correo = correoPrueba) {
  const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
  const login = await agente.post('/api/v1/auth/login')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .send({ email: correo, password: clavePrueba })
    .expect(200);
  return { csrfToken: login.body.csrfToken as string, usuario: login.body.user };
}

function crearPaciente(agente: AgentePrueba, csrfToken: string, datos: Record<string, unknown> = {}) {
  return agente.post('/api/v1/patients').set('X-CSRF-Token', csrfToken).send({
    firstName: 'Ana', lastName: 'Prueba', phone: '+5493624000000', ...datos,
  });
}

async function fechaProximoDiaHabil() {
  let dia = DateTime.now().setZone('America/Argentina/Buenos_Aires').startOf('day').plus({ days: 1 });
  while (dia.weekday > 5) dia = dia.plus({ days: 1 });
  const disponibilidad = await request(crearAplicacion()).get('/api/v1/availability').query({ date: dia.toISODate() }).expect(200);
  const horario = disponibilidad.body.slots[0];
  if (!horario) throw new Error(`No hay horarios futuros para fixture en ${dia.toISODate()}.`);
  return { date: dia.toISODate()!, startsAt: horario.startsAt as string };
}

function crearTurnoPublico(agente: AgentePrueba, csrfToken: string, startsAt: string, datos: Record<string, unknown> = {}) {
  return agente.post('/api/v1/appointment-requests').set('X-CSRF-Token', csrfToken).send({
    contactName: 'Ana Ejemplo', contactPhone: '+5493624000000', contactEmail: 'ana@example.test',
    contactDocumentNumber: '30111222', startsAt, ...datos,
  });
}

/** Equivale a que la persona abra el enlace del correo (el flujo real se prueba aparte). */
const confirmarCorreoDirecto = (turnoId: string) =>
  baseDatos.turno.update({ where: { id: turnoId }, data: { correoConfirmadoEn: new Date() } });
const enlaceDelUltimoCorreo = () => {
  const correo = correosDePrueba.at(-1)!;
  const enlace = /https?:\/\/[^\s"<]+\/confirmar-turno\?token=([A-Za-z0-9_-]{43})/.exec(correo.texto)!;
  return { correo, enlace: enlace[0], token: enlace[1]! };
};

async function crearTurnoPasado(pacienteId: string, estado: 'confirmed' | 'cancelled' = 'confirmed') {
  const inicio = DateTime.now().setZone('America/Argentina/Buenos_Aires').minus({ minutes: 1 });
  return baseDatos.turno.create({ data: {
    pacienteId,
    nombreContacto: 'Ana Ejemplo',
    telefonoContacto: '+5493624000000',
    correoContacto: 'ana@example.test',
    inicio: inicio.toJSDate(),
    fin: inicio.plus({ minutes: 30 }).toJSDate(),
    estado,
  } });
}

describe('contrato HTTP de NutriTurnos', () => {
  beforeAll(async () => {
    exigirBasePruebas();
    await baseDatos.usuario.upsert({
      where: { correo: correoPrueba },
      create: {
        correo: correoPrueba,
        nombreVisible: nombreProfesional,
        claveHash: await argon2.hash(clavePrueba),
        rol: 'professional',
      },
      update: {
        nombreVisible: nombreProfesional,
        claveHash: await argon2.hash(clavePrueba),
        rol: 'professional',
      },
    });
  });

  beforeEach(async () => {
    exigirBasePruebas();
    await baseDatos.consulta.deleteMany();
    await baseDatos.turno.deleteMany();
    await baseDatos.paciente.deleteMany();
    await baseDatos.$executeRaw`DELETE FROM sessions`;
  });

  afterAll(async () => {
    await cerrarConexiones();
  });

  it('emite cookies HTTPS detrás de proxy local y usa los mismos atributos al cerrar sesión', async () => {
    const configuracion = crearConfiguracionHttp();
    configuracion.proxyConfiable = 'loopback';
    configuracion.cookie = { httpOnly: true, secure: true, sameSite: 'none', path: '/' };
    const aplicacion = crearAplicacion(configuracion);
    const csrf = await request(aplicacion).get('/api/v1/auth/csrf').set('X-Forwarded-Proto', 'https').expect(200);
    const cabecera = csrf.headers['set-cookie'] as unknown as string[];
    expect(cabecera[0]).toContain('Secure');
    expect(cabecera[0]).toContain('HttpOnly');
    expect(cabecera[0]).toContain('SameSite=None');
    const cookieAnonima = cabecera[0]!.split(';')[0]!;
    const ingreso = await request(aplicacion).post('/api/v1/auth/login')
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookieAnonima).set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: correoPrueba, password: clavePrueba }).expect(200);
    const cookieIngreso = (ingreso.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    await request(aplicacion).get('/api/v1/auth/me').set('X-Forwarded-Proto', 'https').set('Cookie', cookieIngreso).expect(200);
    const salida = await request(aplicacion).post('/api/v1/auth/logout')
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookieIngreso).set('X-CSRF-Token', ingreso.body.csrfToken).expect(204);
    expect((salida.headers['set-cookie'] as unknown as string[])[0]).toContain('Secure');
    expect((salida.headers['set-cookie'] as unknown as string[])[0]).toContain('SameSite=None');
  });

  it('no acepta el protocolo reenviado si no se confía en el proxy', async () => {
    const configuracion = crearConfiguracionHttp();
    configuracion.proxyConfiable = false;
    configuracion.cookie.secure = true;
    const respuesta = await request(crearAplicacion(configuracion))
      .get('/api/v1/auth/csrf').set('X-Forwarded-Proto', 'https').expect(200);
    expect(respuesta.headers['set-cookie']).toBeUndefined();
  });

  it('mantiene el contrato del gateway actual con cookie Secure/Lax y sesión persistida entre instancias', async () => {
    const configuracion = crearConfiguracionHttp(esquemaEntorno.parse(crearEntornoTunel(process.env)));
    const app = crearAplicacion(configuracion);
    const csrf = await request(app).get('/api/v1/auth/csrf').set('X-Forwarded-Proto', 'https').expect(200);
    const cookieAnonima = (csrf.headers['set-cookie'] as unknown as string[])[0]!;
    expect(cookieAnonima).toContain('Secure');
    expect(cookieAnonima).toContain('HttpOnly');
    expect(cookieAnonima).toContain('SameSite=Lax');
    const ingreso = await request(app).post('/api/v1/auth/login')
      .set('X-Forwarded-Proto', 'https').set('Origin', ORIGEN_FRONTEND)
      .set('Cookie', cookieAnonima.split(';')[0]!).set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: correoPrueba, password: clavePrueba }).expect(200);
    expect(ingreso.headers['access-control-allow-origin']).toBe(ORIGEN_FRONTEND);
    expect(ingreso.body.csrfToken).not.toBe(csrf.body.csrfToken);
    const cookie = (ingreso.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    expect(cookie).not.toBe(cookieAnonima.split(';')[0]);
    // El gateway del frontend conserva el valor nutri.sid, solo cambia Path/SameSite.
    const segundaInstancia = crearAplicacion(configuracion);
    const sesion = await request(segundaInstancia).get('/api/v1/auth/me')
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookie).expect(200);
    expect(sesion.body.user.email).toBe(correoPrueba);
    const paciente = await request(segundaInstancia).post('/api/v1/patients')
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookie).set('X-CSRF-Token', ingreso.body.csrfToken)
      .send({ firstName: 'Paciente', lastName: 'Gateway', phone: '0000000000' }).expect(201);
    await request(segundaInstancia).get(`/api/v1/patients/${paciente.body.id}`)
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookie).expect(200);
    await request(segundaInstancia).post('/api/v1/auth/logout')
      .set('X-Forwarded-Proto', 'https').set('Cookie', cookie).set('X-CSRF-Token', ingreso.body.csrfToken).expect(204);
    await request(app).get('/api/v1/auth/me').set('X-Forwarded-Proto', 'https').set('Cookie', cookie).expect(401);
  });

  it('permite preflight con credenciales solo para el origen configurado del frontend', async () => {
    const configuracion = crearConfiguracionHttp();
    configuracion.origenFrontend = 'https://frontend.example.test';
    const aplicacion = crearAplicacion(configuracion);
    const respuesta = await request(aplicacion).options('/api/v1/auth/login')
      .set('Origin', configuracion.origenFrontend).set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-csrf-token').expect(204);
    expect(respuesta.headers['access-control-allow-origin']).toBe(configuracion.origenFrontend);
    expect(respuesta.headers['access-control-allow-credentials']).toBe('true');
    const rutaProfesional = await request(aplicacion).options('/api/v1/patients')
      .set('Origin', configuracion.origenFrontend).set('Access-Control-Request-Method', 'POST')
      .set('Access-Control-Request-Headers', 'content-type,x-csrf-token').expect(204);
    expect(rutaProfesional.headers['access-control-allow-origin']).toBe(configuracion.origenFrontend);
    const otroOrigen = await request(aplicacion).options('/api/v1/auth/login')
      .set('Origin', 'https://no-permitido.example.test').set('Access-Control-Request-Method', 'POST').expect(204);
    expect(otroOrigen.headers['access-control-allow-origin']).not.toBe('https://no-permitido.example.test');
  });

  it('inicia sesión, devuelve identidad saneada, consulta /me y cierra la sesión', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken, usuario } = await credencialesPrivadas(agente);
    expect(usuario).toEqual({ id: expect.any(String), email: correoPrueba, displayName: nombreProfesional, role: 'professional' });
    expect(JSON.stringify(usuario)).not.toMatch(/hash|password|clave/i);
    const sesion = await agente.get('/api/v1/auth/me').expect(200);
    expect(sesion.body.user).toEqual(usuario);
    expect(sesion.body.csrfToken).toBe(csrfToken);
    expect(sesion.body).not.toHaveProperty('password');
    await agente.post('/api/v1/auth/logout').set('X-CSRF-Token', csrfToken).expect(204);
    const sinSesion = await agente.get('/api/v1/auth/me').expect(401);
    expect(sinSesion.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('rechaza logout y lecturas privadas cuando no existe sesión', async () => {
    const agente = request.agent(crearAplicacion());
    const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
    const logout = await agente.post('/api/v1/auth/logout').set('X-CSRF-Token', csrf.body.csrfToken).expect(401);
    expect(logout.body.error.code).toBe('UNAUTHENTICATED');
    const privado = await agente.get('/api/v1/patients').expect(401);
    expect(privado.body.error.code).toBe('UNAUTHENTICATED');
    expect(privado.body.requestId).toEqual(expect.any(String));
  });

  it('rechaza una sesión cuyo vencimiento absoluto pasó aunque la cookie siga presente', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    await baseDatos.$executeRaw`UPDATE sessions SET sess = jsonb_set(sess::jsonb, '{venceEn}', '"2000-01-01T00:00:00Z"'::jsonb)::json WHERE sess::jsonb ? 'usuarioId'`;
    const respuesta = await agente.get('/api/v1/auth/me').expect(401);
    expect(respuesta.body.error.code).toBe('UNAUTHENTICATED');
    const escritura = await crearPaciente(agente, csrfToken).expect(401);
    expect(escritura.body.error.code).toBe('UNAUTHENTICATED');
    expect(await baseDatos.paciente.count()).toBe(0);
  });

  it('revalida el rol vigente en operaciones profesionales y conserva la sesión propia', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken, usuario } = await credencialesPrivadas(agente);
    const paciente = (await crearPaciente(agente, csrfToken).expect(201)).body;
    const turno = await crearTurnoPasado(paciente.id, 'confirmed');
    const consultas = `/api/v1/patients/${paciente.id}/consultations`;

    try {
      await baseDatos.usuario.update({ where: { id: usuario.id }, data: { rol: 'patient' } });
      const respuestas = [
        await agente.get(`/api/v1/patients/${paciente.id}`).expect(403),
        await agente.get(consultas).expect(403),
        await agente.get(`/api/v1/appointments/${turno.id}`).expect(403),
        await crearPaciente(agente, csrfToken).expect(403),
        await agente.post(consultas).set('X-CSRF-Token', csrfToken)
          .send({ date: '2020-01-01', reason: 'Control', instructions: 'Prueba' }).expect(403),
        await agente.patch(`/api/v1/appointments/${turno.id}`).set('X-CSRF-Token', csrfToken)
          .send({ status: 'cancelled' }).expect(403),
      ];
      for (const respuesta of respuestas) {
        expect(respuesta.body.error).toMatchObject({ code: 'FORBIDDEN', details: [] });
      }
      expect(await baseDatos.paciente.count()).toBe(1);
      expect(await baseDatos.consulta.count()).toBe(0);
      expect(await baseDatos.turno.findUnique({ where: { id: turno.id } })).toMatchObject({ estado: 'confirmed' });

      const sesion = await agente.get('/api/v1/auth/me').expect(200);
      expect(sesion.body.user).toEqual({ ...usuario, role: 'patient' });
      await agente.post('/api/v1/auth/logout').set('X-CSRF-Token', csrfToken).expect(204);
      await agente.get('/api/v1/auth/me').expect(401);
    } finally {
      await baseDatos.usuario.update({ where: { id: usuario.id }, data: { rol: 'professional' } });
    }
  });

  it('rechaza sesiones cuyo usuario ya no existe', async () => {
    const correo = 'cuenta-eliminada@nutri.test';
    const usuario = await baseDatos.usuario.create({
      data: { correo, nombreVisible: 'Cuenta de prueba', claveHash: await argon2.hash(clavePrueba) },
    });
    const agente = request.agent(crearAplicacion());
    try {
      const { csrfToken } = await credencialesPrivadas(agente, correo);
      await baseDatos.usuario.delete({ where: { id: usuario.id } });
      const sesion = await agente.get('/api/v1/auth/me').expect(401);
      expect(sesion.body.error.code).toBe('UNAUTHENTICATED');
      const escritura = await crearPaciente(agente, csrfToken).expect(401);
      expect(escritura.body.error.code).toBe('UNAUTHENTICATED');
      expect(await baseDatos.paciente.count()).toBe(0);
    } finally {
      await baseDatos.usuario.deleteMany({ where: { id: usuario.id } });
    }
  });

  it('deniega operaciones sin clasificación y conserva el acceso de HEAD de cada lectura', async () => {
    const agente = request.agent(crearAplicacion());
    const rutaInexistente = await agente.get('/api/v1/ruta-inexistente').expect(404);
    const metodoInexistente = await agente.post('/api/v1/availability').expect(404);
    expect(rutaInexistente.body.error.code).toBe('NOT_FOUND');
    expect(metodoInexistente.body.error.code).toBe('NOT_FOUND');
    await agente.head('/api/v1/auth/csrf').expect(200);
    await agente.head('/api/v1/patients?pageSize=10').expect(401);
    await credencialesPrivadas(agente);
    await agente.head('/api/v1/patients?pageSize=10').expect(200);
    await agente.delete('/api/v1/patients').expect(404);
  });

  it.each([
    '/api/v1/appointment-requests',
    '/api/v1/appointment-requests/confirm-email',
    '/api/v1/appointment-requests/resend-confirmation',
  ])('exige CSRF en la mutación pública %s', async (ruta) => {
    const agente = request.agent(crearAplicacion());
    await agente.get('/api/v1/auth/csrf').expect(200);
    const respuesta = await agente.post(ruta).send({}).expect(403);
    expect(respuesta.body.error.code).toBe('CSRF_INVALID');
  });

  it('normaliza textos opcionales vacíos y no cambia el vínculo al repetir cancelación', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken, { allergies: '', background: '   ' }).expect(201);
    expect(paciente.body).toMatchObject({ allergies: null, background: null });
    const consulta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`)
      .set('X-CSRF-Token', csrfToken).send({ date: '2020-01-01', reason: 'Control', instructions: 'Prueba', objective: '', observations: '' }).expect(201);
    expect(consulta.body).toMatchObject({ objective: null, observations: null });
    const turno = await baseDatos.turno.create({ data: {
      nombreContacto: 'Solicitud cancelada', telefonoContacto: '123456',
      inicio: new Date('2020-01-01T12:00:00Z'), fin: new Date('2020-01-01T12:30:00Z'), estado: 'cancelled',
    } });
    const respuesta = await agente.patch(`/api/v1/appointments/${turno.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'cancelled', patientId: paciente.body.id }).expect(409);
    expect(respuesta.body.error.code).toBe('APPOINTMENT_PATIENT_MISMATCH');
  });

  it('exige CSRF para login y escrituras, y rota el token al autenticar', async () => {
    const agente = request.agent(crearAplicacion());
    const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
    const loginSinToken = await agente.post('/api/v1/auth/login').send({ email: correoPrueba, password: clavePrueba }).expect(403);
    expect(loginSinToken.body.error.code).toBe('CSRF_INVALID');
    const login = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: correoPrueba, password: clavePrueba }).expect(200);
    expect(login.body.csrfToken).not.toBe(csrf.body.csrfToken);
    const tokenViejo = await crearPaciente(agente, csrf.body.csrfToken).expect(403);
    expect(tokenViejo.body.error.code).toBe('CSRF_INVALID');
    const tokenNuevo = await crearPaciente(agente, login.body.csrfToken).expect(201);
    expect(tokenNuevo.body.id).toEqual(expect.any(String));
  });

  it('rechaza credenciales incorrectas con error de contrato', async () => {
    const agente = request.agent(crearAplicacion());
    const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
    const respuesta = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: correoPrueba, password: 'incorrecta' }).expect(401);
    expect(respuesta.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(respuesta.body.error.details).toEqual([]);
    expect(respuesta.body.requestId).toEqual(expect.any(String));
  });

  it('limita cinco intentos de login por aplicación e informa Retry-After al sexto', async () => {
    const agente = request.agent(crearAplicacion());
    const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
    for (let intento = 0; intento < 5; intento += 1) {
      await agente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
        .send({ email: correoPrueba, password: 'incorrecta' }).expect(401);
    }
    const limitado = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
      .send({ email: correoPrueba, password: 'incorrecta' }).expect(429);
    expect(limitado.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limitado.headers['retry-after'])).toBeGreaterThan(0);
    expect(limitado.body.requestId).toEqual(expect.any(String));
  });

  it('crea pacientes con opcionales null y permite borrar campos nullable con PATCH', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const creado = await crearPaciente(agente, csrfToken, { documentNumber: '99000001', allergies: 'Polen' }).expect(201);
    expect(creado.body).toMatchObject({ documentNumber: '99000001', allergies: 'Polen', email: null, birthDate: null, medication: null });
    const editado = await agente.patch(`/api/v1/patients/${creado.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ phone: '+5493624000001', allergies: null }).expect(200);
    expect(editado.body).toMatchObject({ phone: '+5493624000001', allergies: null, documentNumber: '99000001' });
  });

  it('rechaza documento duplicado y validaciones con requestId y details estables', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    await crearPaciente(agente, csrfToken, { documentNumber: '99000002' }).expect(201);
    const duplicado = await crearPaciente(agente, csrfToken, { documentNumber: '99000002' }).expect(409);
    expect(duplicado.body.error.code).toBe('PATIENT_DOCUMENT_EXISTS');
    expect(duplicado.body.requestId).toEqual(expect.any(String));
    const invalido = await crearPaciente(agente, csrfToken, { documentNumber: '123' }).expect(400);
    expect(invalido.body.error).toMatchObject({ code: 'VALIDATION_ERROR', details: expect.any(Array) });
    expect(invalido.body.error.details.length).toBeGreaterThan(0);
    expect(invalido.body.requestId).toEqual(expect.any(String));
  });

  it('lista pacientes con búsqueda, página y metadatos, y rechaza página fuera de rango válido', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    await crearPaciente(agente, csrfToken, { firstName: 'Zoe', lastName: 'Zeta' }).expect(201);
    await crearPaciente(agente, csrfToken, { firstName: 'Ana', lastName: 'Alfa' }).expect(201);
    const lista = await agente.get('/api/v1/patients').query({ q: 'Ana', page: 1, pageSize: 1 }).expect(200);
    expect(lista.body.data).toHaveLength(1);
    expect(lista.body.data[0].firstName).toBe('Ana');
    expect(lista.body.meta).toEqual({ page: 1, pageSize: 1, total: 1, totalPages: 1 });
    const invalida = await agente.get('/api/v1/patients').query({ page: 0 }).expect(400);
    expect(invalida.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('publica disponibilidad local y permite una sola reserva concurrente del mismo horario', async () => {
    const { startsAt, date } = await fechaProximoDiaHabil();
    const agenteUno = request.agent(crearAplicacion());
    const agenteDos = request.agent(crearAplicacion());
    const [csrfUno, csrfDos] = await Promise.all([
      agenteUno.get('/api/v1/auth/csrf').expect(200), agenteDos.get('/api/v1/auth/csrf').expect(200),
    ]);
    const disponibilidad = await agenteUno.get('/api/v1/availability').query({ date }).expect(200);
    expect(disponibilidad.body).toMatchObject({ date, timeZone: 'America/Argentina/Buenos_Aires' });
    expect(disponibilidad.body.slots).toContainEqual({ startsAt, endsAt: new Date(Date.parse(startsAt) + 30 * 60_000).toISOString() });
    const reservas = await Promise.all([
      crearTurnoPublico(agenteUno, csrfUno.body.csrfToken, startsAt),
      crearTurnoPublico(agenteDos, csrfDos.body.csrfToken, startsAt),
    ]);
    expect(reservas.map(respuesta => respuesta.status).sort()).toEqual([201, 409]);
    const exitosa = reservas.find(respuesta => respuesta.status === 201)!;
    const rechazada = reservas.find(respuesta => respuesta.status === 409)!;
    expect(exitosa.body).toMatchObject({ startsAt, status: 'pending', id: expect.any(String) });
    expect(rechazada.body.error.code).toBe('SLOT_UNAVAILABLE');
  });

  it('libera un horario cancelado para una nueva solicitud pública', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrfVisitante = await visitante.get('/api/v1/auth/csrf').expect(200);
    const solicitud = await crearTurnoPublico(visitante, csrfVisitante.body.csrfToken, startsAt).expect(201);

    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const cancelado = await profesional.patch(`/api/v1/appointments/${solicitud.body.id}`)
      .set('X-CSRF-Token', csrfToken).send({ status: 'cancelled' }).expect(200);
    expect(cancelado.body.status).toBe('cancelled');

    const visitanteNuevo = request.agent(crearAplicacion());
    const csrfNuevo = await visitanteNuevo.get('/api/v1/auth/csrf').expect(200);
    const nuevaSolicitud = await crearTurnoPublico(visitanteNuevo, csrfNuevo.body.csrfToken, startsAt).expect(201);
    expect(nuevaSolicitud.body).toMatchObject({ startsAt, status: 'pending' });
    expect(nuevaSolicitud.body.id).not.toBe(solicitud.body.id);
  });

  it('exige DNI válido en la solicitud pública', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    for (const contactDocumentNumber of [undefined, '', '12.345.678', '123456']) {
      const respuesta = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt, { contactDocumentNumber }).expect(400);
      expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
      expect(respuesta.body.error.details).toContainEqual(expect.objectContaining({ field: 'contactDocumentNumber' }));
    }
    expect(await baseDatos.turno.count()).toBe(0);
  });

  it('reconoce al paciente por DNI sin revelarlo en el recibo público', async () => {
    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const paciente = await crearPaciente(profesional, csrfToken, { documentNumber: '30111222', email: 'otra@example.test' }).expect(201);
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    expect(Object.keys(recibo.body).sort()).toEqual(['confirmationExpiresAt', 'emailConfirmationRequired', 'endsAt', 'id', 'startsAt', 'status']);
    const turno = await profesional.get(`/api/v1/appointments/${recibo.body.id}`).expect(200);
    expect(turno.body).toMatchObject({ patientId: paciente.body.id, contactDocumentNumber: '30111222', status: 'pending' });
  });

  it('reconoce por correo solo si hay una única ficha sin DNI con ese correo', async () => {
    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const dia = await fechaProximoDiaHabil();
    const horarios = (await visitante.get('/api/v1/availability').query({ date: dia.date }).expect(200)).body.slots as { startsAt: string }[];
    const vinculo = async (indice: number) => {
      const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, horarios[indice]!.startsAt, { contactEmail: 'ANA@example.test' }).expect(201);
      return (await profesional.get(`/api/v1/appointments/${recibo.body.id}`).expect(200)).body.patientId;
    };

    const conOtroDni = await crearPaciente(profesional, csrfToken, { documentNumber: '29000000', email: 'ana@example.test' }).expect(201);
    expect(await vinculo(0)).toBeNull();

    const sinDni = await crearPaciente(profesional, csrfToken, { email: 'ana@example.test' }).expect(201);
    expect(await vinculo(1)).toBe(sinDni.body.id);

    await crearPaciente(profesional, csrfToken, { firstName: 'Otra', email: 'ana@example.test' }).expect(201);
    expect(await vinculo(2)).toBeNull();
    expect(conOtroDni.body.id).not.toBe(sinDni.body.id);
  });

  it('confirma un turno reconocido con su paciente o con otra ficha elegida por la profesional', async () => {
    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const reconocido = await crearPaciente(profesional, csrfToken, { documentNumber: '30111222' }).expect(201);
    const otro = await crearPaciente(profesional, csrfToken, { firstName: 'Bea' }).expect(201);
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const dia = await fechaProximoDiaHabil();
    const horarios = (await visitante.get('/api/v1/availability').query({ date: dia.date }).expect(200)).body.slots as { startsAt: string }[];
    const primero = await crearTurnoPublico(visitante, csrf.body.csrfToken, horarios[0]!.startsAt).expect(201);
    const segundo = await crearTurnoPublico(visitante, csrf.body.csrfToken, horarios[1]!.startsAt).expect(201);
    await confirmarCorreoDirecto(primero.body.id);
    await confirmarCorreoDirecto(segundo.body.id);
    await profesional.patch(`/api/v1/appointments/${primero.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed', patientId: reconocido.body.id }).expect(200);
    const corregido = await profesional.patch(`/api/v1/appointments/${segundo.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed', patientId: otro.body.id }).expect(200);
    expect(corregido.body.patientId).toBe(otro.body.id);
  });

  it('exige un correo válido en la solicitud pública', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    for (const contactEmail of [undefined, null, '', 'no-es-un-correo']) {
      const respuesta = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt, { contactEmail }).expect(400);
      expect(respuesta.body.error.details).toContainEqual(expect.objectContaining({ field: 'contactEmail' }));
    }
    expect(await baseDatos.turno.count()).toBe(0);
  });

  it('envía el correo de confirmación con el enlace y deja el turno pendiente hasta confirmarlo', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    correosDePrueba.length = 0;
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt, { contactName: 'Ana <b>Ejemplo</b>', contactEmail: 'ANA@example.test' }).expect(201);
    expect(recibo.body).toMatchObject({ status: 'pending', emailConfirmationRequired: true, confirmationExpiresAt: expect.any(String) });
    expect(correosDePrueba).toHaveLength(1);
    const { correo, token } = enlaceDelUltimoCorreo();
    expect(correo).toMatchObject({ para: 'ana@example.test', asunto: 'Confirmá tu turno en NutriBalance' });
    expect(correo.html).toContain('Confirmar mi turno');
    expect(correo.html).toContain('Ana &lt;b&gt;Ejemplo&lt;/b&gt;');
    expect(correo.html).not.toContain('<b>Ejemplo</b>');
    const guardado = await baseDatos.turno.findUniqueOrThrow({ where: { id: recibo.body.id } });
    expect(guardado.tokenConfirmacionHash).toMatch(/^[0-9a-f]{64}$/);
    expect(guardado.tokenConfirmacionHash).not.toContain(token);
    expect(guardado.correoConfirmadoEn).toBeNull();
  });

  it('confirma el correo con el enlace, es idempotente y habilita la confirmación de la profesional', async () => {
    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const paciente = await crearPaciente(profesional, csrfToken).expect(201);
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    const { token } = enlaceDelUltimoCorreo();

    const antes = await profesional.get(`/api/v1/appointments/${recibo.body.id}`).expect(200);
    expect(antes.body.contactEmailConfirmed).toBe(false);
    const bloqueado = await profesional.patch(`/api/v1/appointments/${recibo.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed', patientId: paciente.body.id }).expect(409);
    expect(bloqueado.body.error.code).toBe('EMAIL_NOT_CONFIRMED');

    await visitante.post('/api/v1/appointment-requests/confirm-email').send({ token }).expect(403);
    const confirmado = await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token }).expect(200);
    expect(confirmado.body).toMatchObject({ emailConfirmed: true, alreadyConfirmed: false, startsAt, status: 'pending' });
    expect(Object.keys(confirmado.body).sort()).toEqual(['alreadyConfirmed', 'emailConfirmed', 'endsAt', 'startsAt', 'status']);
    const repetido = await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token }).expect(200);
    expect(repetido.body.alreadyConfirmed).toBe(true);

    expect((await profesional.get(`/api/v1/appointments/${recibo.body.id}`).expect(200)).body.contactEmailConfirmed).toBe(true);
    await profesional.patch(`/api/v1/appointments/${recibo.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed', patientId: paciente.body.id }).expect(200);
  });

  it('rechaza enlaces inventados o con formato inválido', async () => {
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const inventado = await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token: 'a'.repeat(43) }).expect(404);
    expect(inventado.body.error.code).toBe('CONFIRMATION_LINK_INVALID');
    await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token: 'corto' }).expect(400);
  });

  it('libera el horario si el correo no se confirma a tiempo y el enlace vencido no sirve', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    const { token } = enlaceDelUltimoCorreo();
    await baseDatos.turno.update({ where: { id: recibo.body.id }, data: { confirmacionVenceEn: new Date(Date.now() - 60_000) } });

    const vencido = await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token }).expect(409);
    expect(vencido.body.error.code).toBe('CONFIRMATION_EXPIRED');
    expect((await baseDatos.turno.findUniqueOrThrow({ where: { id: recibo.body.id } })).estado).toBe('cancelled');

    // Otra persona ya puede reservar ese mismo horario.
    const otra = request.agent(crearAplicacion());
    const csrfOtra = await otra.get('/api/v1/auth/csrf').expect(200);
    await crearTurnoPublico(otra, csrfOtra.body.csrfToken, startsAt, { contactEmail: 'otra@example.test' }).expect(201);
  });

  it('expira solicitudes sin confirmar al consultar disponibilidad', async () => {
    const { startsAt, date } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    const ocupado = await visitante.get('/api/v1/availability').query({ date }).expect(200);
    expect(ocupado.body.slots.map((horario: { startsAt: string }) => horario.startsAt)).not.toContain(startsAt);
    await baseDatos.turno.update({ where: { id: recibo.body.id }, data: { confirmacionVenceEn: new Date(Date.now() - 60_000) } });
    const libre = await visitante.get('/api/v1/availability').query({ date }).expect(200);
    expect(libre.body.slots.map((horario: { startsAt: string }) => horario.startsAt)).toContain(startsAt);
  });

  const envejecerTurno = (turnoId: string) =>
    baseDatos.$executeRaw`UPDATE appointments SET updated_at = now() - interval '2 minutes' WHERE id = ${turnoId}::uuid`;
  const reenviar = (agente: AgentePrueba, csrf: string, cuerpo: Record<string, unknown>) =>
    agente.post('/api/v1/appointment-requests/resend-confirmation').set('X-CSRF-Token', csrf).send(cuerpo);

  it('reenvía el correo con un token nuevo, respeta la espera y el anterior deja de servir', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    correosDePrueba.length = 0;
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    const primero = enlaceDelUltimoCorreo();

    const pronto = await reenviar(visitante, csrf.body.csrfToken, { id: recibo.body.id }).expect(429);
    expect(pronto.body.error.code).toBe('RESEND_TOO_SOON');
    expect(Number(pronto.headers['retry-after'])).toBeGreaterThan(0);
    expect(correosDePrueba).toHaveLength(1);

    await envejecerTurno(recibo.body.id);
    const reenvio = await reenviar(visitante, csrf.body.csrfToken, { id: recibo.body.id }).expect(200);
    expect(reenvio.body).toMatchObject({ sentTo: 'ana@example.test', emailChanged: false, confirmationExpiresAt: recibo.body.confirmationExpiresAt });
    expect(correosDePrueba).toHaveLength(2);
    const segundo = enlaceDelUltimoCorreo();
    expect(segundo.token).not.toBe(primero.token);

    const viejo = await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token: primero.token }).expect(404);
    expect(viejo.body.error.code).toBe('CONFIRMATION_LINK_INVALID');
    await visitante.post('/api/v1/appointment-requests/confirm-email').set('X-CSRF-Token', csrf.body.csrfToken).send({ token: segundo.token }).expect(200);
  });

  it('permite corregir el correo al reenviar y vuelve a reconocer al paciente por ese correo', async () => {
    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const paciente = await crearPaciente(profesional, csrfToken, { email: 'correcto@example.test' }).expect(201);
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt, { contactEmail: 'equivocado@example.test' }).expect(201);
    await envejecerTurno(recibo.body.id);
    correosDePrueba.length = 0;

    await reenviar(visitante, csrf.body.csrfToken, { id: recibo.body.id, contactEmail: 'no-es-correo' }).expect(400);
    expect(correosDePrueba).toHaveLength(0);
    const cambio = await reenviar(visitante, csrf.body.csrfToken, { id: recibo.body.id, contactEmail: 'CORRECTO@example.test' }).expect(200);
    expect(cambio.body).toMatchObject({ sentTo: 'correcto@example.test', emailChanged: true });
    expect(correosDePrueba.map(correo => correo.para)).toEqual(['correcto@example.test']);
    const turno = await profesional.get(`/api/v1/appointments/${recibo.body.id}`).expect(200);
    expect(turno.body).toMatchObject({ contactEmail: 'correcto@example.test', contactEmailConfirmed: false, patientId: paciente.body.id });
  });

  it('rechaza reenviar solicitudes ya confirmadas, vencidas o inexistentes', async () => {
    const { startsAt } = await fechaProximoDiaHabil();
    const visitante = request.agent(crearAplicacion());
    const csrf = await visitante.get('/api/v1/auth/csrf').expect(200);
    const recibo = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt).expect(201);
    await envejecerTurno(recibo.body.id);
    await baseDatos.turno.update({ where: { id: recibo.body.id }, data: { confirmacionVenceEn: new Date(Date.now() - 60_000) } });
    const vencida = await reenviar(visitante, csrf.body.csrfToken, { id: recibo.body.id }).expect(409);
    expect(vencida.body.error.code).toBe('CONFIRMATION_EXPIRED');

    const otra = await crearTurnoPublico(visitante, csrf.body.csrfToken, startsAt, { contactEmail: 'otra@example.test' }).expect(201);
    await confirmarCorreoDirecto(otra.body.id);
    await envejecerTurno(otra.body.id);
    const confirmada = await reenviar(visitante, csrf.body.csrfToken, { id: otra.body.id }).expect(409);
    expect(confirmada.body.error.code).toBe('ALREADY_CONFIRMED');
    await reenviar(visitante, csrf.body.csrfToken, { id: '11111111-1111-4111-8111-111111111111' }).expect(404);
  });

  it('la profesional crea un turno confirmado para un paciente, sin correo de por medio', async () => {
    const anonimo = request.agent(crearAplicacion());
    const csrfAnonimo = await anonimo.get('/api/v1/auth/csrf').expect(200);
    const { startsAt, date } = await fechaProximoDiaHabil();
    await anonimo.post('/api/v1/appointments').set('X-CSRF-Token', csrfAnonimo.body.csrfToken).send({ patientId: '11111111-1111-4111-8111-111111111111', startsAt }).expect(401);

    const profesional = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(profesional);
    const paciente = await crearPaciente(profesional, csrfToken, { documentNumber: '30111222', email: 'ana@example.test' }).expect(201);
    correosDePrueba.length = 0;
    const creado = await profesional.post('/api/v1/appointments').set('X-CSRF-Token', csrfToken).send({ patientId: paciente.body.id, startsAt }).expect(201);
    expect(creado.body).toMatchObject({
      patientId: paciente.body.id, status: 'confirmed', startsAt, contactDocumentNumber: '30111222',
      contactEmail: 'ana@example.test', contactEmailConfirmed: true, contactName: 'Ana Prueba',
    });
    expect(correosDePrueba).toHaveLength(0);

    const libres = await profesional.get('/api/v1/availability').query({ date }).expect(200);
    expect(libres.body.slots.map((horario: { startsAt: string }) => horario.startsAt)).not.toContain(startsAt);
    const repetido = await profesional.post('/api/v1/appointments').set('X-CSRF-Token', csrfToken).send({ patientId: paciente.body.id, startsAt }).expect(409);
    expect(repetido.body.error.code).toBe('SLOT_UNAVAILABLE');
    await profesional.post('/api/v1/appointments').set('X-CSRF-Token', csrfToken).send({ patientId: '11111111-1111-4111-8111-111111111111', startsAt: libres.body.slots[0].startsAt }).expect(404);
    await profesional.post('/api/v1/appointments').set('X-CSRF-Token', csrfToken).send({ patientId: paciente.body.id, startsAt: '2020-01-01T12:00:00Z' }).expect(400);
    await profesional.post('/api/v1/appointments').send({ patientId: paciente.body.id, startsAt: libres.body.slots[0].startsAt }).expect(403);
  });

  it('requiere paciente para confirmar y valida transiciones permitidas del turno', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const { startsAt } = await fechaProximoDiaHabil();
    const anonimo = request.agent(crearAplicacion());
    const csrfAnonimo = await anonimo.get('/api/v1/auth/csrf').expect(200);
    const solicitud = await crearTurnoPublico(anonimo, csrfAnonimo.body.csrfToken, startsAt).expect(201);
    await confirmarCorreoDirecto(solicitud.body.id);
    const faltaPaciente =await agente.patch(`/api/v1/appointments/${solicitud.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed' }).expect(409);
    expect(faltaPaciente.body.error.code).toBe('PATIENT_REQUIRED');
    const confirmado = await agente.patch(`/api/v1/appointments/${solicitud.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'confirmed', patientId: paciente.body.id }).expect(200);
    expect(confirmado.body).toMatchObject({ status: 'confirmed', patientId: paciente.body.id });
    const atendido = await agente.patch(`/api/v1/appointments/${solicitud.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'attended' }).expect(200);
    expect(atendido.body.status).toBe('attended');
    const transicionInvalida = await agente.patch(`/api/v1/appointments/${solicitud.body.id}`).set('X-CSRF-Token', csrfToken)
      .send({ status: 'cancelled' }).expect(409);
    expect(transicionInvalida.body.error.code).toBe('INVALID_STATUS_TRANSITION');
  });

  it('lista agenda por fecha local, estado y paginación', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const fecha = await fechaProximoDiaHabil();
    const anonimo = request.agent(crearAplicacion());
    const token = await anonimo.get('/api/v1/auth/csrf').expect(200);
    const solicitud = await crearTurnoPublico(anonimo, token.body.csrfToken, fecha.startsAt).expect(201);
    const lista = await agente.get('/api/v1/appointments').query({ from: fecha.date, to: fecha.date, status: 'pending', page: 1, pageSize: 5 }).expect(200);
    expect(lista.body.data).toHaveLength(1);
    expect(lista.body.data[0]).toMatchObject({ id: solicitud.body.id, status: 'pending' });
    expect(lista.body.meta).toEqual({ page: 1, pageSize: 5, total: 1, totalPages: 1 });
    const rangoInvalido = await agente.get('/api/v1/appointments').query({ from: fecha.date, to: DateTime.fromISO(fecha.date).plus({ days: 31 }).toISODate() }).expect(400);
    expect(rangoInvalido.body.error.code).toBe('VALIDATION_ERROR');
    expect(csrfToken).toEqual(expect.any(String));
  });

  it('registra consultas sin turno, devuelve el historial ordenado y conserva nulos', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const fecha = DateTime.now().setZone('America/Argentina/Buenos_Aires').toISODate()!;
    const consulta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: fecha, reason: 'Primera consulta', instructions: 'Indicaciones', observations: null, weightKg: 72.5 }).expect(201);
    expect(consulta.body).toMatchObject({ patientId: paciente.body.id, appointmentId: null, date: fecha, observations: null, weightKg: 72.5 });
    const historial = await agente.get(`/api/v1/patients/${paciente.body.id}/consultations`).query({ page: 1, pageSize: 10 }).expect(200);
    expect(historial.body.data).toEqual([consulta.body]);
    expect(historial.body.meta).toEqual({ page: 1, pageSize: 10, total: 1, totalPages: 1 });
    expect(await baseDatos.turno.count()).toBe(0);
  });

  it('vincula una consulta a turno confirmado pasado y lo marca atendido de forma atómica', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const turno = await crearTurnoPasado(paciente.body.id);
    const fecha = DateTime.fromJSDate(turno.inicio).setZone('America/Argentina/Buenos_Aires').toISODate()!;
    const respuesta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: fecha, reason: 'Control', instructions: 'Continuar plan', appointmentId: turno.id }).expect(201);
    expect(respuesta.body).toMatchObject({ patientId: paciente.body.id, appointmentId: turno.id, date: fecha });
    expect((await baseDatos.turno.findUniqueOrThrow({ where: { id: turno.id } })).estado).toBe('attended');
    const duplicada = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: fecha, reason: 'Duplicada', instructions: 'Indicaciones', appointmentId: turno.id }).expect(409);
    expect(duplicada.body.error.code).toBe('APPOINTMENT_ALREADY_LINKED');
    expect(await baseDatos.consulta.count({ where: { turnoId: turno.id } })).toBe(1);
  });

  it('permite registrar un turno confirmado de hoy antes de su hora de inicio', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const inicio = DateTime.now().setZone('America/Argentina/Buenos_Aires').endOf('day');
    const turno = await baseDatos.turno.create({ data: {
      pacienteId: paciente.body.id, nombreContacto: 'Ana Ejemplo', telefonoContacto: '+5493624000000',
      inicio: inicio.toJSDate(), fin: inicio.plus({ minutes: 30 }).toJSDate(), estado: 'confirmed',
    } });
    const respuesta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: inicio.toISODate(), reason: 'Atención adelantada', instructions: 'Continuar plan', appointmentId: turno.id }).expect(201);
    expect(respuesta.body.appointmentId).toBe(turno.id);
    expect((await baseDatos.turno.findUniqueOrThrow({ where: { id: turno.id } })).estado).toBe('attended');
    const duplicada = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: inicio.toISODate(), reason: 'Duplicada', instructions: 'Continuar plan', appointmentId: turno.id }).expect(409);
    expect(duplicada.body.error.code).toBe('APPOINTMENT_ALREADY_LINKED');
    expect(await baseDatos.consulta.count({ where: { turnoId: turno.id } })).toBe(1);
  });

  it('rechaza adelantar un turno de otro día y conserva su estado', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const hoy = DateTime.now().setZone('America/Argentina/Buenos_Aires');
    const inicio = hoy.plus({ days: 1 }).set({ hour: 9, minute: 0 });
    const turno = await baseDatos.turno.create({ data: {
      pacienteId: paciente.body.id, nombreContacto: 'Ana Ejemplo', telefonoContacto: '+5493624000000',
      inicio: inicio.toJSDate(), fin: inicio.plus({ minutes: 30 }).toJSDate(), estado: 'confirmed',
    } });
    for (const fecha of [hoy.toISODate(), inicio.toISODate()]) {
      const respuesta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
        .send({ date: fecha, reason: 'Control', instructions: 'Continuar plan', appointmentId: turno.id }).expect(400);
      expect(respuesta.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect((await baseDatos.turno.findUniqueOrThrow({ where: { id: turno.id } })).estado).toBe('confirmed');
    expect(await baseDatos.consulta.count({ where: { turnoId: turno.id } })).toBe(0);
  });

  it('revierte el cambio de estado del turno si falla el insert de la consulta', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const turno = await crearTurnoPasado(paciente.body.id);
    const fecha = DateTime.fromJSDate(turno.inicio).setZone('America/Argentina/Buenos_Aires').toISODate()!;
    let restriccionCreada = false;
    try {
      exigirBasePruebas();
      await baseDatos.$executeRawUnsafe('ALTER TABLE consultations DROP CONSTRAINT IF EXISTS integration_force_consultation_failure');
      await baseDatos.$executeRawUnsafe(
        "ALTER TABLE consultations ADD CONSTRAINT integration_force_consultation_failure CHECK (reason <> 'forzar fallo')",
      );
      restriccionCreada = true;
      const respuesta = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`)
        .set('X-CSRF-Token', csrfToken)
        .send({ date: fecha, reason: 'forzar fallo', instructions: 'Indicaciones', appointmentId: turno.id })
        .expect(500);
      expect(respuesta.body.error.code).toBe('INTERNAL_ERROR');
      const estadoTurno = await baseDatos.turno.findUniqueOrThrow({ where: { id: turno.id } });
      expect(estadoTurno.estado).toBe('confirmed');
      expect(await baseDatos.consulta.count({ where: { turnoId: turno.id } })).toBe(0);
    } finally {
      if (restriccionCreada) {
        await baseDatos.$executeRawUnsafe('ALTER TABLE consultations DROP CONSTRAINT integration_force_consultation_failure');
      }
    }
  });

  it('rechaza vínculos con paciente distinto y turnos cancelados sin crear consultas', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const pacienteUno = await crearPaciente(agente, csrfToken).expect(201);
    const pacienteDos = await crearPaciente(agente, csrfToken, { firstName: 'Eva', documentNumber: '99000003' }).expect(201);
    const turno = await crearTurnoPasado(pacienteUno.body.id);
    const fecha = DateTime.fromJSDate(turno.inicio).setZone('America/Argentina/Buenos_Aires').toISODate()!;
    const mismatch = await agente.post(`/api/v1/patients/${pacienteDos.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: fecha, reason: 'Control', instructions: 'Indicaciones', appointmentId: turno.id }).expect(409);
    expect(mismatch.body.error.code).toBe('APPOINTMENT_PATIENT_MISMATCH');
    const cancelado = await crearTurnoPasado(pacienteUno.body.id, 'cancelled');
    const noPermitida = await agente.post(`/api/v1/patients/${pacienteUno.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: fecha, reason: 'Control', instructions: 'Indicaciones', appointmentId: cancelado.id }).expect(409);
    expect(noPermitida.body.error.code).toBe('INVALID_STATUS_TRANSITION');
    expect(await baseDatos.consulta.count()).toBe(0);
  });

  it('valida fecha de consulta y formato de mediciones', async () => {
    const agente = request.agent(crearAplicacion());
    const { csrfToken } = await credencialesPrivadas(agente);
    const paciente = await crearPaciente(agente, csrfToken).expect(201);
    const futura = DateTime.now().setZone('America/Argentina/Buenos_Aires').plus({ days: 1 }).toISODate();
    const error = await agente.post(`/api/v1/patients/${paciente.body.id}/consultations`).set('X-CSRF-Token', csrfToken)
      .send({ date: futura, reason: 'Control', instructions: 'Indicaciones', weightKg: '72.345' }).expect(400);
    expect(error.body.error.code).toBe('VALIDATION_ERROR');
    expect(error.body.error.details.length).toBeGreaterThan(0);
    expect(await baseDatos.consulta.count()).toBe(0);
  });
});
