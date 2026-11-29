import { Router } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import { esquemaCobertura, esquemaListado, esquemaMovimiento, esquemaPaciente } from './cobranzas.esquemas.js';
import { consultarSaldo, listarCoberturas, listarMovimientos, registrarCobertura, registrarMovimiento } from './cobranzas.servicio.js';

export function crearRutasCobranzas() {
  const rutas = Router({ mergeParams: true });
  rutas.get('/coverages', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    respuesta.json(await listarCoberturas({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, page, pageSize));
  });
  rutas.post('/coverages', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    respuesta.status(201).json(await registrarCobertura({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, esquemaCobertura.parse(peticion.body)));
  });
  rutas.get('/billing/balance', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    respuesta.json(await consultarSaldo({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }));
  });
  rutas.get('/billing/movements', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    respuesta.json(await listarMovimientos({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, page, pageSize));
  });
  rutas.post('/billing/movements', async (peticion, respuesta) => {
    const { patientId: pacienteId } = esquemaPaciente.parse(peticion.params);
    respuesta.status(201).json(await registrarMovimiento({ pacienteId, consultorioId: obtenerConsultorioProfesional(respuesta) }, peticion.session.usuarioId!, esquemaMovimiento.parse(peticion.body)));
  });
  return rutas;
}
