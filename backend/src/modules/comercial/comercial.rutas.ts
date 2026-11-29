import { Router, type Request } from 'express';
import { obtenerConsultorioProfesional } from '../../shared/consultorio.js';
import { ErrorAplicacion } from '../../shared/errors/error-aplicacion.js';
import { obtenerAccesoComercial, obtenerFacturacionAdministrativa } from './comercial.acceso.js';
import { crearPrecio, listarPlanes, listarPrecios, publicarPrecio } from './comercial.catalogo.js';
import {
  esquemaCambioLicencia, esquemaConsultorio, esquemaEmision, esquemaListado, esquemaPlan, esquemaPrecio, esquemaRecurso,
} from './comercial.esquemas.js';
import { cambiarLicencia, emitirLicencia, listarLicencias } from './comercial.licencias.js';

function obtenerActor(peticion: Request) {
  if (!peticion.session.usuarioId) throw new ErrorAplicacion(401, 'UNAUTHENTICATED', 'Iniciá sesión para continuar.');
  return peticion.session.usuarioId;
}

export function crearRutasComercialesAdmin() {
  const rutas = Router();
  rutas.get('/commercial-plans', async (_peticion, respuesta) => {
    respuesta.json(await listarPlanes());
  });
  rutas.get('/commercial-plans/:planId/prices', async (peticion, respuesta) => {
    const { planId } = esquemaPlan.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    respuesta.json(await listarPrecios(planId, page, pageSize));
  });
  rutas.post('/commercial-plans/:planId/prices', async (peticion, respuesta) => {
    const actor = obtenerActor(peticion);
    const { planId } = esquemaPlan.parse(peticion.params);
    respuesta.status(201).json(await crearPrecio(actor, planId, esquemaPrecio.parse(peticion.body)));
  });
  rutas.post('/prices/:id/publish', async (peticion, respuesta) => {
    const actor = obtenerActor(peticion);
    const { id } = esquemaRecurso.parse(peticion.params);
    respuesta.json(await publicarPrecio(actor, id));
  });
  rutas.get('/clinics/:clinicId/licenses', async (peticion, respuesta) => {
    const { clinicId } = esquemaConsultorio.parse(peticion.params);
    const { page, pageSize } = esquemaListado.parse(peticion.query);
    respuesta.json(await listarLicencias(clinicId, page, pageSize));
  });
  rutas.post('/clinics/:clinicId/licenses', async (peticion, respuesta) => {
    const actor = obtenerActor(peticion);
    const { clinicId } = esquemaConsultorio.parse(peticion.params);
    const resultado = await emitirLicencia(actor, clinicId, esquemaEmision.parse(peticion.body));
    respuesta.status(resultado.creada ? 201 : 200).json(resultado.licencia);
  });
  rutas.patch('/licenses/:id', async (peticion, respuesta) => {
    const actor = obtenerActor(peticion);
    const { id } = esquemaRecurso.parse(peticion.params);
    respuesta.json(await cambiarLicencia(actor, id, esquemaCambioLicencia.parse(peticion.body)));
  });
  rutas.get('/clinics/:clinicId/billing', async (peticion, respuesta) => {
    const { clinicId } = esquemaConsultorio.parse(peticion.params);
    respuesta.json(await obtenerFacturacionAdministrativa(clinicId));
  });
  return rutas;
}

export function crearRutasFacturacion() {
  const rutas = Router();
  rutas.get('/plans', async (_peticion, respuesta) => {
    respuesta.json(await listarPlanes());
  });
  rutas.get('/access', async (_peticion, respuesta) => {
    respuesta.json(await obtenerAccesoComercial(obtenerConsultorioProfesional(respuesta)));
  });
  return rutas;
}
