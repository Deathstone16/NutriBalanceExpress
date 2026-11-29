import { baseDatos } from '../../database/cliente.js';
import { recursoNoEncontrado } from '../../shared/errors/error-aplicacion.js';
import { crearMetadatos } from '../../shared/validacion.js';
import { prepararAtencion } from '../turnos/turnos.servicio.js';
import { repositorioConsultas } from './consultas.repositorio.js';
import { presentarConsulta } from './consultas.presentador.js';
import type { DatosConsulta } from './consultas.esquemas.js';

export async function registrarConsulta(consultorioId: string, pacienteId: string, datos: DatosConsulta) {
  const consulta = await baseDatos.$transaction(async transaccion => {
    const paciente = await transaccion.paciente.findUnique({ where: { id: pacienteId, consultorioId }, select: { id: true } });
    if (!paciente) throw recursoNoEncontrado('No se encontró el paciente.');
    if (datos.appointmentId) await prepararAtencion(transaccion, consultorioId, datos.appointmentId, pacienteId, datos.date);
    return repositorioConsultas.crear(transaccion, pacienteId, datos);
  });
  return presentarConsulta(consulta);
}
export async function listarHistorial(consultorioId: string, pacienteId: string, pagina: number, tamanio: number) {
  const [paciente, consultas, total] = await repositorioConsultas.listar(consultorioId, pacienteId, pagina, tamanio);
  if (!paciente) throw recursoNoEncontrado('No se encontró el paciente.');
  return { data: consultas.map(presentarConsulta), meta: crearMetadatos(pagina, tamanio, total) };
}
