import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { Server } from 'node:http';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { codigoTotp, leerSecretoTotp } from '../../src/modules/autenticacion/totp-administrador.js';
import { CONSULTORIO_INICIAL_ID } from '../../src/shared/consultorio.js';
import { correosDePrueba } from '../../src/shared/correo/transporte.js';

const identificador = randomUUID();
const correoAdmin = `admin-${identificador}@nutri.test`;
const clave = 'fixture-segura-administracion';
const secreto = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
const correos = [`primera-${identificador}@nutri.test`, `segunda-${identificador}@nutri.test`];
const planId = randomUUID();
let clinicaId: string | undefined;
let adminId: string | undefined;
let servidor: Server | undefined;
let planCreado = false;

describe('alta administrativa, licencia y cupo', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    vi.stubEnv('ADMIN_TOTP_EMAIL', correoAdmin);
    vi.stubEnv('ADMIN_TOTP_SECRET', secreto);
    await baseDatos.planComercial.create({ data: { id: planId, codigo: planId, nombre: 'Cupo de prueba', cupoPacientes: 1 } });
    planCreado = true;
    const admin = await baseDatos.usuario.create({ data: {
      correo: correoAdmin, nombreVisible: 'Administración', consultorioId: CONSULTORIO_INICIAL_ID,
      claveHash: await argon2.hash(clave), rol: 'platform_admin',
    } });
    adminId = admin.id;
    servidor = crearAplicacion().listen(0, '127.0.0.1');
    await once(servidor, 'listening');
  });

  afterAll(async () => {
    try {
      if (servidor?.listening) await new Promise<void>((resolve, reject) => {
        servidor!.close(error => error ? reject(error) : resolve());
      });
      if (clinicaId) {
        await baseDatos.$transaction([
          baseDatos.eventoAuditoria.deleteMany({ where: { consultorioId: clinicaId } }),
          baseDatos.paciente.deleteMany({ where: { consultorioId: clinicaId } }),
          baseDatos.licencia.deleteMany({ where: { consultorioId: clinicaId } }),
          baseDatos.invitacionProfesional.deleteMany({ where: { consultorioId: clinicaId } }),
          baseDatos.usuario.deleteMany({ where: { consultorioId: clinicaId } }),
          baseDatos.consultorio.deleteMany({ where: { id: clinicaId } }),
        ]);
      }
      if (adminId) await baseDatos.usuario.deleteMany({ where: { id: adminId } });
      if (planCreado) await baseDatos.planComercial.deleteMany({ where: { id: planId } });
    } finally {
      vi.unstubAllEnvs();
      await cerrarConexiones();
    }
  });

  it('requiere MFA de un solo uso y permite dos cuentas por consultorio con cupo compartido', async () => {
    const admin = request.agent(servidor!);
    const invitada = request.agent(servidor!);
    const tokenCsrf = async (agente: ReturnType<typeof request.agent>) =>
      (await agente.get('/api/v1/auth/csrf').expect(200)).body.csrfToken as string;
    const tokenAdmin = await tokenCsrf(admin);
    await admin.get('/api/v1/admin/clinics').expect(401);
    await admin.post('/api/v1/auth/login').set('X-CSRF-Token', tokenAdmin)
      .send({ email: correoAdmin, password: clave }).expect(401);
    const inicio = { email: correoAdmin, password: clave,
      code: codigoTotp(leerSecretoTotp(secreto)!, Math.floor(Date.now() / 30_000)) };
    const sesion = await admin.post('/api/v1/admin/auth/login').set('X-CSRF-Token', tokenAdmin).send(inicio).expect(200);
    const csrf = sesion.body.csrfToken as string;
    await admin.post('/api/v1/admin/auth/login').set('X-CSRF-Token', csrf).send(inicio).expect(401);
    const alta = { name: `Consultorio de integración ${identificador}`, idempotencyKey: randomUUID(),
      invitation: { email: correos[0], displayName: 'Profesional Uno' } };
    const cookieAdmin = (sesion.headers['set-cookie'] as unknown as string[])[0]!.split(';')[0]!;
    const altas = await Promise.all([
      admin.post('/api/v1/admin/clinics').set('X-CSRF-Token', csrf).send(alta),
      request(servidor!).post('/api/v1/admin/clinics').set('X-CSRF-Token', csrf).set('Cookie', cookieAdmin).send(alta),
    ]);
    expect(altas.map(resultado => resultado.status).sort()).toEqual([200, 201]);
    const creado = altas.find(resultado => resultado.status === 201)!;
    clinicaId = creado.body.data.id as string;
    expect(altas.find(resultado => resultado.status === 200)?.body.data.id).toBe(clinicaId);
    await admin.post('/api/v1/admin/clinics').set('X-CSRF-Token', csrf).send({ ...alta, name: 'Nombre distinto' }).expect(409);
    expect((await admin.get('/api/v1/admin/clinics').query({ q: identificador, status: 'active' }).expect(200)).body.meta.total).toBe(1);
    expect(creado.body).toMatchObject({ delivery: 'sent', data: { accesoHeredado: false } });
    const rutaClinica = `/api/v1/admin/clinics/${clinicaId}`;
    await admin.post(`${rutaClinica}/invitations`).send({ email: correos[1], displayName: 'Profesional Dos' }).expect(403);
    await admin.post(`${rutaClinica}/invitations`).set('X-CSRF-Token', csrf)
      .send({ email: correos[1], displayName: 'Profesional Dos' }).expect(201);
    for (const email of correos) {
      const mensaje = correosDePrueba.find(correo => correo.para === email);
      const enlace = mensaje?.texto.match(/https?:\/\/\S+/)?.[0];
      expect(enlace).toBeDefined();
      const url = new URL(enlace!);
      expect(url.pathname).toBe('/activar-cuenta');
      const datos = { token: url.searchParams.get('token'), password: clave };
      const csrfActivacion = await tokenCsrf(invitada);
      await invitada.post('/api/v1/auth/invitations/accept').set('X-CSRF-Token', csrfActivacion).send(datos).expect(201);
      await invitada.post('/api/v1/auth/invitations/accept').set('X-CSRF-Token', csrfActivacion).send(datos).expect(400);
    }
    const cuentas = await admin.get('/api/v1/admin/accounts').query({ clinicId: clinicaId }).expect(200);
    expect(cuentas.body.data.map((cuenta: { correo: string }) => cuenta.correo).sort()).toEqual([...correos].sort());
    async function ingresar(email: string) {
      const agente = request.agent(servidor!);
      const token = await tokenCsrf(agente);
      const acceso = await agente.post('/api/v1/auth/login').set('X-CSRF-Token', token)
        .send({ email, password: clave }).expect(200);
      return { agente, csrf: acceso.body.csrfToken as string };
    }
    const { agente: profesional, csrf: csrfProfesional } = await ingresar(correos[0]!);
    const segundaProfesional = await ingresar(correos[1]!);
    await profesional.get('/api/v1/admin/clinics').expect(403);
    await profesional.get('/api/v1/patients').expect(403);
    expect((await profesional.get('/api/v1/billing/access').expect(200)).body.status).toBe('pending');
    await admin.post(`${rutaClinica}/licenses`).set('X-CSRF-Token', csrf).send({
      planId, startsAt: new Date(Date.now() - 1000).toISOString(), endsAt: null,
      courtesyReason: 'Convenio de integración', idempotencyKey: randomUUID(),
    }).expect(201);
    expect((await profesional.get('/api/v1/billing/access').expect(200)).body.status).toBe('active');

    const datosPaciente = { firstName: 'Paciente', lastName: 'Prueba', phone: '+5493624012300' };
    const crear = () => profesional.post('/api/v1/patients').set('X-CSRF-Token', csrfProfesional).send(datosPaciente);
    const resultados = await Promise.all([crear(), segundaProfesional.agente.post('/api/v1/patients')
      .set('X-CSRF-Token', segundaProfesional.csrf).send(datosPaciente)]);
    expect(resultados.map(resultado => resultado.status).sort()).toEqual([201, 409]);
    expect(resultados.find(resultado => resultado.status === 409)?.body.error.code).toBe('PATIENT_LIMIT_REACHED');
    const primero = resultados.find(resultado => resultado.status === 201)!.body.id as string;
    const cambiar = (id: string, active: boolean) => profesional.patch(`/api/v1/patients/${id}/active-status`)
      .set('X-CSRF-Token', csrfProfesional).send({ active });
    await cambiar(primero, false).expect(200);
    const segundo = (await crear().expect(201)).body.id as string;
    await cambiar(primero, true).expect(409);
    await cambiar(segundo, false).expect(200);
    await cambiar(primero, true).expect(200);
    expect((await profesional.get('/api/v1/billing/access').expect(200)).body.activePatients).toBe(1);
    const cuenta = cuentas.body.data.find((fila: { correo: string }) => fila.correo === correos[0]);
    await admin.patch(`/api/v1/admin/accounts/${cuenta.id}/status`).set('X-CSRF-Token', csrf)
      .send({ status: 'suspended', reason: 'Fin de prueba' }).expect(200);
    await profesional.get('/api/v1/auth/me').expect(401);
    await segundaProfesional.agente.get('/api/v1/patients').expect(200);
    expect((await admin.get('/api/v1/admin/accounts').query({ clinicId: clinicaId, q: 'Profesional Uno', status: 'suspended' })
      .expect(200)).body.meta.total).toBe(1);
    await admin.patch(`/api/v1/admin/accounts/${cuenta.id}/status`).set('X-CSRF-Token', csrf)
      .send({ status: 'active', reason: 'Verificar reactivación' }).expect(200);
    await profesional.get('/api/v1/auth/me').expect(401);
    const auditoria = await admin.get(`${rutaClinica}/audit-events`).expect(200);
    expect(auditoria.body.data.map((evento: { accion: string }) => evento.accion)).toEqual(expect.arrayContaining([
      'clinic.created', 'invitation.created', 'invitation.accepted', 'license.issued', 'account.suspended', 'account.active',
    ]));
  });
});
