import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config } from 'dotenv';
import pg from 'pg';

if (!existsSync('.env')) {
  const plantilla = readFileSync('.env.example', 'utf8')
    .replace(/^SESSION_SECRET=.*$/m, `SESSION_SECRET=${randomBytes(48).toString('base64url')}`)
    .replace(/^SEED_PROFESSIONAL_PASSWORD=.*$/m, `SEED_PROFESSIONAL_PASSWORD=${randomBytes(18).toString('base64url')}`);
  writeFileSync('.env', plantilla, { mode: 0o600 });
  console.log('Creado .env local con secretos aleatorios.');
}
config({ quiet: true });
if (process.argv.includes('--solo-entorno')) {
  console.log('Entorno preparado. Los secretos locales están en .env.');
  process.exit(0);
}
if ((process.env.DATABASE_PROFILE ?? 'local') !== 'local') {
  throw new Error('npm run setup:local requiere DATABASE_PROFILE=local.');
}

const urlPruebas = new URL(process.env.TEST_DATABASE_URL!);
const urlDesarrollo = new URL(process.env.DATABASE_URL!);
const basesLocales = [urlDesarrollo, urlPruebas];
const urlsValidas = basesLocales.every(url =>
  ['postgresql:', 'postgres:'].includes(url.protocol) && ['localhost', '127.0.0.1'].includes(url.hostname)
  && [...url.searchParams].every(([nombre, valor]) => nombre === 'schema' && valor === 'public') && !url.hash,
);
if (!urlsValidas || urlPruebas.pathname !== '/nutri_test' || urlPruebas.host !== urlDesarrollo.host || urlDesarrollo.pathname !== '/nutri_dev') {
  throw new Error('Setup local solo admite nutri_dev/nutri_test en el mismo servidor de loopback.');
}
if (!process.argv.includes('--sin-docker')) {
  execFileSync('docker', ['compose', 'up', '-d', '--wait', 'db'], { stdio: 'inherit', windowsHide: true });
}

const urlLocal = urlDesarrollo.toString();
const conexion = new pg.Client({ connectionString: urlLocal });
try {
  await conexion.connect();
  const existente = await conexion.query('SELECT 1 FROM pg_database WHERE datname = $1', ['nutri_test']);
  if (!existente.rowCount) await conexion.query('CREATE DATABASE nutri_test');
} finally { await conexion.end(); }
const entornoLocal = { ...process.env, DATABASE_PROFILE: 'local', DATABASE_URL: urlLocal, DATABASE_MIGRATION_URL: urlLocal };
for (const argumentos of [ ['node_modules/prisma/build/index.js', 'generate'], ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], ['node_modules/prisma/build/index.js', 'db', 'seed'] ]) {
  execFileSync(process.execPath, argumentos, { env: entornoLocal, stdio: 'inherit', windowsHide: true });
}
console.log('Base y cuenta ficticia listas. Credenciales locales en .env. Iniciá la API con npm run dev.');
