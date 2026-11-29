import 'dotenv/config';
import { hash, argon2id } from 'argon2';
import { z } from 'zod';

if ((process.env.DATABASE_PROFILE ?? 'local') !== 'local') {
  throw new Error('El seed de la cuenta ficticia solo está disponible en el perfil local.');
}

const datos = z.object({ SEED_PROFESSIONAL_EMAIL: z.email(), SEED_PROFESSIONAL_PASSWORD: z.string().min(12).max(128), SEED_PROFESSIONAL_NAME: z.string().trim().min(1).max(100).default('Mauricio Pelozo') }).parse(process.env);
const { baseDatos, cerrarConexiones } = await import('../src/database/cliente.js');
try {
  const correo = datos.SEED_PROFESSIONAL_EMAIL.trim().toLowerCase();
  await baseDatos.usuario.upsert({ where: { correo }, update: {}, create: {
    correo, nombreVisible: datos.SEED_PROFESSIONAL_NAME, claveHash: await hash(datos.SEED_PROFESSIONAL_PASSWORD, { type: argon2id }),
  } });
  console.log('Cuenta profesional ficticia preparada. Una cuenta existente conserva su contraseña.');
} finally { await cerrarConexiones(); }
