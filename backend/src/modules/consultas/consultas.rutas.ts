import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import { esquemaConsulta, esquemaHistorial, esquemaIdPaciente } from './consultas.esquemas.js';
import { listarHistorial, registrarConsulta } from './consultas.servicio.js';

export function crearRutasConsultas() {
  const rutas = Router({ mergeParams: true });
  rutas.get('/', async (peticion, respuesta) => {
    const { patientId } = esquemaIdPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaHistorial.parse(peticion.query);
    respuesta.json(await listarHistorial(obtenerConsultorioProfesional(respuesta), patientId, page, pageSize));
  });
  rutas.post('/', async (peticion, respuesta) => {
    const { patientId } = esquemaIdPaciente.parse(peticion.params);
    respuesta.status(201).json(await registrarConsulta(obtenerConsultorioProfesional(respuesta), patientId, esquemaConsulta.parse(peticion.body)));
  });
  return rutas;
}
