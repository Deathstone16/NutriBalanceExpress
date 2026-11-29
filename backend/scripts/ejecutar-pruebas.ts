import 'dotenv/config';
import { execFileSync } from 'node:child_process';
import pg from 'pg';
import { crearEntornoPruebas } from '../src/config/database.js';

const entornoPruebas = crearEntornoPruebas(process.env);
const urlAdministracion = new URL(entornoPruebas.DATABASE_URL); urlAdministracion.pathname = '/postgres';
const conexion = new pg.Client({ connectionString: urlAdministracion.toString() });
try {
  await conexion.connect();
  if (!(await conexion.query('SELECT 1 FROM pg_database WHERE datname=$1', ['nutri_test'])).rowCount) await conexion.query('CREATE DATABASE nutri_test');
} finally { await conexion.end(); }
execFileSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy'], { stdio: 'inherit', env: entornoPruebas, windowsHide: true });
execFileSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...(process.argv.includes('--integration') ? ['tests/integration'] : [])], { stdio: 'inherit', env: entornoPruebas, windowsHide: true });
