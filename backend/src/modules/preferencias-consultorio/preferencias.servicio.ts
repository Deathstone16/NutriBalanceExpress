import { baseDatos } from '../../database/cliente.js';
import { Prisma } from '../../generated/prisma/client.js';
import { obtenerAccesoComercial } from '../comercial/comercial.acceso.js';
import { ErrorAplicacion, recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { ZONA_CONSULTORIO } from '../../shared/fechas.js';
import { MODULOS, type Configuracion, type CambioModulos, type Modulo, type Perfil } from './preferencias.esquemas.js';

export const CONFIGURACION_INICIAL = {
  zonaHoraria: ZONA_CONSULTORIO, direccion: null, enlaceSalaOnline: null,
  modalidades: ['in_person', 'online'], duracionBaseMinutos: 30,
  franjas: Array.from({ length: 5 }, (_, indice) => ({ day: indice + 1, start: '09:00', end: '17:00' })),
};
const PERMISO_COMERCIAL: Record<Modulo, string> = {
  gestation: 'gestacion', bioimpedance: 'mediciones', laboratories: 'laboratorios', billing: 'cobranzas',
};
const conflicto = () => new ErrorAplicacion(409, 'PREFERENCES_CONFLICT', 'La configuración cambió. Recargá antes de guardar.');

async function escritura<T>(operacion: (base: Prisma.TransactionClient) => Promise<T>) {
  try { return await baseDatos.$transaction(operacion, { isolationLevel: 'Serializable' }); }
  catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && ['P2002', 'P2034'].includes(error.code)) throw conflicto();
    throw error;
  }
}

async function consultarConfiguracion(base: Prisma.TransactionClient, consultorioId: string) {
  const consultorio = await base.consultorio.findUnique({ where: { id: consultorioId }, select: { nombre: true } });
  if (!consultorio) throw recursoNoEncontrado();
  const configuracion = await base.configuracionConsultorio.findUnique({ where: { consultorioId } });
  const datos = configuracion ?? CONFIGURACION_INICIAL;
  return { clinicId: consultorioId, name: consultorio.nombre, timeZone: datos.zonaHoraria,
    address: datos.direccion, onlineRoomUrl: datos.enlaceSalaOnline, modalities: datos.modalidades,
    defaultDurationMinutes: datos.duracionBaseMinutos, weeklySlots: datos.franjas,
    version: configuracion?.version ?? 0, updatedAt: configuracion?.actualizadoEn.toISOString() ?? null };
}

export function obtenerConfiguracion(consultorioId: string) {
  return baseDatos.$transaction(base => consultarConfiguracion(base, consultorioId), { isolationLevel: 'RepeatableRead' });
}

async function avanzarVersion(base: Prisma.TransactionClient, consultorioId: string, version: number) {
  if (version === 0) {
    await base.configuracionConsultorio.create({ data: { consultorioId, ...CONFIGURACION_INICIAL } });
  } else {
    const cambio = await base.configuracionConsultorio.updateMany({ where: { consultorioId, version }, data: { version: { increment: 1 } } });
    if (cambio.count !== 1) throw conflicto();
  }
}

export function guardarConfiguracion(consultorioId: string, datos: Configuracion) {
  return escritura(async base => {
    await avanzarVersion(base, consultorioId, datos.version);
    await base.consultorio.update({ where: { id: consultorioId }, data: { nombre: datos.name } });
    await base.configuracionConsultorio.update({ where: { consultorioId }, data: {
      zonaHoraria: datos.timeZone, direccion: datos.address, enlaceSalaOnline: datos.onlineRoomUrl,
      modalidades: datos.modalities, duracionBaseMinutos: datos.defaultDurationMinutes, franjas: datos.weeklySlots,
    } });
    return consultarConfiguracion(base, consultorioId);
  });
}

async function consultarModulos(base: Prisma.TransactionClient, consultorioId: string) {
  const acceso = await obtenerAccesoComercial(consultorioId, new Date(), base);
  const preferencias = await base.preferenciaModulo.findMany({ where: { consultorioId } });
  const configuracion = await base.configuracionConsultorio.findUnique({ where: { consultorioId }, select: { version: true } });
  return { version: configuracion?.version ?? 0, data: MODULOS.map(module => {
    const enabled = preferencias.find(preferencia => preferencia.modulo === module)?.habilitado ?? true;
    const granted = acceso.status === 'legacy' || acceso.plan?.modules.includes(PERMISO_COMERCIAL[module]) === true;
    const active = acceso.status === 'active' || acceso.status === 'legacy';
    return { module, enabled, granted, effective: enabled && granted && active,
      reason: !enabled ? 'disabled' : !active ? acceso.status : !granted ? 'plan_restriction' : null };
  }) };
}

export function obtenerModulos(consultorioId: string) {
  return baseDatos.$transaction(base => consultarModulos(base, consultorioId), { isolationLevel: 'RepeatableRead' });
}
export function guardarModulos(consultorioId: string, datos: CambioModulos) {
  return escritura(async base => {
    await avanzarVersion(base, consultorioId, datos.version);
    for (const modulo of MODULOS) {
      const habilitado = datos.modules[modulo];
      if (habilitado === undefined) continue;
      await base.preferenciaModulo.upsert({ where: { consultorioId_modulo: { consultorioId, modulo } },
        create: { consultorioId, modulo, habilitado }, update: { habilitado } });
    }
    return consultarModulos(base, consultorioId);
  });
}

export async function exigirModuloHabilitado(consultorioId: string, modulo: Modulo, base?: Prisma.TransactionClient) {
  const resultado = base ? await consultarModulos(base, consultorioId) : await obtenerModulos(consultorioId);
  if (!resultado.data.find(item => item.module === modulo)?.effective) {
    throw new ErrorAplicacion(403, 'MODULE_UNAVAILABLE', 'El módulo no está habilitado para el consultorio.');
  }
}

async function consultarPerfil(base: Prisma.TransactionClient, consultorioId: string, usuarioId: string) {
  const usuario = await base.usuario.findUnique({ where: { id: usuarioId, consultorioId, rol: 'professional' }, select: { nombreVisible: true } });
  if (!usuario) throw recursoNoEncontrado();
  const perfil = await base.perfilProfesional.findUnique({ where: { usuarioId } });
  return { displayName: usuario.nombreVisible, specialty: perfil?.especialidad ?? null,
    registrations: perfil?.matriculas ?? [], photoUrl: perfil?.fotoUrl ?? null,
    version: perfil?.version ?? 0, updatedAt: perfil?.actualizadoEn.toISOString() ?? null };
}

export function obtenerPerfil(consultorioId: string, usuarioId: string) {
  return baseDatos.$transaction(base => consultarPerfil(base, consultorioId, usuarioId), { isolationLevel: 'RepeatableRead' });
}
export function guardarPerfil(consultorioId: string, usuarioId: string, datos: Perfil) {
  return escritura(async base => {
    await consultarPerfil(base, consultorioId, usuarioId);
    const cambios = { especialidad: datos.specialty, matriculas: datos.registrations };
    if (datos.version === 0) await base.perfilProfesional.create({ data: { usuarioId, ...cambios } });
    else {
      const cambio = await base.perfilProfesional.updateMany({ where: { usuarioId, version: datos.version }, data: { ...cambios, version: { increment: 1 } } });
      if (cambio.count !== 1) throw conflicto();
    }
    await base.usuario.update({ where: { id: usuarioId, consultorioId }, data: { nombreVisible: datos.displayName } });
    return consultarPerfil(base, consultorioId, usuarioId);
  });
}
