import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { listarObjetivosCompartidos } from '../../src/modules/historia-clinica/historia-clinica.servicio.js';

const actorId = randomUUID();
const consultorioId = randomUUID();
const consultorioAjeno = randomUUID();
const correo = `seguimiento-${actorId}@nutri.test`;
const clave = 'clave-integracion-seguimiento';
const aplicacion = crearAplicacion();
const pacientes: string[] = [];

async function iniciarSesion() {
  const agente = request.agent(aplicacion);
  const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
  const ingreso = await agente.post('/api/v1/auth/login')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .send({ email: correo, password: clave })
    .expect(200);
  return { agente, token: ingreso.body.csrfToken as string };
}

async function crearFicha(nombre: string, clinica = consultorioId) {
  const paciente = await baseDatos.paciente.create({
    data: { nombre, apellido: 'Prueba', telefono: '+5493624000000', consultorioId: clinica },
  });
  pacientes.push(paciente.id);
  const consulta = await baseDatos.consulta.create({
    data: {
      pacienteId: paciente.id,
      fecha: new Date('2025-05-10T00:00:00.000Z'),
      motivo: `Motivo ${nombre}`,
      objetivo: `Objetivo histórico ${nombre}`,
      observaciones: `Observación histórica ${nombre}`,
      indicaciones: `Indicaciones históricas ${nombre}`,
    },
  });
  const ruta = `/api/v1/patients/${paciente.id}`;
  return { id: paciente.id, consultaId: consulta.id, ruta, nota: `${ruta}/consultations/${consulta.id}/private-note` };
}

