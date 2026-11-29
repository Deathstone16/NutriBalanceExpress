import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import { esquemaIdPaciente } from '../pacientes/pacientes.esquemas.js';
import {
  esquemaCrearAntecedente,
  esquemaEditarAntecedente,
  esquemaEditarHistoria,
  esquemaIdAntecedente,
  esquemaListadoFamiliar,
  esquemaIdNota, esquemaNota, esquemaIdObjetivo, esquemaCrearObjetivo, esquemaEditarObjetivo,
} from './historia-clinica.esquemas.js';
import { crearAntecedente, editarAntecedente, editarHistoria, listarFamilia, obtenerHistoria } from './historia-clinica.servicio.js';
import { comprobarPaciente, obtenerNota, guardarNota, listarObjetivos, crearObjetivo, editarObjetivo, exportarHistoria } from './historia-clinica.servicio.js';

export function crearRutasHistoriaClinica() {
  const rutas = Router({ mergeParams: true });

  // Express otherwise routes HEAD through GET, which would create an export audit event.
  rutas.head('/clinical-history/export', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    await comprobarPaciente({ id, consultorioId: obtenerConsultorioProfesional(respuesta) });
    respuesta.type('json').attachment(`clinical-history-${id}.json`).status(200).end();
  });
  rutas.get('/clinical-history/export', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const documento = await exportarHistoria({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, peticion.session.usuarioId!);
    respuesta.attachment(`clinical-history-${id}.json`).json(documento);
  });
  rutas.get('/consultations/:consultationId/private-note', async (peticion, respuesta) => {
    const { patientId: id, consultationId } = esquemaIdNota.parse(peticion.params);
    respuesta.json(await obtenerNota({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, consultationId));
  });
  rutas.patch('/consultations/:consultationId/private-note', async (peticion, respuesta) => {
    const { patientId: id, consultationId } = esquemaIdNota.parse(peticion.params);
    const { note } = esquemaNota.parse(peticion.body);
    respuesta.json(await guardarNota({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, consultationId, note));
  });
  rutas.get('/goals', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaListadoFamiliar.parse(peticion.query);
    respuesta.json(await listarObjetivos({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, page, pageSize));
  });
  rutas.post('/goals', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const { description } = esquemaCrearObjetivo.parse(peticion.body);
    respuesta.status(201).json(await crearObjetivo({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, description));
  });
  rutas.patch('/goals/:goalId', async (peticion, respuesta) => {
    const { patientId: id, goalId } = esquemaIdObjetivo.parse(peticion.params);
    respuesta.json(await editarObjetivo({ id, consultorioId: obtenerConsultorioProfesional(respuesta) }, goalId, esquemaEditarObjetivo.parse(peticion.body)));
  });

  rutas.get('/clinical-history', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.json(await obtenerHistoria({ id, consultorioId }));
  });

  rutas.patch('/clinical-history', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.json(await editarHistoria({ id, consultorioId }, esquemaEditarHistoria.parse(peticion.body)));
  });

  rutas.get('/family-history', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    const { page, pageSize } = esquemaListadoFamiliar.parse(peticion.query);
    respuesta.json(await listarFamilia({ id, consultorioId }, page, pageSize));
  });

  rutas.post('/family-history', async (peticion, respuesta) => {
    const { patientId: id } = esquemaIdPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.status(201).json(await crearAntecedente({ id, consultorioId }, esquemaCrearAntecedente.parse(peticion.body)));
  });

  rutas.patch('/family-history/:id', async (peticion, respuesta) => {
    const { patientId, id } = esquemaIdAntecedente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.json(await editarAntecedente(
      { id: patientId, consultorioId }, id, esquemaEditarAntecedente.parse(peticion.body),
    ));
  });

  return rutas;
}
