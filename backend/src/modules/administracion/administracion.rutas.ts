import { Router, type Request } from 'express';
import { createHash, randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { z } from 'zod';
import { baseDatos as db } from '../../database/cliente.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { entorno } from '../../config/entorno.js';
import { bloquearConsultorio } from '../../shared/consultorio.js';
import { crearTransporte, remitente } from '../../shared/correo/transporte.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearLimiteActivaciones } from '../../shared/middlewares/limites.js';
import { correo, texto, esquemaUuid, esquemaPaginacion, crearMetadatos } from '../../shared/validacion.js';

const invitacionSchema = z.object({ email: correo, displayName: texto(100) }).strict();
const estadoSchema = z.object({ status: z.enum(['active', 'suspended']), reason: texto(500) }).strict();
const paginacionSchema = esquemaPaginacion.strict();
const busquedaSchema = esquemaPaginacion.extend({
  q: z.string().trim().max(100).optional(), status: estadoSchema.shape.status.optional(),
}).strict();
const altaClinicaSchema = z.object({ name: texto(100), invitation: invitacionSchema.optional(), idempotencyKey: esquemaUuid }).strict();
const clinicaSelect = { id: true, nombre: true, accesoHeredado: true, suspendidoEn: true } as const;
const clinicaConConteo = { ...clinicaSelect, _count: { select: { usuarios: { where: { rol: 'professional' } } } } } as const;
const cuentaSelect = { id: true, correo: true, nombreVisible: true, rol: true, consultorioId: true, suspendidoEn: true, creadoEn: true } as const;
const invitacionSelect = { id: true, consultorioId: true, correo: true, nombre: true, venceEn: true, consumidaEn: true, revocadaEn: true, creadoEn: true } as const;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const tokenNuevo = () => randomBytes(32).toString('hex');
const caducidad = () => new Date(Date.now() + 48 * 60 * 60 * 1000);
const conflicto = () => new ErrorAplicacion(409, 'CONFLICT', 'El recurso ya existe o su estado cambió.');
const tokenInvalido = () => new ErrorAplicacion(400, 'INVALID_INVITATION', 'La invitación no es válida o venció.');
const colisionUnica = (error: unknown) => error && typeof error === 'object' && 'code' in error && error.code === 'P2002';
const actor = (req: Request) => esquemaUuid.parse(req.session.usuarioId);
const clinicId = (req: Request) => esquemaUuid.parse(req.params.clinicId);
const resourceId = (req: Request) => esquemaUuid.parse(req.params.id);
function pagina(query: unknown) {
  const p = paginacionSchema.parse(query);
  return { ...p, skip: (p.page - 1) * p.pageSize, take: p.pageSize };
}
function auditar(tx: Prisma.TransactionClient, actorId: string, consultorioId: string, accion: string, recurso: string, recursoId: string, motivo?: string) {
  return tx.eventoAuditoria.create({ data: { actorId, consultorioId, accion, recurso, recursoId, motivo } });
}
function filtroEstado(status?: 'active' | 'suspended') {
  if (status === 'active') return null;
  if (status === 'suspended') return { not: null };
  return undefined;
}
async function obtenerClinica(tx: Prisma.TransactionClient, id: string, activa = false) {
  const clinica = await tx.consultorio.findUnique({ where: { id } });
  if (!clinica) throw recursoNoEncontrado();
  if (activa && clinica.suspendidoEn) throw conflicto();
  return clinica;
}
async function emitir(tx: Prisma.TransactionClient, id: string, datos: z.infer<typeof invitacionSchema>, actorId: string, token: string) {
  await bloquearConsultorio(tx, id);
  await obtenerClinica(tx, id, true);
  if (await tx.usuario.findUnique({ where: { correo: datos.email }, select: { id: true } })) throw conflicto();
  if (await tx.invitacionProfesional.findUnique({ where: { correo: datos.email }, select: { id: true } })) throw conflicto();
  const invitacion = await tx.invitacionProfesional.create({ data: { consultorioId: id, correo: datos.email, nombre: datos.displayName, tokenHash: hash(token), venceEn: caducidad() }, select: invitacionSelect });
  await auditar(tx, actorId, id, 'invitation.created', 'invitation', invitacion.id);
  return invitacion;
}
async function enviar(email: string, token: string) {
  const enlace = new URL('/activar-cuenta', entorno.PUBLIC_WEB_ORIGIN ?? entorno.APP_ORIGIN);
  enlace.searchParams.set('token', token);
  try {
    await crearTransporte().enviar({ de: remitente(), para: email, asunto: 'Activá tu cuenta profesional', texto: `Activá tu cuenta: ${enlace.href}`, html: `<p>Activá tu cuenta profesional. El enlace vence en 48 horas.</p><p><a href="${enlace.href}">Activar cuenta</a></p>` });
    return 'sent';
  } catch {
    // La invitación persistida puede reenviarse sin exponer el token al administrador.
    return 'failed';
  }
}

async function recuperarAlta(datos: z.infer<typeof altaClinicaSchema>, huellaAlta: string) {
  const existente = await db.consultorio.findUnique({
    where: { operacionAltaId: datos.idempotencyKey }, select: { ...clinicaSelect, huellaAlta: true },
  });
  if (!existente) return null;
  const { huellaAlta: anterior, ...clinica } = existente;
  if (anterior !== huellaAlta) throw new ErrorAplicacion(409, 'IDEMPOTENCY_CONFLICT', 'La clave de operación ya se usó para otro consultorio.');
  const invitation = datos.invitation ? await db.invitacionProfesional.findUnique({
    where: { correo: datos.invitation.email, consultorioId: clinica.id }, select: invitacionSelect,
  }) : null;
  return { ...clinica, ...(invitation ? { invitation } : {}) };
}

async function crearClinica(datos: z.infer<typeof altaClinicaSchema>, actorId: string) {
  const huella = hash(JSON.stringify([datos.name, datos.invitation?.email, datos.invitation?.displayName]));
  const token = tokenNuevo();
  try {
    const data = await db.$transaction(async tx => {
      const clinica = await tx.consultorio.create({
        data: { nombre: datos.name, accesoHeredado: false, operacionAltaId: datos.idempotencyKey, huellaAlta: huella },
        select: clinicaSelect,
      });
      await auditar(tx, actorId, clinica.id, 'clinic.created', 'clinic', clinica.id);
      const invitation = datos.invitation ? await emitir(tx, clinica.id, datos.invitation, actorId, token) : undefined;
      return { ...clinica, invitation };
    });
    return { data, delivery: datos.invitation ? await enviar(datos.invitation.email, token) : undefined, creada: true };
  } catch (error) {
    if (!colisionUnica(error)) throw error;
    const data = await recuperarAlta(datos, huella);
    if (!data) throw error;
    return { data, creada: false };
  }
}

export function crearRutasAdministracion(): Router {
  const rutas = Router();
  rutas.get('/clinics', async (req, res) => {
    const { q, status, ...paginacion } = busquedaSchema.parse(req.query);
    const p = pagina(paginacion);
    const where: Prisma.ConsultorioWhereInput = {
      suspendidoEn: filtroEstado(status), nombre: q ? { contains: q, mode: 'insensitive' } : undefined,
    };
    const [data, total] = await db.$transaction([
      db.consultorio.findMany({ where, skip: p.skip, take: p.take, orderBy: [{ nombre: 'asc' }, { id: 'asc' }], select: clinicaConConteo }),
      db.consultorio.count({ where }),
    ], { isolationLevel: 'RepeatableRead' });
    res.json({ data, meta: crearMetadatos(p.page, p.pageSize, total) });
  });
  rutas.post('/clinics', async (req, res) => {
    const { data, delivery, creada } = await crearClinica(altaClinicaSchema.parse(req.body), actor(req));
    res.status(creada ? 201 : 200).json({ data, delivery });
  });
  rutas.get('/clinics/:clinicId', async (req, res) => {
    const data = await db.consultorio.findUnique({ where: { id: clinicId(req) }, select: clinicaConConteo });
    if (!data) throw recursoNoEncontrado();
    res.json({ data });
  });
  rutas.get('/clinics/:clinicId/invitations', async (req, res) => {
    const id = clinicId(req), p = pagina(req.query);
    await obtenerClinica(db, id);
    const where = { consultorioId: id };
    const [data, total] = await db.$transaction([db.invitacionProfesional.findMany({ where, select: invitacionSelect, orderBy: [{ creadoEn: 'desc' }, { id: 'asc' }], skip: p.skip, take: p.take }), db.invitacionProfesional.count({ where })]);
    res.json({ data, meta: crearMetadatos(p.page, p.pageSize, total) });
  });
  rutas.post('/clinics/:clinicId/invitations', async (req, res) => {
    const datos = invitacionSchema.parse(req.body), token = tokenNuevo();
    const data = await db.$transaction(tx => emitir(tx, clinicId(req), datos, actor(req), token));
    res.status(201).json({ data, delivery: await enviar(datos.email, token) });
  });
  for (const accion of ['resend', 'revoke'] as const) rutas.post(`/invitations/:id/${accion}`, async (req, res) => {
    z.object({}).strict().parse(req.body ?? {});
    const token = tokenNuevo(), id = resourceId(req);
    const data = await db.$transaction(async tx => {
      const actual = await tx.invitacionProfesional.findUnique({ where: { id } });
      if (!actual) throw recursoNoEncontrado();
      if (actual.consumidaEn || actual.revocadaEn) throw conflicto();
      await bloquearConsultorio(tx, actual.consultorioId);
      await obtenerClinica(tx, actual.consultorioId, accion === 'resend');
      const resultado = await tx.invitacionProfesional.updateMany({ where: { id, tokenHash: actual.tokenHash, consumidaEn: null, revocadaEn: null }, data: accion === 'resend' ? { tokenHash: hash(token), venceEn: caducidad() } : { revocadaEn: new Date() } });
      if (resultado.count !== 1) throw conflicto();
      await auditar(tx, actor(req), actual.consultorioId, `invitation.${accion === 'resend' ? 'resent' : 'revoked'}`, 'invitation', id);
      return tx.invitacionProfesional.findUniqueOrThrow({ where: { id }, select: invitacionSelect });
    });
    res.json({ data, delivery: accion === 'resend' ? await enviar(data.correo, token) : undefined });
  });
  rutas.get('/accounts', async (req, res) => {
    const { clinicId: id, q, status, ...query } = busquedaSchema.extend({ clinicId: esquemaUuid }).parse(req.query);
    const p = pagina(query);
    const where: Prisma.UsuarioWhereInput = { consultorioId: id, rol: 'professional', suspendidoEn: filtroEstado(status),
      OR: q ? [{ correo: { contains: q, mode: 'insensitive' } }, { nombreVisible: { contains: q, mode: 'insensitive' } }] : undefined };
    await obtenerClinica(db, id);
    const [data, total] = await db.$transaction([
      db.usuario.findMany({ where, select: cuentaSelect, orderBy: [{ nombreVisible: 'asc' }, { id: 'asc' }], skip: p.skip, take: p.take }),
      db.usuario.count({ where }),
    ], { isolationLevel: 'RepeatableRead' });
    res.json({ data, meta: crearMetadatos(p.page, p.pageSize, total) });
  });
  rutas.patch('/accounts/:id/status', async (req, res) => {
    const datos = estadoSchema.parse(req.body), id = resourceId(req);
    const data = await db.$transaction(async tx => {
      const actual = await tx.usuario.findUnique({ where: { id }, select: cuentaSelect });
      if (!actual || actual.rol !== 'professional') throw recursoNoEncontrado();
      const resultado = await tx.usuario.update({ where: { id }, data: { suspendidoEn: datos.status === 'suspended' ? new Date() : null, versionSesion: { increment: 1 } }, select: cuentaSelect });
      await auditar(tx, actor(req), actual.consultorioId, `account.${datos.status}`, 'account', id, datos.reason);
      return resultado;
    });
    res.json({ data });
  });
  rutas.patch('/clinics/:clinicId/status', async (req, res) => {
    const datos = estadoSchema.parse(req.body), id = clinicId(req);
    const data = await db.$transaction(async tx => {
      await obtenerClinica(tx, id);
      const resultado = await tx.consultorio.update({
        where: { id }, data: { suspendidoEn: datos.status === 'suspended' ? new Date() : null }, select: clinicaSelect,
      });
      await tx.usuario.updateMany({ where: { consultorioId: id }, data: { versionSesion: { increment: 1 } } });
      await auditar(tx, actor(req), id, `clinic.${datos.status}`, 'clinic', id, datos.reason);
      return resultado;
    });
    res.json({ data });
  });
  rutas.get('/clinics/:clinicId/audit-events', async (req, res) => {
    const id = clinicId(req), p = pagina(req.query);
    const where: Prisma.EventoAuditoriaWhereInput = { consultorioId: id,
      OR: ['clinic.', 'account.', 'invitation.', 'license.'].map(startsWith => ({ accion: { startsWith } })) };
    await obtenerClinica(db, id);
    const [data, total] = await db.$transaction([db.eventoAuditoria.findMany({ where, orderBy: [{ creadoEn: 'desc' }, { id: 'asc' }], skip: p.skip, take: p.take }), db.eventoAuditoria.count({ where })]);
    res.json({ data, meta: crearMetadatos(p.page, p.pageSize, total) });
  });
  // Prisma uniqueness races are expected conflicts, never leak database details.
  rutas.use((error: unknown, _req: Request, _res: import('express').Response, next: import('express').NextFunction) => {
    next(colisionUnica(error) ? conflicto() : error);
  });
  return rutas;
}

export function crearRutasActivacionProfesional(): Router {
  const rutas = Router();
  rutas.post('/invitations/accept', crearLimiteActivaciones(), async (req, res) => {
    const datos = z.object({ token: z.string().regex(/^[a-f0-9]{64}$/), password: z.string().min(12).max(128) }).strict().parse(req.body);
    const claveHash = await argon2.hash(datos.password, { type: argon2.argon2id });
    try {
      await db.$transaction(async tx => {
        const invitacion = await tx.invitacionProfesional.findUnique({ where: { tokenHash: hash(datos.token) } });
        const ahora = new Date();
        if (!invitacion || invitacion.consumidaEn || invitacion.revocadaEn || invitacion.venceEn <= ahora) throw tokenInvalido();
        await bloquearConsultorio(tx, invitacion.consultorioId);
        const clinica = await tx.consultorio.findUnique({ where: { id: invitacion.consultorioId } });
        if (!clinica || clinica.suspendidoEn) throw tokenInvalido();
        const resultado = await tx.invitacionProfesional.updateMany({ where: { id: invitacion.id, tokenHash: hash(datos.token), consumidaEn: null, revocadaEn: null, venceEn: { gt: ahora } }, data: { consumidaEn: ahora } });
        if (resultado.count !== 1) throw tokenInvalido();
        const usuario = await tx.usuario.create({ data: { correo: invitacion.correo, nombreVisible: invitacion.nombre, consultorioId: invitacion.consultorioId, claveHash, rol: 'professional' } });
        await auditar(tx, usuario.id, usuario.consultorioId, 'invitation.accepted', 'invitation', invitacion.id);
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && ['P2002', 'P2034'].includes(String(error.code))) throw tokenInvalido();
      throw error;
    }
    res.status(201).json({ data: { activated: true } });
  });
  return rutas;
}
