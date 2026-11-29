import { readFileSync } from 'node:fs';
import express from 'express';
import { describe, expect, it, vi } from 'vitest';
import { crearAplicacion } from '../../src/app.js';
import { clasificarRuta } from '../../src/shared/middlewares/politica-rutas.js';

vi.mock('../../src/database/cliente.js', () => ({ baseDatos: {}, poolSesiones: {} }));

type Operacion = {
  requestBody?: { content: { 'application/json': { schema: { $ref: string } } } };
  responses: Record<string, { content?: { 'application/json': { schema: { $ref: string } } } }>;
  security: Array<Record<string, string[]>>;
  servers?: Array<{ url: string }>;
  'x-required-role'?: string;
  'x-mfa-required'?: boolean;
};

type RegistroExpress = {
  stack: { route?: { path: string; methods: Record<string, boolean> } }[];
};

const contrato = JSON.parse(readFileSync(new URL('../../../docs/api/openapi.json', import.meta.url), 'utf8')) as {
  openapi: string;
  servers: Array<{ url: string }>;
  paths: Record<string, Record<string, Operacion>>;
  components: { schemas: Record<string, { required: string[]; properties: Record<string, unknown> }> };
};

function operacionesRegistradas(rutas: RegistroExpress, base: string): string[] {
  return rutas.stack.flatMap(({ route }) => {
    if (!route) return [];
    const ruta = (base + route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}');
    return Object.keys(route.methods).map(metodo => `${metodo.toUpperCase()} ${ruta}`);
  });
}

function inventarioExpress(): Set<string> {
  // Express 5 no expone la ruta de montaje en sus capas. Se observa use()
  // al construir la app y luego se leen las operaciones de cada router.
  const montaje = vi.spyOn(express.application, 'use');
  try {
    const aplicacion = crearAplicacion();
    const operaciones = operacionesRegistradas(aplicacion.router as RegistroExpress, '');
    for (const [base, ...manejadores] of montaje.mock.calls as unknown[][]) {
      if (typeof base !== 'string') continue;
      for (const manejador of manejadores) {
        if (typeof manejador === 'function' && 'stack' in manejador) {
          operaciones.push(...operacionesRegistradas(manejador as RegistroExpress, base));
        }
      }
    }
    // Login registra su limitador y su controlador en capas distintas.
    return new Set(operaciones);
  } finally {
    montaje.mockRestore();
  }
}

describe('contrato REST vigente', () => {
  it('enumera los mismos métodos y rutas que Express y deja health fuera de la base versionada', () => {
    expect(contrato.openapi).toBe('3.0.3');
    expect(contrato.servers.map(({ url }) => url)).toEqual(['/api/v1']);
    expect(contrato.paths['/health']?.get?.servers).toEqual([{ url: '/' }]);
    const baseApi = contrato.servers[0]?.url;

    const operaciones = Object.entries(contrato.paths).flatMap(([ruta, metodos]) =>
      Object.entries(metodos).map(([metodo, operacion]) => {
        const base = operacion.servers?.[0]?.url ?? baseApi;
        return `${metodo.toUpperCase()} ${base?.replace(/\/$/, '')}${ruta}`;
      }),
    );
    expect(new Set(operaciones)).toEqual(inventarioExpress());
  });

  it('exige cookie y CSRF en las escrituras, y reserva las rutas clínicas al rol profesional', () => {
    const profesional = /^\/(?:patients|appointments|clinical-metrics|clinic|professional)(?:\/|$)/;
    for (const [ruta, metodos] of Object.entries(contrato.paths)) {
      for (const [metodo, operacion] of Object.entries(metodos)) {
        const sesion = { sessionCookie: [] };
        const escritura = metodo === 'post' || metodo === 'patch';
        const esProfesional = profesional.test(ruta);
        const esFacturacion = ruta.startsWith('/billing/');
        const esAdministrador = ruta.startsWith('/admin/') && ruta !== '/admin/auth/login';
        const esSesionPropia = ruta === '/auth/me' || ruta === '/auth/logout';
        const requiereSesion = esProfesional || esFacturacion || esAdministrador || esSesionPropia;
        if (ruta !== '/health') {
          const rutaConId = ruta.replace(/\{\w+\}/g, '22222222-2222-4222-8222-222222222222');
          const politica = clasificarRuta(metodo.toUpperCase(), rutaConId);
          const acceso = esProfesional ? 'profesional' : esFacturacion ? 'facturacion' : esAdministrador ? 'administrador'
            : esSesionPropia ? 'sesion-propia' : 'publica';
          expect(politica?.acceso).toBe(acceso);
          if (metodo === 'get') expect(clasificarRuta('HEAD', rutaConId)).toBe(politica);
        }
        expect(operacion.security).toEqual(escritura ? [{ ...sesion, csrfToken: [] }]
          : requiereSesion ? [sesion] : []);
        expect(operacion['x-required-role']).toBe(esAdministrador ? 'platform_admin' : esProfesional || esFacturacion ? 'professional' : undefined);
        expect(operacion['x-mfa-required']).toBe(esAdministrador ? true : undefined);
        if (requiereSesion) {
          expect(operacion.responses).toHaveProperty('401');
        }
        if (esProfesional || esAdministrador || esFacturacion || escritura) expect(operacion.responses).toHaveProperty('403');
      }
    }
  });

  it.each([
    ['/appointment-requests', 'AppointmentRequest', '201', 'AppointmentReceipt', ['400', '403', '409', '429', '500', '502']],
    ['/appointment-requests/confirm-email', 'ConfirmEmailInput', '200', 'ConfirmEmailResult', ['400', '403', '404', '409', '429', '500']],
    ['/appointment-requests/resend-confirmation', 'ResendConfirmationInput', '200', 'ResendConfirmationResult', ['400', '403', '404', '409', '429', '500', '502']],
    ['/appointments', 'InternalAppointmentInput', '201', 'Appointment', ['400', '401', '403', '404', '409', '500']],
  ])('registra el cuerpo y las respuestas de POST %s', (ruta, entrada, estado, salida, errores) => {
    const operacion = contrato.paths[ruta]?.post;
    expect(operacion).toBeDefined();
    if (!operacion) return;
    expect(Object.keys(operacion.responses).sort()).toEqual([estado, ...errores].sort());
    expect(operacion.requestBody?.content['application/json'].schema.$ref).toBe(`#/components/schemas/${entrada}`);
    expect(operacion.responses[estado]?.content?.['application/json'].schema.$ref).toBe(`#/components/schemas/${salida}`);
  });

  it('requiere DNI en la solicitud y limita los campos del recibo público', () => {
    const { AppointmentRequest, AppointmentReceipt, Appointment } = contrato.components.schemas;
    expect(AppointmentRequest?.required).toEqual(['contactName', 'contactPhone', 'contactEmail', 'contactDocumentNumber', 'startsAt']);
    expect(AppointmentRequest?.properties.contactDocumentNumber).toMatchObject({ type: 'string', pattern: '^[0-9]{7,9}$' });
    expect(Object.keys(AppointmentReceipt?.properties ?? {})).toEqual(['id', 'startsAt', 'endsAt', 'status', 'emailConfirmationRequired', 'confirmationExpiresAt']);
    expect(Appointment?.properties.contactDocumentNumber).toMatchObject({ type: 'string', nullable: true });
  });
});
