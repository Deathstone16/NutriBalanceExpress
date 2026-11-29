import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import {
  esquemaActividad, esquemaInterpretacion, esquemaCrearMedicion, esquemaEditarMedicion, esquemaListado, esquemaMedicion, esquemaPaciente, esquemaRango,
} from './mediciones.esquemas.js';
import { consultarActividadMediciones, consultarInterpretacion, guardarInterpretacion, consultarTendencias, editarMedicion, listarMediciones, registrarMedicion } from './mediciones.servicio.js';

export function crearRutasMediciones() {
  const rutas = Router({ mergeParams: true });
  rutas.get('/measurements', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.json(await listarMediciones({ pacienteId, consultorioId }, page, pageSize));
  });
  rutas.post('/measurements', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    const datos = esquemaCrearMedicion.parse(peticion.body);
    respuesta.status(201).json(await registrarMedicion({ pacienteId, consultorioId }, datos));
  });
  rutas.patch('/measurements/:measurementId', async (peticion, respuesta) => {
    const { patientId: pacienteId, measurementId } = esquemaMedicion.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    const datos = esquemaEditarMedicion.parse(peticion.body);
    respuesta.json(await editarMedicion({ pacienteId, consultorioId }, measurementId, datos));
  });
  rutas.get('/measurement-trends', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    const rango = esquemaRango.parse(peticion.query);
    respuesta.json(await consultarTendencias({ pacienteId, consultorioId }, rango));
  });
  rutas.get('/measurement-interpretation', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    respuesta.json(await consultarInterpretacion({ pacienteId, consultorioId }));
  });
  rutas.patch('/measurement-interpretation', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const consultorioId = obtenerConsultorioProfesional(respuesta);
    const datos = esquemaInterpretacion.parse(peticion.body);
    respuesta.json(await guardarInterpretacion({ pacienteId, consultorioId }, peticion.session.usuarioId!, datos));
  });
  return rutas;
}

export function crearRutasActividadMediciones() {
  const rutas = Router();
  rutas.get('/measurement-activity', async (peticion, respuesta) => {
    const { months } = esquemaActividad.parse(peticion.query);
    respuesta.json(await consultarActividadMediciones(obtenerConsultorioProfesional(respuesta), months));
  });
  return rutas;
}
