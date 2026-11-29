import { createHmac, timingSafeEqual } from 'node:crypto';

const alfabeto = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const intervaloMs = 30_000;

export function leerSecretoTotp(valor: string | undefined) {
  if (!valor || !/^[A-Z2-7]{32,128}$/i.test(valor)) return null;
  let bits = 0;
  let pendientes = 0;
  const bytes: number[] = [];
  for (const letra of valor.toUpperCase()) {
    bits = (bits << 5) | alfabeto.indexOf(letra);
    pendientes += 5;
    if (pendientes >= 8) {
      pendientes -= 8;
      bytes.push(bits >> pendientes);
      bits &= (1 << pendientes) - 1;
    }
  }
  return bits === 0 ? Buffer.from(bytes) : null;
}

export function secretoTotpAdministrador(correo: string) {
  if (process.env.ADMIN_TOTP_EMAIL?.trim().toLowerCase() !== correo) return null;
  return leerSecretoTotp(process.env.ADMIN_TOTP_SECRET);
}

export function codigoTotp(secreto: Buffer, paso: number) {
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(paso));
  const resumen = createHmac('sha1', secreto).update(contador).digest();
  const inicio = resumen[resumen.length - 1]! & 15;
  return String((resumen.readUInt32BE(inicio) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

export function verificarTotp(secreto: Buffer, codigo: string, ahora = Date.now()) {
  if (!/^\d{6}$/.test(codigo)) return null;
  const actual = Math.floor(ahora / intervaloMs);
  const recibido = Buffer.from(codigo);
  for (const paso of [actual, actual - 1]) {
    if (paso >= 0 && timingSafeEqual(Buffer.from(codigoTotp(secreto, paso)), recibido)) return paso;
  }
  return null;
}
