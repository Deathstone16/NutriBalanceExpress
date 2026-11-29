import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import { esquemaConfiguracion, esquemaModulos, esquemaPerfil } from './preferencias.esquemas.js';
import { guardarConfiguracion, guardarModulos, guardarPerfil, obtenerConfiguracion, obtenerModulos, obtenerPerfil } from './preferencias.servicio.js';

export function crearRutasPreferenciasConsultorio() {
  const rutas = Router();
  rutas.get('/clinic/settings', async (_peticion, respuesta) => {
    respuesta.json(await obtenerConfiguracion(obtenerConsultorioProfesional(respuesta)));
  });
  rutas.patch('/clinic/settings', async (peticion, respuesta) => {
    respuesta.json(await guardarConfiguracion(obtenerConsultorioProfesional(respuesta), esquemaConfiguracion.parse(peticion.body)));
  });
  rutas.get('/clinic/modules', async (_peticion, respuesta) => {
    respuesta.json(await obtenerModulos(obtenerConsultorioProfesional(respuesta)));
  });
  rutas.patch('/clinic/modules', async (peticion, respuesta) => {
    respuesta.json(await guardarModulos(obtenerConsultorioProfesional(respuesta), esquemaModulos.parse(peticion.body)));
  });
  rutas.get('/professional/profile', async (peticion, respuesta) => {
    respuesta.json(await obtenerPerfil(obtenerConsultorioProfesional(respuesta), peticion.session.usuarioId!));
  });
  rutas.patch('/professional/profile', async (peticion, respuesta) => {
    respuesta.json(await guardarPerfil(obtenerConsultorioProfesional(respuesta), peticion.session.usuarioId!, esquemaPerfil.parse(peticion.body)));
  });
  return rutas;
}
