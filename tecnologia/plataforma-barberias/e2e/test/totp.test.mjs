// T058 de 009 (US2; research R05): el código TOTP del administrador de la plataforma se calcula en memoria desde la
// URI otpauth:// (RFC 6238). Vector de prueba del RFC: secreto ASCII "12345678901234567890", SHA1.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codigoTotp, pasoTotp, leerUri } from '../apoyo/totp.mjs';

// "12345678901234567890" en base32.
const URI =
  'otpauth://totp/Barberias%3Aadmin%40ejemplo.test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Barberias&algorithm=SHA1&digits=6&period=30';

test('calcula el código de 6 dígitos del vector del RFC 6238 (T = 59 s → 287082)', () => {
  assert.equal(codigoTotp(URI, 59_000), '287082');
  assert.equal(codigoTotp(URI, 1_111_111_109_000), '081804');
});

test('el paso es el instante dividido por el período', () => {
  assert.equal(pasoTotp(URI, 59_000), 1);
  assert.equal(pasoTotp(URI, 60_000), 2);
});

test('rechaza una URI que no es otpauth://totp o que no trae secreto, sin repetir la URI en el error', () => {
  assert.throws(
    () => leerUri('https://ejemplo.test'),
    (e) => !String(e.message).includes('ejemplo.test'),
  );
  assert.throws(() => leerUri('otpauth://totp/x?issuer=y'), /secreto/);
});
