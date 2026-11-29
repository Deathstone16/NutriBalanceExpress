import { baseDatos } from '../../database/cliente.js';

export class AutenticacionRepositorio {
  buscarPorCorreo(correo: string) {
    return baseDatos.usuario.findUnique({
      where: { correo },
      select: { id: true, correo: true, nombreVisible: true, claveHash: true, rol: true, suspendidoEn: true, versionSesion: true },
    });
  }

  buscarPorId(id: string) {
    return baseDatos.usuario.findUnique({
      where: { id },
      select: { id: true, correo: true, nombreVisible: true, rol: true, consultorioId: true, suspendidoEn: true, versionSesion: true },
    });
  }

  async consumirTotp(id: string, versionSesion: number, paso: number) {
    const resultado = await baseDatos.usuario.updateMany({
      where: {
        id, versionSesion, rol: 'platform_admin', suspendidoEn: null,
        OR: [{ totpUltimoPaso: null }, { totpUltimoPaso: { lt: paso } }],
      },
      data: { totpUltimoPaso: paso },
    });
    return resultado.count === 1;
  }
}
