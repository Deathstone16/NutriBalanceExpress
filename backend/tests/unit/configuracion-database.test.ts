import { describe, expect, it } from 'vitest';
import { mkdtempSync, unlinkSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crearEntornoPruebas, crearOpcionesConexion, obtenerUrlMigracion, validarEntornoLauncher, validarUrlEjecucion } from '../../src/config/database.js';

const local = 'postgresql://local:clave@127.0.0.1:5433/nutri_dev';
const prueba = 'postgresql://local:clave@localhost:5433/nutri_test';
const sslPg = 'sslmode=verify-full&sslrootcert=C%3A%2Fcerts%2Fsupabase%20ca.pem';
const sslPrisma = 'sslmode=require&sslaccept=strict&sslcert=C%3A%2Fcerts%2Fsupabase%20ca.pem';
const directa = `postgresql://aplicacion:clave@db.proyectoficticio.supabase.co:5432/postgres?${sslPg}`;
const pooler = `postgresql://aplicacion.proyectoficticio:clave@aws-0-region.pooler.supabase.com:5432/postgres?${sslPg}`;
const migracion = `postgresql://migrador.proyectoficticio:clave@aws-0-region.pooler.supabase.com:5432/postgres?${sslPrisma}`;

describe('configuración de PostgreSQL', () => {
  it('conserva la URL local para ejecución y migración y permite generar sin URL', () => {
    expect(validarUrlEjecucion(local, 'local')).toBe(local);
    expect(obtenerUrlMigracion({ DATABASE_URL: local })).toBe(local);
    expect(obtenerUrlMigracion({})).toBeUndefined();
    expect(() => validarUrlEjecucion(directa, 'local')).toThrow(/perfil supabase/i);
  });

  it('admite conexión directa y pooler de sesión con verificación completa', () => {
    for (const url of [directa, pooler]) expect(validarUrlEjecucion(url, 'supabase')).toBe(url);
  });

  it('pasa el certificado a pg con verificación explícita y sin parámetros que la sobrescriban', () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'nutri-tls-'));
    const certificado = join(carpeta, 'certificado ficticio.pem');
    try {
      writeFileSync(certificado, 'contenido de la prueba');
      const url = new URL(directa.replace(':5432/', '/'));
      url.searchParams.set('sslrootcert', certificado);
      const opciones = crearOpcionesConexion(validarUrlEjecucion(url.toString(), 'supabase'), 'supabase');
      expect(opciones).toEqual({
        connectionString: directa.split('?')[0],
        ssl: { ca: Buffer.from('contenido de la prueba'), rejectUnauthorized: true },
      });
    } finally {
      unlinkSync(certificado);
      rmdirSync(carpeta);
    }
  });

  it.each([
    directa.replace('verify-full', 'require'), directa.replace('&sslrootcert=C%3A%2Fcerts%2Fsupabase%20ca.pem', ''),
    `${directa}&sslmode=no-verify`, `${directa}&host=127.0.0.1`, `${pooler}&port=6543`,
    pooler.replace(':5432/', ':6543/'), pooler.replace('.proyectoficticio:', ':'),
    directa.replace('.supabase.co:', '.supabase.co.ejemplo.test:'),
  ])('rechaza transporte o endpoint administrado inválido', url => {
    expect(() => validarUrlEjecucion(url, 'supabase')).toThrow();
  });

  it('usa la conexión explícita de migración y nunca usa la URL de ejecución como alternativa en Supabase', () => {
    const variables = { DATABASE_PROFILE: 'supabase', DATABASE_URL: directa };
    expect(obtenerUrlMigracion(variables)).toBeUndefined();
    expect(obtenerUrlMigracion({ ...variables, DATABASE_MIGRATION_URL: migracion })).toBe(migracion);
    expect(obtenerUrlMigracion({ DATABASE_PROFILE: 'supabase', DATABASE_MIGRATION_URL: migracion })).toBe(migracion);
    expect(() => obtenerUrlMigracion({ ...variables, DATABASE_MIGRATION_URL: pooler })).toThrow(/DATABASE_MIGRATION_URL/);
  });

  it('rechaza la identidad de ejecución y un proyecto distinto para migrar', () => {
    for (const url of [migracion.replace('migrador.', 'aplicacion.'), migracion.replace('proyectoficticio', 'otroproyecto')]) {
      expect(() => obtenerUrlMigracion({ DATABASE_PROFILE: 'supabase', DATABASE_URL: directa, DATABASE_MIGRATION_URL: url })).toThrow(/DATABASE_MIGRATION_URL/);
    }
  });

  it('protege el launcher local aun con credenciales de migración heredadas', () => {
    expect(() => validarEntornoLauncher({ DATABASE_PROFILE: 'supabase', DATABASE_URL: directa })).toThrow(/npm start/);
    expect(() => validarEntornoLauncher({ DATABASE_URL: directa })).toThrow(/perfil supabase/i);
    expect(validarEntornoLauncher({ DATABASE_URL: local, DATABASE_MIGRATION_URL: migracion })).toBe(local);
  });

  it('fija ambas conexiones de las pruebas destructivas a nutri_test de loopback', () => {
    const variables = { DATABASE_PROFILE: 'supabase', DATABASE_URL: directa, DATABASE_MIGRATION_URL: migracion, TEST_DATABASE_URL: prueba };
    expect(crearEntornoPruebas(variables)).toMatchObject({
      NODE_ENV: 'test', DATABASE_PROFILE: 'local', DATABASE_URL: prueba, DATABASE_MIGRATION_URL: prueba,
    });
    for (const url of [local, directa, 'https://localhost/nutri_test', `${prueba}?host=db.proyectoficticio.supabase.co`]) {
      expect(() => crearEntornoPruebas({ ...variables, TEST_DATABASE_URL: url })).toThrow(/TEST_DATABASE_URL/);
    }
  });
});
