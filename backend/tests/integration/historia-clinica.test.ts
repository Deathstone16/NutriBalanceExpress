import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { CONSULTORIO_INICIAL_ID } from '../../src/shared/consultorio.js';

const correo = 'historia-clinica@nutri.test';
const clave = 'clave-integracion-historia';
const idsPacientes: string[] = [];
const consultorioAjeno = randomUUID();

async function iniciarSesion() {
  const agente = request.agent(crearAplicacion());
  const csrf = await agente.get('/api/v1/auth/csrf').expect(200);
  const ingreso = await agente.post('/api/v1/auth/login')
    .set('X-CSRF-Token', csrf.body.csrfToken)
    .send({ email: correo, password: clave })
    .expect(200);
  return { agente, token: ingreso.body.csrfToken as string };
}

async function crearFicha(consultorioId = CONSULTORIO_INICIAL_ID) {
  const { id } = await baseDatos.paciente.create({ data: {
    consultorioId,
    nombre: 'Ana',
    apellido: 'Prueba',
    telefono: '+5493624000000',
    antecedentes: 'Antecedentes históricos',
    alergias: 'Alergia histórica',
    medicacion: 'Medicación histórica',
  } });
  idsPacientes.push(id);
  return `/api/v1/patients/${id}`;
}

describe('anamnesis y antecedentes familiares', () => {
  beforeAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    const claveHash = await argon2.hash(clave);
    await baseDatos.usuario.upsert({
      where: { correo },
      create: { correo, nombreVisible: 'Profesional de prueba', claveHash, consultorioId: CONSULTORIO_INICIAL_ID },
      update: { claveHash },
    });
    await baseDatos.consultorio.create({ data: { id: consultorioAjeno, nombre: 'Consultorio ajeno' } });
  });

  afterAll(async () => {
    validarUrlPruebas(process.env.DATABASE_URL);
    await baseDatos.antecedenteFamiliar.deleteMany({ where: { pacienteId: { in: idsPacientes } } });
    await baseDatos.paciente.deleteMany({ where: { id: { in: idsPacientes } } });
    await baseDatos.consultorio.deleteMany({ where: { id: consultorioAjeno } });
    await baseDatos.usuario.deleteMany({ where: { correo } });
    await cerrarConexiones();
  });

  it('recupera la historia anterior, conserva la fuente de los datos históricos y admite borrar campos', async () => {
    const ficha = await crearFicha();
    const historia = `${ficha}/clinical-history`;
    const { agente, token } = await iniciarSesion();
    const anterior = await agente.get(historia).expect('Cache-Control', 'no-store').expect(200);
    expect(anterior.body).toEqual({
      patientId: ficha.split('/').at(-1),
      background: 'Antecedentes históricos',
      allergies: 'Alergia histórica',
      medication: 'Medicación histórica',
      nutritionalDiagnosis: null,
      pathologies: null,
      intolerances: null,
      foodRecall24h: null,
      version: 1,
    });

    const campos = {
      nutritionalDiagnosis: 'Diagnóstico',
      pathologies: 'Patologías',
      intolerances: 'Intolerancias',
      foodRecall24h: 'Desayuno, almuerzo, merienda y cena',
      medication: 'Medicación actualizada',
    };
    const guardar = await agente.patch(historia).set('X-CSRF-Token', token)
      .send({ ...campos, version: anterior.body.version }).expect(200);
    expect(guardar.body).toEqual({ ...anterior.body, ...campos, version: 2 });
    expect((await agente.get(historia).expect(200)).body).toEqual(guardar.body);
    expect((await agente.get(ficha).expect(200)).body.medication).toBe(campos.medication);

    await agente.patch(ficha).set('X-CSRF-Token', token).send({ allergies: 'Nueva alergia' }).expect(200);
    const desdeFicha = await agente.get(historia).expect(200);
    expect(desdeFicha.body).toMatchObject({ allergies: 'Nueva alergia', version: 3 });
    const borrado = await agente.patch(historia).set('X-CSRF-Token', token)
      .send({ version: desdeFicha.body.version, foodRecall24h: '   ', nutritionalDiagnosis: null }).expect(200);
    expect(borrado.body).toMatchObject({ foodRecall24h: null, nutritionalDiagnosis: null, pathologies: campos.pathologies });
  });

  it('aplica una sola edición concurrente y permite recuperar el conflicto con la versión actual', async () => {
    const historia = `${await crearFicha()}/clinical-history`;
    const { agente, token } = await iniciarSesion();
    const editar = (version: number, pathologies: string) =>
      agente.patch(historia).set('X-CSRF-Token', token).send({ version, pathologies });
    const resultados = await Promise.all([editar(1, 'Primera'), editar(1, 'Segunda')]);
    expect(resultados.map(resultado => resultado.status).sort()).toEqual([200, 409]);
    const conflicto = resultados.find(resultado => resultado.status === 409);
    expect(conflicto?.body.error.code).toBe('CLINICAL_HISTORY_CONFLICT');
    const vigente = (await agente.get(historia).expect(200)).body;
    expect(vigente).toEqual(resultados.find(resultado => resultado.status === 200)?.body);
    const reintento = await editar(vigente.version, 'Edición revisada').expect(200);
    expect(reintento.body).toMatchObject({ pathologies: 'Edición revisada', version: 3 });
    await agente.patch(historia).set('X-CSRF-Token', token).send({ version: 3 }).expect(400);
  });

  it('crea, corrige, pagina y archiva antecedentes familiares de la ficha', async () => {
    const familia = `${await crearFicha()}/family-history`;
    const otraFamilia = `${await crearFicha()}/family-history`;
    const { agente, token } = await iniciarSesion();
    const crear = (datos: object) => agente.post(familia).set('X-CSRF-Token', token).send(datos);
    const primer = await crear({ description: 'Antecedente uno', relationship: 'Madre' }).expect(201);
    const segundo = await crear({ description: 'Antecedente dos' }).expect(201);
    expect(segundo.body).toMatchObject({ description: 'Antecedente dos', relationship: null, archivedAt: null });
    const pagina = await agente.get(familia).query({ page: 1, pageSize: 1 }).expect(200);
    expect(pagina.body.data).toHaveLength(1);
    expect(pagina.body.meta).toEqual({ page: 1, pageSize: 1, total: 2, totalPages: 2 });
    const paginaSiguiente = await agente.get(familia).query({ page: 2, pageSize: 1 }).expect(200);
    expect(paginaSiguiente.body.data[0].id).not.toBe(pagina.body.data[0].id);

    const item = `${familia}/${primer.body.id}`;
    await agente.patch(`${otraFamilia}/${primer.body.id}`).set('X-CSRF-Token', token)
      .send({ description: 'Descripción ajena' }).expect(404);
    const corregido = await agente.patch(item).set('X-CSRF-Token', token)
      .send({ relationship: null, description: 'Corrección' }).expect(200);
    expect(corregido.body).toMatchObject({ id: primer.body.id, relationship: null, description: 'Corrección' });
    const archivo = await agente.patch(item).set('X-CSRF-Token', token).send({ archived: true }).expect(200);
    expect(archivo.body.archivedAt).toEqual(expect.any(String));
    const archivoRepetido = await agente.patch(item).set('X-CSRF-Token', token).send({ archived: true }).expect(200);
    expect(archivoRepetido.body).toEqual(archivo.body);
    await agente.patch(item).set('X-CSRF-Token', token).send({ description: 'Edición posterior' }).expect(404);
    const activos = await agente.get(familia).expect(200);
    expect(activos.body.data.map((registro: { id: string }) => registro.id)).toEqual([segundo.body.id]);
    expect(activos.body.meta.total).toBe(1);
  });

  it('exige sesión, CSRF y pertenencia al consultorio para la ficha y sus antecedentes', async () => {
    const ficha = await crearFicha();
    const ajena = await crearFicha(consultorioAjeno);
    const pacienteId = ajena.split('/').at(-1)!;
    const antecedente = await baseDatos.antecedenteFamiliar.create({ data: { pacienteId, descripcion: 'Antecedente ajeno' } });
    await request(crearAplicacion()).get(`${ficha}/clinical-history`).expect(401);

    const { agente, token } = await iniciarSesion();
    await agente.patch(`${ficha}/clinical-history`).send({ version: 1, medication: 'Sin CSRF' }).expect(403);
    await agente.get(`${ajena}/clinical-history`).expect(404);
    await agente.patch(`${ajena}/clinical-history`).set('X-CSRF-Token', token)
      .send({ version: 1, medication: 'Edición ajena' }).expect(404);
    await agente.get(`${ajena}/family-history`).expect(404);
    await agente.post(`${ajena}/family-history`).set('X-CSRF-Token', token)
      .send({ description: 'Alta ajena' }).expect(404);
    await agente.patch(`${ajena}/family-history/${antecedente.id}`).set('X-CSRF-Token', token)
      .send({ archived: true }).expect(404);
  });
});
