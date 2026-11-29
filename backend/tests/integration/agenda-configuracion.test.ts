import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { validarUrlPruebas } from '../../src/config/database.js';
import { baseDatos, cerrarConexiones } from '../../src/database/cliente.js';
import { CONFIGURACION_INICIAL } from '../../src/modules/preferencias-consultorio/preferencias.servicio.js';
import { consultarDisponibilidad, crearTurnoInterno, generarHorarios, listarAgenda, solicitarTurno } from '../../src/modules/turnos/turnos.servicio.js';

// Redirigir el destino público a una clínica propia evita modificar las fixtures compartidas.
const { clinicId } = vi.hoisted(() => ({ clinicId: globalThis.crypto.randomUUID() }));
vi.mock('../../src/shared/consultorio.js', async importOriginal => ({
  ...await importOriginal<typeof import('../../src/shared/consultorio.js')>(), CONSULTORIO_INICIAL_ID: clinicId,
}));

const otraClinica = randomUUID();
const zona = 'Asia/Tokyo';
const dia = DateTime.now().setZone(zona).plus({ days: 2 }).startOf('day');
const fecha = dia.toISODate()!;
const inicio = (hora: string) => DateTime.fromISO(`${fecha}T${hora}`, { zone: zona }).toUTC().toISO()!;
let pacienteId: string;
let pacienteAjeno: string;
let validada = false;

async function configurar(duracion = 45, franjas = [{ day: dia.weekday, start: '09:00', end: '12:00' }]) {
  const datos = { ...CONFIGURACION_INICIAL, zonaHoraria: zona, duracionBaseMinutos: duracion, franjas };
  await baseDatos.configuracionConsultorio.upsert({ where: { consultorioId: clinicId },
    create: { consultorioId: clinicId, ...datos }, update: datos });
}

