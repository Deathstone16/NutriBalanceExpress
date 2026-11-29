import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { exigirModuloHabilitado } from '../../src/modules/preferencias-consultorio/preferencias.servicio.js';

const clave = 'preferencias-segura-prueba';
const clinicas: string[] = [];
const cuentas: string[] = [];
const planes: string[] = [];
let hash: string;
let consultorioId: string;
let usuarioId: string;
let agente: ReturnType<typeof request.agent>;
let token: string;

async function sesion(clinicId: string) {
  const usuario = await baseDatos.usuario.create({ data: {
    correo: `preferencias-${randomUUID()}@nutri.test`, nombreVisible: 'Profesional', claveHash: hash, consultorioId: clinicId,
  } });
  cuentas.push(usuario.id);
  const cliente = request.agent(crearAplicacion());
  const csrf = await cliente.get('/api/v1/auth/csrf').expect(200);
  const login = await cliente.post('/api/v1/auth/login').set('X-CSRF-Token', csrf.body.csrfToken)
    .send({ email: usuario.correo, password: clave }).expect(200);
  return { cliente, csrf: login.body.csrfToken as string, id: usuario.id };
}
async function crearConsultorio() {
  const registro = await baseDatos.consultorio.create({ data: { nombre: 'Configuración de prueba' } });
  clinicas.push(registro.id);
  return registro.id;
}
const editar = (ruta: string, datos: object) => agente.patch(`/api/v1${ruta}`).set('X-CSRF-Token', token).send(datos);

describe('preferencias del consultorio y perfil individual', () => {
  beforeAll(async () => { validarUrlPruebas(process.env.DATABASE_URL); hash = await argon2.hash(clave); });
  beforeEach(async () => {
    consultorioId = await crearConsultorio();
    const resultado = await sesion(consultorioId);
    agente = resultado.cliente; token = resultado.csrf; usuarioId = resultado.id;
  });
  afterEach(async () => {
    await baseDatos.perfilProfesional.deleteMany({ where: { usuarioId: { in: cuentas } } });
    await baseDatos.preferenciaModulo.deleteMany({ where: { consultorioId: { in: clinicas } } });
    await baseDatos.configuracionConsultorio.deleteMany({ where: { consultorioId: { in: clinicas } } });
    await baseDatos.licencia.deleteMany({ where: { consultorioId: { in: clinicas } } });
    await baseDatos.usuario.deleteMany({ where: { id: { in: cuentas.splice(0) } } });
    await baseDatos.consultorio.deleteMany({ where: { id: { in: clinicas.splice(0) } } });
    await baseDatos.planComercial.deleteMany({ where: { id: { in: planes.splice(0) } } });
  });
  afterAll(cerrarConexiones);

  it('persiste franjas, rechaza solapamientos y no sobrescribe una versión obsoleta', async () => {
    const inicial = await agente.get('/api/v1/clinic/settings').expect(200);
    expect(inicial.body).toMatchObject({ version: 0, defaultDurationMinutes: 30 });
    const { clinicId: _id, updatedAt: _fecha, ...datos } = inicial.body;
    datos.name = 'Nueva sede';
    datos.weeklySlots = [{ day: 1, start: '09:00', end: '12:00' }, { day: 1, start: '14:00', end: '17:00' }];
    await editar('/clinic/settings', datos).expect(200);
    await editar('/clinic/settings', datos).expect(409);
    await editar('/clinic/settings', { ...datos, version: 1, name: 'No guardar', weeklySlots: [
      { day: 1, start: '09:00', end: '12:00' }, { day: 1, start: '11:00', end: '13:00' },
    ] }).expect(400);
    const segunda = await sesion(consultorioId);
    const lectura = await segunda.cliente.get('/api/v1/clinic/settings').expect(200);
    expect(lectura.body).toMatchObject({ name: 'Nueva sede', version: 1, weeklySlots: datos.weeklySlots });
    const ajena = await sesion(await crearConsultorio());
    expect((await ajena.cliente.get('/api/v1/clinic/settings').expect(200)).body).toMatchObject({ version: 0, name: 'Configuración de prueba' });
  });

  it('mantiene los perfiles individuales y rechaza identificadores de otro usuario', async () => {
    const perfil = { version: 0, displayName: 'Ana', specialty: 'Nutrición', registrations: ['MP 123'] };
    await editar('/professional/profile', { ...perfil, userId: randomUUID() }).expect(400);
    await editar('/professional/profile', perfil).expect(200);
    await editar('/professional/profile', perfil).expect(409);
    expect((await agente.get('/api/v1/professional/profile').expect(200)).body).toMatchObject({ ...perfil, version: 1, photoUrl: null });
    const segunda = await sesion(consultorioId);
    expect((await segunda.cliente.get('/api/v1/professional/profile').expect(200)).body).toMatchObject({ displayName: 'Profesional', registrations: [], version: 0 });
    expect(await baseDatos.perfilProfesional.count({ where: { usuarioId } })).toBe(1);
  });

  it('interseca preferencias y snapshot de licencia sin cambiar el derecho contratado', async () => {
    const plan = await baseDatos.planComercial.create({ data: { codigo: `prueba-${randomUUID()}`, nombre: 'Plan prueba', modulos: ['gestacion'] } });
    planes.push(plan.id);
    const licencia = await baseDatos.licencia.create({ data: {
      consultorioId, planId: plan.id, modulos: ['gestacion'], inicio: new Date(Date.now() - 10000),
      claveIdempotencia: randomUUID(), huellaSolicitud: 'test',
    } });
    const estado = await agente.get('/api/v1/clinic/modules').expect(200);
    expect(estado.body.data).toContainEqual({ module: 'bioimpedance', enabled: true, granted: false, effective: false, reason: 'plan_restriction' });
    await editar('/clinic/modules', { version: 0, modules: { gestation: false } }).expect(200);
    await expect(exigirModuloHabilitado(consultorioId, 'gestation')).rejects.toMatchObject({ codigo: 'MODULE_UNAVAILABLE' });
    await editar('/clinic/modules', { version: 1, modules: { gestation: true } }).expect(200);
    await expect(exigirModuloHabilitado(consultorioId, 'gestation')).resolves.toBeUndefined();
    expect((await baseDatos.licencia.findUniqueOrThrow({ where: { id: licencia.id } })).modulos).toEqual(['gestacion']);
  });
});
