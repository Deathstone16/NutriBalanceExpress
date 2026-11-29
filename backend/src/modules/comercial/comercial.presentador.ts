import type { Licencia, PlanComercial, PrecioComercial } from '../../generated/prisma/client.js';

export function presentarPlan(plan: Pick<PlanComercial, 'id' | 'codigo' | 'nombre' | 'cupoPacientes' | 'modulos'>) {
  return {
    id: plan.id, code: plan.codigo, name: plan.nombre,
    patientLimit: plan.cupoPacientes, modules: plan.modulos,
  };
}

export function presentarPrecio(precio: PrecioComercial) {
  return {
    id: precio.id, planId: precio.planId, mode: precio.modalidad, amountMinor: precio.importeMinor,
    currency: precio.moneda, intervalMonths: precio.intervaloMeses, termDays: precio.plazoDias,
    effectiveAt: precio.vigenteDesde, publishedAt: precio.publicadoEn,
  };
}

export function estadoLicencia(licencia: Pick<Licencia, 'inicio' | 'fin' | 'revocadaEn'>, ahora: Date) {
  if (licencia.revocadaEn !== null && licencia.revocadaEn <= ahora) return 'revoked';
  if (licencia.inicio > ahora) return 'scheduled';
  if (licencia.fin !== null && licencia.fin <= ahora) return 'expired';
  return 'active';
}

export function presentarLicencia(licencia: Licencia, ahora: Date) {
  return {
    id: licencia.id, planId: licencia.planId, priceId: licencia.precioId, startsAt: licencia.inicio,
    endsAt: licencia.fin, status: estadoLicencia(licencia, ahora), revokedAt: licencia.revocadaEn,
    amountMinor: licencia.importeMinor, currency: licencia.moneda, saleReference: licencia.referenciaVenta,
    courtesyReason: licencia.motivoCortesia, patientLimit: licencia.cupoPacientes, modules: licencia.modulos,
    version: licencia.version,
  };
}