describe('notas privadas, objetivos y exportación clínica', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    await baseDatos.consultorio.createMany({
      data: [
        { id: consultorioId, nombre: 'Consultorio de seguimiento' },
        { id: consultorioAjeno, nombre: 'Consultorio ajeno' },
      ],
    });
    await baseDatos.usuario.create({
      data: { id: actorId, correo, claveHash: await argon2.hash(clave), nombreVisible: 'Profesional', consultorioId },
    });
  });

  afterAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    await baseDatos.eventoAuditoria.deleteMany({ where: { actorId } });
    const pacienteId = { in: pacientes };
    await baseDatos.objetivoSeguimiento.deleteMany({ where: { pacienteId } });
    await baseDatos.consulta.deleteMany({ where: { pacienteId } });
    await baseDatos.paciente.deleteMany({ where: { id: pacienteId } });
    await baseDatos.usuario.deleteMany({ where: { id: actorId } });
    await baseDatos.consultorio.deleteMany({ where: { id: { in: [consultorioId, consultorioAjeno] } } });
    await cerrarConexiones();
  });

  it('guarda una nota privada por consulta sin modificar las consultas históricas', async () => {
    const ficha = await crearFicha('Ana');
    const otra = await crearFicha('Laura');
    const ajena = await crearFicha('Julia', consultorioAjeno);
    const { agente, token } = await iniciarSesion();
    await request(aplicacion).get(ficha.nota).expect(401);
    await agente.get(ficha.nota).expect(200, { consultationId: ficha.consultaId, note: null, updatedAt: null });
    await agente.patch(ficha.nota).send({ note: 'Sin CSRF' }).expect(403);
    await agente.patch(ficha.nota).set('X-CSRF-Token', token).send({}).expect(400);
    const historial = await agente.get(`${ficha.ruta}/consultations`).expect(200);
    const nota = await agente.patch(ficha.nota).set('X-CSRF-Token', token)
      .send({ note: 'Texto privado' }).expect(200);
    expect(nota.body).toEqual({ consultationId: ficha.consultaId, note: 'Texto privado', updatedAt: expect.any(String) });
    await agente.get(ficha.nota).expect(200, nota.body);
    await agente.get(`${ficha.ruta}/consultations`).expect(200, historial.body);
    expect(historial.body.data[0]).toMatchObject({
      objective: 'Objetivo histórico Ana', observations: 'Observación histórica Ana', instructions: 'Indicaciones históricas Ana',
    });
    await agente.get(ajena.nota).expect(404);
    await agente.patch(ajena.nota).set('X-CSRF-Token', token).send({ note: 'Ajena' }).expect(404);
    await agente.get(`${otra.ruta}/consultations/${ficha.consultaId}/private-note`).expect(404);
    await agente.patch(ficha.nota).set('X-CSRF-Token', token).send({ note: null }).expect(200);
    expect((await agente.get(ficha.nota).expect(200)).body.note).toBeNull();
  });

  it('limita la proyección a objetivos activos compartidos del paciente del portal', async () => {
    const ficha = await crearFicha('Sofía');
    const otra = await crearFicha('Carla');
    const ajena = await crearFicha('Emma', consultorioAjeno);
    const { agente, token } = await iniciarSesion();
    const ruta = `${ficha.ruta}/goals`;
    const crear = (description: string, destino = ruta) => agente.post(destino)
      .set('X-CSRF-Token', token).send({ description });
    const editar = (id: string, datos: object, destino = ruta) => agente.patch(`${destino}/${id}`)
      .set('X-CSRF-Token', token).send(datos);
    await request(aplicacion).get(ruta).expect(401);
    await agente.post(ruta).send({ description: 'Sin CSRF' }).expect(403);
    await agente.post(ruta).set('X-CSRF-Token', token)
      .send({ description: 'Visibilidad inicial', visibility: 'shared' }).expect(400);
    const privado = (await crear('Objetivo privado').expect(201)).body;
    expect(privado).toMatchObject({ status: 'active', visibility: 'private' });
    const compartido = (await crear('Objetivo compartido').expect(201)).body;
    const archivado = (await crear('Objetivo archivado').expect(201)).body;
    const objetivoOtro = (await crear('Objetivo de otra ficha', `${otra.ruta}/goals`).expect(201)).body;
    await editar(objetivoOtro.id, { visibility: 'shared' }, `${otra.ruta}/goals`).expect(200);
    await editar(compartido.id, { visibility: 'shared', description: 'Objetivo publicado' }).expect(200);
    await editar(archivado.id, { visibility: 'shared' }).expect(200);
    const archivo = await editar(archivado.id, { status: 'archived' }).expect(200);
    expect(archivo.body).toMatchObject({ status: 'archived', archivedAt: expect.any(String) });
    expect((await editar(archivado.id, { status: 'archived' }).expect(200)).body).toEqual(archivo.body);
    await editar(archivado.id, { description: 'Edición de archivo' }).expect(404);
    await editar(compartido.id, { visibility: 'private' }, `${otra.ruta}/goals`).expect(404);
    await agente.get(`${ajena.ruta}/goals`).expect(404);
    await crear('Objetivo ajeno', `${ajena.ruta}/goals`).expect(404);
    await agente.patch(ficha.nota).set('X-CSRF-Token', token).send({ note: 'Nota privada del portal' }).expect(200);

    const listado = await agente.get(ruta).expect(200);
    expect(listado.body.data.map((objetivo: { id: string }) => objetivo.id))
      .toEqual(expect.arrayContaining([privado.id, compartido.id, archivado.id]));
    expect(listado.body.meta.total).toBe(3);
    const alcance = { id: ficha.id, consultorioId };
    await expect(listarObjetivosCompartidos(alcance)).resolves.toEqual([
      { id: compartido.id, description: 'Objetivo publicado' },
    ]);
    await expect(listarObjetivosCompartidos({ id: ficha.id, consultorioId: consultorioAjeno })).rejects.toMatchObject({ estadoHttp: 404 });
    await editar(compartido.id, { visibility: 'private' }).expect(200);
    await expect(listarObjetivosCompartidos(alcance)).resolves.toEqual([]);
  });

  it('descarga exclusivamente la ficha seleccionada y registra el actor de cada exportación', async () => {
    const ficha = await crearFicha('Melina');
    const otra = await crearFicha('Rocío');
    const ajena = await crearFicha('Sol', consultorioAjeno);
    const ruta = (paciente: typeof ficha) => `${paciente.ruta}/clinical-history/export`;
    const { agente, token } = await iniciarSesion();
    await agente.patch(ficha.nota).set('X-CSRF-Token', token).send({ note: 'Nota de Melina' }).expect(200);
    await agente.patch(`${ficha.ruta}/clinical-history`).set('X-CSRF-Token', token)
      .send({ version: 1, nutritionalDiagnosis: 'Diagnóstico de prueba' }).expect(200);
    const antes = await baseDatos.eventoAuditoria.count({ where: { actorId } });
    await request(aplicacion).get(ruta(ficha)).expect(401);
    await agente.get(ruta(ajena)).expect(404);
    await agente.head(ruta(ajena)).expect(404);
    await agente.head(ruta(ficha)).expect('Content-Disposition', /attachment/).expect(200);
    expect(await baseDatos.eventoAuditoria.count({ where: { actorId } })).toBe(antes);

    const descargar = (paciente: typeof ficha) => agente.get(ruta(paciente))
      .expect('Content-Type', /application\/json/)
      .expect('Content-Disposition', new RegExp(`^attachment; filename="?clinical-history-${paciente.id}\\.json"?$`))
      .expect('Cache-Control', 'no-store')
      .expect(200);
    const primera = await descargar(ficha);
    expect(primera.body).toMatchObject({
      patient: { id: ficha.id, firstName: 'Melina' },
      generatedAt: expect.any(String),
      clinicalHistory: { nutritionalDiagnosis: 'Diagnóstico de prueba' },
    });
    expect(Number.isNaN(Date.parse(primera.body.generatedAt))).toBe(false);
    expect(primera.body.consultations).toEqual([expect.objectContaining({
      id: ficha.consultaId, reason: 'Motivo Melina', privateNote: 'Nota de Melina',
    })]);
    const segunda = await descargar(otra);
    expect(segunda.body.patient.id).toBe(otra.id);
    expect(segunda.body.consultations).toEqual([expect.objectContaining({ id: otra.consultaId })]);
    expect(segunda.text).not.toContain('Nota de Melina');

    const eventos = await baseDatos.eventoAuditoria.findMany({
      where: { actorId, accion: 'clinical_history.export' },
    });
    expect(eventos).toHaveLength(2);
    expect(eventos).toEqual(expect.arrayContaining([ficha.id, otra.id].map(recursoId =>
      expect.objectContaining({ actorId, consultorioId, recurso: 'patient', recursoId, detalles: null }),
    )));
  });
});
