import type { RequestHandler } from 'express';
import { ErrorAplicacion } from '../../shared/errors/error-aplicacion.js';
import { AutenticacionRepositorio } from './autenticacion.repositorio.js';
import { AutenticacionServicio } from './autenticacion.servicio.js';
import { secretoTotpAdministrador } from './totp-administrador.js';

const servicio = new AutenticacionServicio(new AutenticacionRepositorio());

function errorSinSesion() {
  return new ErrorAplicacion(401, 'UNAUTHENTICATED', 'Iniciá sesión para continuar.');
}

export const exigirAutenticacion: RequestHandler = (peticion, _respuesta, siguiente) => {
  const venceEn = peticion.session.venceEn ? Date.parse(peticion.session.venceEn) : NaN;
  if (!peticion.session.usuarioId || !Number.isFinite(venceEn) || Date.now() >= venceEn) {
    siguiente(errorSinSesion());
    return;
  }
  siguiente();
};

export const exigirRolProfesional: RequestHandler = async (peticion, respuesta, siguiente) => {
  const usuarioId = peticion.session.usuarioId;
  if (!usuarioId) throw errorSinSesion();

  const usuario = await servicio.obtenerUsuario(usuarioId, peticion.session.versionUsuario);
  if (usuario.rol !== 'professional') {
    throw new ErrorAplicacion(403, 'FORBIDDEN', 'No tenés permiso para realizar esta operación.');
  }
  respuesta.locals.consultorioId = usuario.consultorioId;
  siguiente();
};

export const exigirAdministrador: RequestHandler = async (peticion, _respuesta, siguiente) => {
  const usuarioId = peticion.session.usuarioId;
  if (!usuarioId) throw errorSinSesion();
  const usuario = await servicio.obtenerUsuario(usuarioId, peticion.session.versionUsuario);
  if (usuario.rol !== 'platform_admin' || !peticion.session.administradorVerificado || !secretoTotpAdministrador(usuario.correo)) {
    throw new ErrorAplicacion(403, 'FORBIDDEN', 'No tenés permiso para realizar esta operación.');
  }
  siguiente();
};
