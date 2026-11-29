import { randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import type { Session } from 'express-session';
import { z } from 'zod';
import { DURACION_SESION_AUTENTICADA_MS, NOMBRE_COOKIE_SESION } from '../../config/sesion.js';
import type { OpcionesCookie } from '../../config/http.js';
import { asegurarTokenCsrf } from './autenticacion.csrf.js';
import { AutenticacionServicio } from './autenticacion.servicio.js';
import { ErrorAplicacion } from '../../shared/errors/error-aplicacion.js';

const esquemaIngreso = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  password: z.string().min(1).max(128),
}).strict();
const esquemaIngresoAdmin = esquemaIngreso.extend({ code: z.string().regex(/^\d{6}$/) });
const DURACION_SESION_ADMIN_MS = 15 * 60_000;

function guardarSesion(sesion: Session): Promise<void> {
  return new Promise((resolver, rechazar) => sesion.save(error => error ? rechazar(error) : resolver()));
}

function regenerarSesion(sesion: Session): Promise<void> {
  return new Promise((resolver, rechazar) => sesion.regenerate(error => error ? rechazar(error) : resolver()));
}

function destruirSesion(sesion: Session): Promise<void> {
  return new Promise((resolver, rechazar) => sesion.destroy(error => error ? rechazar(error) : resolver()));
}

export class AutenticacionControlador {
  constructor(private readonly servicio: AutenticacionServicio, private readonly opcionesCookie: OpcionesCookie) {}

  obtenerCsrf: RequestHandler = async (peticion, respuesta) => {
    const vencimiento = peticion.session.venceEn ? Date.parse(peticion.session.venceEn) : NaN;
    if (peticion.session.venceEn && (!Number.isFinite(vencimiento) || Date.now() >= vencimiento)) {
      await regenerarSesion(peticion.session);
    }
    const csrfToken = asegurarTokenCsrf(peticion);
    await guardarSesion(peticion.session);
    respuesta.status(200).json({ csrfToken });
  };

  ingresar: RequestHandler = async (peticion, respuesta) => {
    const { email: correo, password: clave } = esquemaIngreso.parse(peticion.body);
    const usuario = await this.servicio.verificarCredenciales(correo, clave);
    if (usuario.rol === 'platform_admin') {
      throw new ErrorAplicacion(401, 'INVALID_CREDENTIALS', 'Credenciales incorrectas.');
    }
    respuesta.json(await this.iniciarSesion(peticion, usuario, false));
  };

  ingresarAdministrador: RequestHandler = async (peticion, respuesta) => {
    const { email, password, code } = esquemaIngresoAdmin.parse(peticion.body);
    const usuario = await this.servicio.verificarAdministrador(email, password, code);
    respuesta.json(await this.iniciarSesion(peticion, usuario, true));
  };

  private async iniciarSesion(
    peticion: Parameters<RequestHandler>[0],
    usuario: Awaited<ReturnType<AutenticacionServicio['verificarCredenciales']>>,
    administrador: boolean,
  ) {
    await regenerarSesion(peticion.session);
    peticion.session.usuarioId = usuario.id;
    peticion.session.versionUsuario = usuario.versionSesion;
    if (administrador) peticion.session.administradorVerificado = true;
    peticion.session.tokenCsrf = randomBytes(32).toString('base64url');
    const vencimiento = new Date(Date.now() + (administrador ? DURACION_SESION_ADMIN_MS : DURACION_SESION_AUTENTICADA_MS));
    peticion.session.venceEn = vencimiento.toISOString();
    peticion.session.cookie.expires = vencimiento;
    await guardarSesion(peticion.session);

    return {
      user: { id: usuario.id, email: usuario.correo, displayName: usuario.nombreVisible, role: usuario.rol },
      csrfToken: peticion.session.tokenCsrf,
      expiresAt: peticion.session.venceEn,
    };
  }

  obtenerSesion: RequestHandler = async (peticion, respuesta) => {
    const usuario = await this.servicio.obtenerUsuario(peticion.session.usuarioId!, peticion.session.versionUsuario);
    const faltabaToken = !peticion.session.tokenCsrf;
    const csrfToken = asegurarTokenCsrf(peticion);
    if (faltabaToken) await guardarSesion(peticion.session);
    respuesta.status(200).json({
      user: { id: usuario.id, email: usuario.correo, displayName: usuario.nombreVisible, role: usuario.rol },
      csrfToken,
      expiresAt: peticion.session.venceEn,
    });
  };

  salir: RequestHandler = async (peticion, respuesta) => {
    await destruirSesion(peticion.session);
    respuesta.clearCookie(NOMBRE_COOKIE_SESION, this.opcionesCookie);
    respuesta.sendStatus(204);
  };
}
