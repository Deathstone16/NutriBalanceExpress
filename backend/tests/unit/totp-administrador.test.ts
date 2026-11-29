import { describe, expect, it } from 'vitest';
import { codigoTotp, leerSecretoTotp, verificarTotp } from '../../src/modules/autenticacion/totp-administrador.js';

describe('TOTP administrativo', () => {
  it('trunca el vector RFC 6238 a seis dígitos y limita la ventana a un paso previo', () => {
    const secreto = leerSecretoTotp('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(secreto?.toString()).toBe('12345678901234567890');
    expect(codigoTotp(secreto!, 1)).toBe('287082');
    expect(verificarTotp(secreto!, '287082', 59_000)).toBe(1);
    expect(verificarTotp(secreto!, '287082', 60_000)).toBe(1);
    expect(verificarTotp(secreto!, '287082', 90_000)).toBeNull();
    expect(verificarTotp(secreto!, '287082', 29_000)).toBeNull();
    expect(verificarTotp(secreto!, '94287082', 59_000)).toBeNull();
  });
});
