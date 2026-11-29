import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import { PrismaClient } from '../generated/prisma/client.js';
import { crearOpcionesConexion } from '../config/database.js';
import { entorno } from '../config/entorno.js';

const opciones = crearOpcionesConexion(entorno.DATABASE_URL, entorno.DATABASE_PROFILE);
export const poolSesiones = new pg.Pool({ ...opciones, max: 5 });
export const baseDatos = new PrismaClient({
  adapter: new PrismaPg({ ...opciones, max: 10 }),
});

export async function cerrarConexiones() {
  await Promise.all([baseDatos.$disconnect(), poolSesiones.end()]);
}
