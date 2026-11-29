import { Router } from 'express';
import { AutenticacionControlador } from './autenticacion.controlador.js';
import { AutenticacionRepositorio } from './autenticacion.repositorio.js';
import { AutenticacionServicio } from './autenticacion.servicio.js';
import { crearConfiguracionHttp, type OpcionesCookie } from '../../config/http.js';
import { crearLimiteLogin } from '../../shared/middlewares/limites.js';

export function crearRutasAutenticacion(opcionesCookie: OpcionesCookie = crearConfiguracionHttp().cookie): Router {
  const rutas = Router();
  const repositorio = new AutenticacionRepositorio();
  const servicio = new AutenticacionServicio(repositorio);
  const controlador = new AutenticacionControlador(servicio, opcionesCookie);

  rutas.get('/csrf', controlador.obtenerCsrf);
  rutas.post('/login', controlador.ingresar);
  rutas.get('/me', controlador.obtenerSesion);
  rutas.post('/logout', controlador.salir);

  return rutas;
}

export function crearRutasAutenticacionAdministrativa(opcionesCookie: OpcionesCookie): Router {
  const rutas = Router();
  const controlador = new AutenticacionControlador(
    new AutenticacionServicio(new AutenticacionRepositorio()), opcionesCookie,
  );
  rutas.post('/login', crearLimiteLogin(), controlador.ingresarAdministrador);
  return rutas;
}
