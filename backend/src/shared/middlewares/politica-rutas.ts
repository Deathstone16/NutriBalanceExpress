import type { Request, RequestHandler } from 'express';
import { verificarCsrf } from '../../modules/autenticacion/autenticacion.csrf.js';
import { exigirAdministrador, exigirAutenticacion, exigirRolProfesional } from '../../modules/autenticacion/autenticacion.middleware.js';
import { obtenerPermisosComerciales } from '../../modules/comercial/comercial.acceso.js';
import { CONSULTORIO_INICIAL_ID, obtenerConsultorioProfesional } from '../consultorio.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../errors/error-aplicacion.js';

type AccesoRuta = 'publica' | 'sesion-propia' | 'profesional' | 'facturacion' | 'administrador';

interface PoliticaRuta {
  metodo: 'GET' | 'POST' | 'PATCH';
  patron: RegExp;
  acceso: AccesoRuta;
}

// Las rutas de Express admiten mayúsculas y una barra final por defecto.
const politicas: readonly PoliticaRuta[] = [
  { metodo: 'GET', patron: /^\/auth\/csrf\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/auth\/login\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/admin\/auth\/login\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/auth\/invitations\/accept\/?$/i, acceso: 'publica' },
  { metodo: 'GET', patron: /^\/auth\/me\/?$/i, acceso: 'sesion-propia' },
  { metodo: 'POST', patron: /^\/auth\/logout\/?$/i, acceso: 'sesion-propia' },
  { metodo: 'GET', patron: /^\/availability\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/appointment-requests\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/appointment-requests\/confirm-email\/?$/i, acceso: 'publica' },
  { metodo: 'POST', patron: /^\/appointment-requests\/resend-confirmation\/?$/i, acceso: 'publica' },
  { metodo: 'GET', patron: /^\/patients\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/active-status\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/consultations\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/consultations\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/clinical-history\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/clinical-history\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/family-history\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/family-history\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/family-history\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/measurements\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/measurements\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/measurements\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/measurement-trends\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/clinical-history\/export\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/consultations\/[^/]+\/private-note\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/consultations\/[^/]+\/private-note\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/goals\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/goals\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/goals\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/gestations(?:\/[^/]+(?:\/curve)?)?\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/gestations(?:\/[^/]+\/measurements)?\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/gestations\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/(?:coverages|billing\/(?:movements|balance))\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/patients\/[^/]+\/(?:coverages|billing\/movements)\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/patients\/[^/]+\/measurement-interpretation\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/patients\/[^/]+\/measurement-interpretation\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/clinical-metrics\/measurement-activity\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/(?:clinic\/(?:settings|modules)|professional\/profile)\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/(?:clinic\/(?:settings|modules)|professional\/profile)\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/appointments\/?$/i, acceso: 'profesional' },
  { metodo: 'POST', patron: /^\/appointments\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/appointments\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'PATCH', patron: /^\/appointments\/[^/]+\/?$/i, acceso: 'profesional' },
  { metodo: 'GET', patron: /^\/billing\/(access|plans)\/?$/i, acceso: 'facturacion' },
  { metodo: 'GET', patron: /^\/admin\/(clinics|accounts|commercial-plans)\/?$/i, acceso: 'administrador' },
  { metodo: 'POST', patron: /^\/admin\/clinics\/?$/i, acceso: 'administrador' },
  { metodo: 'GET', patron: /^\/admin\/clinics\/[^/]+\/?$/i, acceso: 'administrador' },
  { metodo: 'GET', patron: /^\/admin\/clinics\/[^/]+\/(invitations|audit-events|licenses|billing)\/?$/i, acceso: 'administrador' },
  { metodo: 'POST', patron: /^\/admin\/clinics\/[^/]+\/(invitations|licenses)\/?$/i, acceso: 'administrador' },
  { metodo: 'PATCH', patron: /^\/admin\/(clinics|accounts)\/[^/]+\/status\/?$/i, acceso: 'administrador' },
  { metodo: 'POST', patron: /^\/admin\/invitations\/[^/]+\/(resend|revoke)\/?$/i, acceso: 'administrador' },
  { metodo: 'GET', patron: /^\/admin\/commercial-plans\/[^/]+\/prices\/?$/i, acceso: 'administrador' },
  { metodo: 'POST', patron: /^\/admin\/commercial-plans\/[^/]+\/prices\/?$/i, acceso: 'administrador' },
  { metodo: 'POST', patron: /^\/admin\/prices\/[^/]+\/publish\/?$/i, acceso: 'administrador' },
  { metodo: 'PATCH', patron: /^\/admin\/licenses\/[^/]+\/?$/i, acceso: 'administrador' },
];

export function clasificarRuta(metodo: string, ruta: string): PoliticaRuta | undefined {
  const metodoRuta = metodo === 'HEAD' ? 'GET' : metodo;
  return politicas.find(politica => politica.metodo === metodoRuta && politica.patron.test(ruta));
}

type LocalesPolitica = { accesoRuta?: AccesoRuta };
type MiddlewarePolitica = RequestHandler<Record<string, string>, unknown, unknown, Request['query'], LocalesPolitica>;

export const clasificarOperacion: MiddlewarePolitica = (peticion, respuesta, siguiente) => {
  const politica = clasificarRuta(peticion.method, peticion.path);
  if (!politica) {
    siguiente(recursoNoEncontrado());
    return;
  }
  respuesta.locals.accesoRuta = politica.acceso;
  siguiente();
};

const exigirSesionSegunAcceso: MiddlewarePolitica = (peticion, respuesta, siguiente) => {
  const acceso = respuesta.locals.accesoRuta;
  if (!acceso) {
    siguiente(recursoNoEncontrado());
    return;
  }
  if (acceso === 'publica') return siguiente();
  return exigirAutenticacion(peticion, respuesta, siguiente);
};

const exigirRolSegunAcceso: MiddlewarePolitica = (peticion, respuesta, siguiente) => {
  if (respuesta.locals.accesoRuta === 'administrador') return exigirAdministrador(peticion, respuesta, siguiente);
  if (respuesta.locals.accesoRuta === 'profesional' || respuesta.locals.accesoRuta === 'facturacion') {
    return exigirRolProfesional(peticion, respuesta, siguiente);
  }
  siguiente();
};

const exigirDerechoComercial: RequestHandler = async (peticion, respuesta, siguiente) => {
  const ruta = peticion.path.toLowerCase().replace(/\/$/, '');
  const agendaPublica = ruta === '/availability' || ruta === '/appointment-requests' || ruta.startsWith('/appointment-requests/');
  const esProfesional = respuesta.locals.accesoRuta === 'profesional';
  if (esProfesional || agendaPublica) {
    const id = esProfesional ? obtenerConsultorioProfesional(respuesta) : CONSULTORIO_INICIAL_ID;
    const { status } = await obtenerPermisosComerciales(id);
    if (status === 'suspended') throw new ErrorAplicacion(403, 'CLINIC_SUSPENDED', 'El consultorio está suspendido.');
    const lecturaProfesional = esProfesional && ['GET', 'HEAD'].includes(peticion.method);
    const solicitudExistente = agendaPublica && ruta.startsWith('/appointment-requests/');
    if (!solicitudExistente && (status === 'pending' || (status === 'read_only' && !lecturaProfesional))) {
      throw new ErrorAplicacion(403, 'COMMERCIAL_ACCESS_REQUIRED', 'El consultorio requiere acceso comercial vigente.');
    }
  }
  siguiente();
};

export const autorizarOperacion = [exigirSesionSegunAcceso, verificarCsrf, exigirRolSegunAcceso, exigirDerechoComercial];
