import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import {
  esquemaCrearEpisodio, esquemaEditarEpisodio, esquemaEpisodio, esquemaListado,
  esquemaPaciente, esquemaVincularMedicion,
} from './gestacion.esquemas.js';
import { consultarCurva, consultarEpisodio, crearEpisodio, editarEpisodio, listarEpisodios, vincularMedicion } from './gestacion.servicio.js';

export function crearRutasGestacion() {
  const rutas = Router({ mergeParams: true });
  rutas.get('/', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    respuesta.json(await listarEpisodios({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, page, pageSize));
  });
  rutas.post('/', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    respuesta.status(201).json(await crearEpisodio({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) },
      esquemaCrearEpisodio.parse(peticion.body)));
  });
  rutas.get('/:gestationId', async (peticion, respuesta) => {
    const { patientId: pacienteId, gestationId } = esquemaEpisodio.parse(peticion.params);
    respuesta.json(await consultarEpisodio({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, gestationId));
  });
  rutas.patch('/:gestationId', async (peticion, respuesta) => {
    const { patientId: pacienteId, gestationId } = esquemaEpisodio.parse(peticion.params);
    respuesta.json(await editarEpisodio({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, gestationId,
      esquemaEditarEpisodio.parse(peticion.body)));
  });
  rutas.post('/:gestationId/measurements', async (peticion, respuesta) => {
    const { patientId: pacienteId, gestationId } = esquemaEpisodio.parse(peticion.params);
    const { measurementId } = esquemaVincularMedicion.parse(peticion.body);
    respuesta.status(201).json(await vincularMedicion({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, gestationId, measurementId));
  });
  rutas.get('/:gestationId/curve', async (peticion, respuesta) => {
    const { patientId: pacienteId, gestationId } = esquemaEpisodio.parse(peticion.params);
    respuesta.json(await consultarCurva({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, gestationId));
  });
  return rutas;
}
