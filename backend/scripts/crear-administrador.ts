import 'dotenv/config';
import argon2 from 'argon2';
import { z } from 'zod';
import { baseDatos, cerrarConexiones } from '../src/database/cliente.js';
import { secretoTotpAdministrador } from '../src/modules/autenticacion/totp-administrador.js';

const correo = z.string().trim().toLowerCase().pipe(z.email().max(254)).safeParse(process.env.ADMIN_TOTP_EMAIL);
const clave = z.string().min(16).max(128).safeParse(process.env.ADMIN_BOOTSTRAP_PASSWORD);
const nombre = z.string().trim().min(1).max(100).safeParse(process.env.ADMIN_BOOTSTRAP_NAME);

try {
  if (!correo.success || !clave.success || !nombre.success || !secretoTotpAdministrador(correo.data)) {
    throw new Error('Configurá el correo, un secreto TOTP válido, el nombre y una contraseña administrativa de al menos 16 caracteres.');
  }
  const existente = await baseDatos.usuario.findUnique({ where: { correo: correo.data }, select: { rol: true } });
  if (existente) {
    if (existente.rol !== 'platform_admin') throw new Error('El correo pertenece a una cuenta existente.');
    console.log('La cuenta administrativa ya existe.');
  } else {
    await baseDatos.usuario.create({ data: {
      correo: correo.data,
      nombreVisible: nombre.data,
      claveHash: await argon2.hash(clave.data),
      rol: 'platform_admin',
    } });
    console.log('Cuenta administrativa preparada.');
  }
} catch (error) {
  console.error(error instanceof Error && error.name === 'Error' ? error.message : 'No se pudo preparar la cuenta administrativa.');
  process.exitCode = 1;
} finally {
  await cerrarConexiones();
}
