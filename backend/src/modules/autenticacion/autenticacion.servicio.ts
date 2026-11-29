import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { ErrorAplicacion } from '../../shared/errors/error-aplicacion.js';
import { AutenticacionRepositorio } from './autenticacion.repositorio.js';
import { secretoTotpAdministrador, verificarTotp } from './totp-administrador.js';

// La verificación contra un resumen real mantiene un costo similar si el correo no existe.
const resumenClaveFicticio = argon2.hash(randomBytes(32), { type: argon2.argon2id });

export class AutenticacionServicio {
  constructor(private readonly repositorio: AutenticacionRepositorio) {}

  async verificarCredenciales(correo: string, clave: string) {
    const usuario = await this.repositorio.buscarPorCorreo(correo);
    const resumenClave = usuario?.claveHash ?? await resumenClaveFicticio;
    let claveValida = false;
    try {
      claveValida = await argon2.verify(resumenClave, clave);
    } catch {
      // Un resumen corrupto tampoco debe filtrar información del usuario.
    }
    if (!usuario || !claveValida || usuario.suspendidoEn) {
      throw new ErrorAplicacion(401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas.');
    }
    return usuario;
  }

  async verificarAdministrador(correo: string, clave: string, codigo: string) {
    const usuario = await this.verificarCredenciales(correo, clave);
    const secreto = secretoTotpAdministrador(usuario.correo);
    const paso = secreto === null ? null : verificarTotp(secreto, codigo);
    if (usuario.rol !== 'platform_admin' || paso === null
      || !await this.repositorio.consumirTotp(usuario.id, usuario.versionSesion, paso)) {
      throw new ErrorAplicacion(401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas.');
    }
    return usuario;
  }

  async obtenerUsuario(id: string, versionSesion = 0) {
    const usuario = await this.repositorio.buscarPorId(id);
    if (!usuario || usuario.suspendidoEn || usuario.versionSesion !== versionSesion) {
      throw new ErrorAplicacion(401, 'UNAUTHENTICATED', 'Iniciá sesión para continuar.');
    }
    return usuario;
  }
}
