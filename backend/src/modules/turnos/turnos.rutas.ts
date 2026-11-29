import { Router } from 'express';
import { controladorTurnos } from './turnos.controlador.js';
import { crearLimiteConfirmaciones, crearLimiteDisponibilidad, crearLimiteReenvios, crearLimiteSolicitudes } from '../../shared/middlewares/limites.js';

export function crearRutasTurnos() {
  const rutas = Router();
  rutas.get('/availability', crearLimiteDisponibilidad(), controladorTurnos.disponibilidad);
  rutas.post('/appointment-requests', crearLimiteSolicitudes(), controladorTurnos.solicitar);
  rutas.post('/appointment-requests/confirm-email', crearLimiteConfirmaciones(), controladorTurnos.confirmarCorreo);
  rutas.post('/appointment-requests/resend-confirmation', crearLimiteReenvios(), controladorTurnos.reenviarConfirmacion);
  rutas.post('/appointments', controladorTurnos.crearInterno);
  rutas.get('/appointments', controladorTurnos.listar);
  rutas.get('/appointments/:appointmentId', controladorTurnos.obtener);
  rutas.patch('/appointments/:appointmentId', controladorTurnos.cambiar);
  return rutas;
}
