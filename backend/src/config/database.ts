import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { PoolConfig } from 'pg';
import { z } from 'zod';

export const esquemaPerfilBase = z.enum(['local', 'supabase']).default('local');
type PerfilBase = z.infer<typeof esquemaPerfilBase>;
type CampoUrl = 'DATABASE_URL' | 'DATABASE_MIGRATION_URL' | 'TEST_DATABASE_URL';

function leerUrl(valor: string | undefined, campo: CampoUrl) {
  const url = valor && URL.canParse(valor) ? new URL(valor) : undefined;
  if (!url || !['postgresql:', 'postgres:'].includes(url.protocol) || !url.hostname || url.hash) {
    throw new Error(`${campo} debe ser una URL PostgreSQL válida.`);
  }
  return url;
}

function validarLocal(url: URL, campo: CampoUrl) {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname.toLowerCase()) ||
      ['host', 'port', 'database', 'dbname'].some(clave => url.searchParams.has(clave))) {
    throw new Error(`${campo} debe apuntar a PostgreSQL local. Usá el perfil Supabase para la base administrada.`);
  }
}

function identidadSupabase(url: URL, campo: CampoUrl) {
  const host = url.hostname.toLowerCase();
  const proyectoDirecto = /^db\.([a-z0-9]+)\.supabase\.co$/.exec(host)?.[1];
  const esPooler = /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host);
  const usuario = decodeURIComponent(url.username);
  const usuarioPooler = /^(.+)\.([a-z0-9]+)$/.exec(usuario);
  const proyecto = proyectoDirecto ?? (esPooler ? usuarioPooler?.[2] : undefined);
  const rol = proyectoDirecto ? usuario : usuarioPooler?.[1];
  if (!proyecto || !rol || !url.password || (url.port && url.port !== '5432') || url.pathname.length < 2) {
    throw new Error(`${campo} debe usar el endpoint directo de Supabase o Supavisor en modo sesión (puerto 5432).`);
  }
  return { proyecto, rol };
}

const tlsEjecucion = { sslmode: 'verify-full', sslrootcert: null };
const tlsMigracion = { sslmode: 'require', sslaccept: 'strict', sslcert: null };

function validarParametrosSupabase(url: URL, campo: CampoUrl, requeridos: Record<string, string | null>) {
  const parametros = url.searchParams;
  const permitidos = [...Object.keys(requeridos), 'application_name', 'connect_timeout'];
  if (campo === 'DATABASE_MIGRATION_URL') permitidos.push('schema');
  for (const clave of parametros.keys()) {
    if (!permitidos.includes(clave) || parametros.getAll(clave).length !== 1) {
      throw new Error(`${campo} contiene parámetros duplicados o incompatibles con el perfil Supabase.`);
    }
  }
  for (const [clave, valor] of Object.entries(requeridos)) {
    const parametro = parametros.get(clave);
    if (valor === null ? !parametro?.trim() : parametro !== valor) {
      throw new Error(`${campo} requiere ${clave}${valor === null ? ' con la ruta al certificado de confianza' : `=${valor}`}.`);
    }
  }
  if (parametros.has('schema') && parametros.get('schema') !== 'public') {
    throw new Error(`${campo} debe usar el esquema public de la aplicación.`);
  }
}

export function validarUrlEjecucion(valor: string, perfil: PerfilBase) {
  const url = leerUrl(valor, 'DATABASE_URL');
  if (perfil === 'local') {
    validarLocal(url, 'DATABASE_URL');
  } else {
    identidadSupabase(url, 'DATABASE_URL');
    validarParametrosSupabase(url, 'DATABASE_URL', tlsEjecucion);
  }
  return valor;
}

export function obtenerUrlMigracion(variables: NodeJS.ProcessEnv) {
  const perfil = esquemaPerfilBase.parse(variables.DATABASE_PROFILE);
  const valor = variables.DATABASE_MIGRATION_URL || (perfil === 'local' ? variables.DATABASE_URL : undefined);
  // Prisma generate puede ejecutarse en un entorno de compilación sin credenciales.
  if (!valor) return undefined;
  const url = leerUrl(valor, 'DATABASE_MIGRATION_URL');
  if (perfil === 'local') {
    validarLocal(url, 'DATABASE_MIGRATION_URL');
  } else {
    const migracion = identidadSupabase(url, 'DATABASE_MIGRATION_URL');
    validarParametrosSupabase(url, 'DATABASE_MIGRATION_URL', tlsMigracion);
    if (variables.DATABASE_URL) {
      const ejecucion = leerUrl(variables.DATABASE_URL, 'DATABASE_URL');
      const aplicacion = identidadSupabase(ejecucion, 'DATABASE_URL');
      if (migracion.proyecto !== aplicacion.proyecto || url.pathname !== ejecucion.pathname || migracion.rol === aplicacion.rol) {
        throw new Error('DATABASE_MIGRATION_URL requiere otro rol del mismo proyecto y base que DATABASE_URL.');
      }
    }
  }
  return valor;
}

export function crearOpcionesConexion(valor: string, perfil: PerfilBase): PoolConfig {
  if (perfil === 'local') return { connectionString: valor };
  const url = new URL(valor);
  url.port ||= '5432';
  const rutaCertificado = url.searchParams.get('sslrootcert')!;
  url.searchParams.delete('sslmode');
  url.searchParams.delete('sslrootcert');
  // Una opción SSL explícita conserva la validación incluso con un valor global de Node distinto.
  return { connectionString: url.toString(), ssl: { ca: readFileSync(rutaCertificado), rejectUnauthorized: true } };
}

export function validarEntornoLauncher(variables: NodeJS.ProcessEnv) {
  const perfil = esquemaPerfilBase.parse(variables.DATABASE_PROFILE);
  if (perfil === 'supabase') {
    throw new Error('Este launcher prepara PostgreSQL local. Para Supabase usá npm start con el esquema ya migrado.');
  }
  return validarUrlEjecucion(variables.DATABASE_URL ?? '', perfil);
}

export function validarUrlPruebas(valor: string | undefined) {
  const url = leerUrl(valor, 'TEST_DATABASE_URL');
  if (!['localhost', '127.0.0.1'].includes(url.hostname.toLowerCase()) || url.pathname !== '/nutri_test' || url.search) {
    throw new Error('Las pruebas destructivas solo admiten una base local llamada nutri_test, sin parámetros en TEST_DATABASE_URL.');
  }
  url.port ||= '5432';
  return url.toString();
}

export function crearEntornoPruebas(variables: NodeJS.ProcessEnv) {
  const conexion = validarUrlPruebas(variables.TEST_DATABASE_URL);
  return {
    ...variables, NODE_ENV: 'test', DATABASE_PROFILE: 'local', DATABASE_URL: conexion,
    DATABASE_MIGRATION_URL: conexion, SESSION_SECRET: randomBytes(48).toString('base64url'),
    APP_ORIGIN: 'http://localhost:5173', TRUST_PROXY: 'none', SESSION_COOKIE_SECURE: 'false', SESSION_COOKIE_SAME_SITE: 'lax',
  };
}