describe('agenda conectada a configuración del consultorio', () => {
  beforeAll(() => { validarUrlPruebas(process.env.DATABASE_URL); validada = true; });
  beforeEach(async () => {
    await baseDatos.consultorio.createMany({ data: [{ id: clinicId, nombre: 'Agenda propia' }, { id: otraClinica, nombre: 'Agenda ajena' }] });
    const crear = (consultorioId: string) => baseDatos.paciente.create({ data: {
      consultorioId, nombre: 'Ana', apellido: 'Agenda', telefono: '123456789', documento: '12345678',
    } });
    pacienteId = (await crear(clinicId)).id;
    pacienteAjeno = (await crear(otraClinica)).id;
  });
  afterEach(async () => {
    if (!validada) return;
    const consultorioId = { in: [clinicId, otraClinica] };
    await baseDatos.turno.deleteMany({ where: { consultorioId } });
    await baseDatos.paciente.deleteMany({ where: { consultorioId } });
    await baseDatos.configuracionConsultorio.deleteMany({ where: { consultorioId } });
    await baseDatos.consultorio.deleteMany({ where: { id: consultorioId } });
  });
  afterAll(cerrarConexiones);

  it('conserva la grilla anterior cuando no hay configuración y admite agenda vacía', async () => {
    const ahora = DateTime.fromISO('2026-11-30T08:00', { zone: CONFIGURACION_INICIAL.zonaHoraria });
    const horarios = generarHorarios('2026-11-30', ahora);
    expect(horarios).toHaveLength(16);
    expect(horarios[0]).toEqual({ startsAt: '2026-11-30T12:00:00.000Z', endsAt: '2026-11-30T12:30:00.000Z' });
    expect(generarHorarios('2026-12-05', ahora)).toEqual([]);
    await configurar(45, []);
    expect((await consultarDisponibilidad(fecha)).slots).toEqual([]);
  });

  it('usa zona, franjas separadas y duración tanto en solicitud pública como en turno interno', async () => {
    await configurar(45, [{ day: dia.weekday, start: '09:00', end: '10:30' }, { day: dia.weekday, start: '14:00', end: '15:00' }]);
    const disponibilidad = await consultarDisponibilidad(fecha);
    expect(disponibilidad.timeZone).toBe(zona);
    expect(disponibilidad.slots.map(slot => slot.startsAt)).toEqual([inicio('09:00'), inicio('09:45'), inicio('14:00')]);
    await expect(crearTurnoInterno(clinicId, { patientId: pacienteId, startsAt: inicio('09:30') })).rejects.toMatchObject({ codigo: 'VALIDATION_ERROR' });
    await expect(crearTurnoInterno(clinicId, { patientId: pacienteAjeno, startsAt: inicio('09:00') })).rejects.toMatchObject({ estadoHttp: 404 });
    const publico = await solicitarTurno({ startsAt: inicio('09:00'), contactName: 'Paciente', contactPhone: '123456789',
      contactEmail: 'agenda@nutri.test', contactDocumentNumber: '12345678' });
    expect(publico).toMatchObject({ endsAt: inicio('09:45'), emailConfirmationRequired: true, status: 'pending' });
    const interno = await crearTurnoInterno(clinicId, { patientId: pacienteId, startsAt: inicio('09:45') });
    expect(interno).toMatchObject({ endsAt: inicio('10:30'), status: 'confirmed' });
    expect((await consultarDisponibilidad(fecha)).slots.map(slot => slot.startsAt)).toEqual([inicio('14:00')]);
    const agenda = await listarAgenda(clinicId, { from: fecha, to: fecha, page: 1, pageSize: 20 });
    expect(agenda.data).toHaveLength(2);
  });

  it('respeta intervalos guardados al cambiar duración y libera turnos cancelados o vencidos', async () => {
    await configurar();
    const guardado = await crearTurnoInterno(clinicId, { patientId: pacienteId, startsAt: inicio('09:00') });
    await configurar(30);
    expect((await consultarDisponibilidad(fecha)).slots.map(slot => slot.startsAt)).not.toContain(inicio('09:30'));
    await expect(crearTurnoInterno(clinicId, { patientId: pacienteId, startsAt: inicio('09:30') })).rejects.toMatchObject({ codigo: 'SLOT_UNAVAILABLE' });
    expect((await baseDatos.turno.findUniqueOrThrow({ where: { id: guardado.id } })).fin.toISOString()).toBe(inicio('09:45'));
    await crearTurnoInterno(clinicId, { patientId: pacienteId, startsAt: inicio('10:00') });
    await baseDatos.turno.update({ where: { id: guardado.id }, data: { estado: 'cancelled' } });
    expect((await consultarDisponibilidad(fecha)).slots.map(slot => slot.startsAt)).toContain(inicio('09:30'));
    await baseDatos.turno.create({ data: { consultorioId: clinicId, nombreContacto: 'Vencido', telefonoContacto: '123456789',
      inicio: new Date(inicio('11:00')), fin: new Date(inicio('11:30')), confirmacionVenceEn: new Date(Date.now() - 1000) } });
    expect((await consultarDisponibilidad(fecha)).slots.map(slot => slot.startsAt)).toContain(inicio('11:00'));
    await expect(crearTurnoInterno(otraClinica, { patientId: pacienteAjeno, startsAt: inicio('09:00') })).rejects.toMatchObject({ codigo: 'VALIDATION_ERROR' });
  });

  it('serializa escrituras con diferentes inicios sobre intervalos solapados', async () => {
    await configurar(60);
    const paciente = await baseDatos.paciente.findUniqueOrThrow({ where: { id: pacienteId } });
    const { repositorioTurnos } = await import('../../src/modules/turnos/turnos.repositorio.js');
    const resultados = await Promise.allSettled([
      repositorioTurnos.crearConfirmado(paciente, new Date(inicio('09:00')), new Date(inicio('10:00'))),
      repositorioTurnos.crearConfirmado(paciente, new Date(inicio('09:30')), new Date(inicio('10:30'))),
    ]);
    expect(resultados.filter(resultado => resultado.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find(resultado => resultado.status === 'rejected')).toMatchObject({ reason: { codigo: 'SLOT_UNAVAILABLE' } });
  });

  it('descuenta intervalos que comienzan el día anterior sin mezclar consultorios', async () => {
    await configurar(30, [{ day: dia.weekday, start: '00:00', end: '02:00' }]);
    const anterior = DateTime.fromISO(inicio('00:00')).minus({ minutes: 15 }).toJSDate();
    const crear = (consultorioId: string, desde: Date, hasta: Date) => baseDatos.turno.create({ data: {
      consultorioId, pacienteId: consultorioId === clinicId ? pacienteId : pacienteAjeno,
      nombreContacto: 'Privado', telefonoContacto: '123456789', inicio: desde, fin: hasta, estado: 'confirmed',
    } });
    await crear(clinicId, anterior, new Date(inicio('00:15')));
    await crear(otraClinica, new Date(inicio('00:30')), new Date(inicio('01:00')));
    const disponibilidad = await consultarDisponibilidad(fecha);
    expect(disponibilidad.slots.map(slot => slot.startsAt)).toEqual([inicio('00:30'), inicio('01:00'), inicio('01:30')]);
    expect(Object.keys(disponibilidad.slots[0]!)).toEqual(['startsAt', 'endsAt']);
  });

  it('omite horas inexistentes y distingue las dos instancias de una hora repetida', () => {
    const configuracion = { zonaHoraria: 'America/New_York', duracionBaseMinutos: 30, franjas: [{ day: 7, start: '01:00', end: '04:00' }] };
    const primavera = generarHorarios('2027-03-14', DateTime.fromISO('2027-03-13T00:00Z'), configuracion);
    expect(primavera).toHaveLength(4);
    const otono = generarHorarios('2027-11-07', DateTime.fromISO('2027-11-06T00:00Z'), configuracion);
    expect(otono).toHaveLength(8);
    expect(new Set(otono.map(slot => slot.startsAt)).size).toBe(8);
  });
});
