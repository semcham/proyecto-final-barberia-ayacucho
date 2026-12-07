// T058 de 009 (US2; research R05): código TOTP (RFC 6238) calculado en memoria desde la URI otpauth:// que imprime
// plataforma:crear-admin. La URI y el secreto nunca se registran, se adjuntan ni se guardan: los errores no los
// repiten.
import { createHmac } from 'node:crypto';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodificarBase32(texto) {
  const limpio = texto.replace(/=+$/, '').toUpperCase();
  let bits = 0;
  let valor = 0;
  const bytes = [];
  for (const caracter of limpio) {
    const indice = BASE32.indexOf(caracter);
    if (indice < 0) throw new Error('El secreto TOTP no está en base32.');
    valor = (valor << 5) | indice;
    bits += 5;
    if (bits >= 8) {
      bytes.push((valor >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** Secreto y parámetros de una URI otpauth://totp/…. */
export function leerUri(uri) {
  let url;
  try {
    url = new URL(uri);
  } catch {
    throw new Error('La URI del segundo factor no es válida.');
  }
  if (url.protocol !== 'otpauth:' || url.host !== 'totp') throw new Error('La URI no es otpauth://totp.');
  const secreto = url.searchParams.get('secret');
  if (!secreto) throw new Error('La URI otpauth no trae el secreto.');
  return {
    secreto: decodificarBase32(secreto),
    algoritmo: (url.searchParams.get('algorithm') ?? 'SHA1').toLowerCase(),
    digitos: Number(url.searchParams.get('digits') ?? 6),
    periodo: Number(url.searchParams.get('period') ?? 30),
  };
}

/** Paso TOTP del instante `ahoraMs`. */
export function pasoTotp(uri, ahoraMs = Date.now()) {
  return Math.floor(ahoraMs / 1000 / leerUri(uri).periodo);
}

/** Código TOTP del instante `ahoraMs`. */
export function codigoTotp(uri, ahoraMs = Date.now()) {
  const { secreto, algoritmo, digitos, periodo } = leerUri(uri);
  const contador = Buffer.alloc(8);
  contador.writeBigUInt64BE(BigInt(Math.floor(ahoraMs / 1000 / periodo)));
  const hmac = createHmac(algoritmo, secreto).update(contador).digest();
  const desplazamiento = hmac[hmac.length - 1] & 0x0f;
  const numero = (hmac.readUInt32BE(desplazamiento) & 0x7fffffff) % 10 ** digitos;
  return String(numero).padStart(digitos, '0');
}

/**
 * Espera a que empiece un paso TOTP posterior a `ultimoPaso` (el servidor rechaza reusar un paso) y devuelve el
 * código y el paso. Como mucho, un período.
 * @param {string} uri
 * @param {number | null} [ultimoPaso]
 */
export async function codigoNuevo(uri, ultimoPaso = null) {
  const { periodo } = leerUri(uri);
  for (;;) {
    const ahora = Date.now();
    const paso = pasoTotp(uri, ahora);
    // Con menos de 3 s para que cambie, mejor esperar al siguiente: el código podría vencer en camino.
    const restanteMs = (paso + 1) * periodo * 1000 - ahora;
    if ((ultimoPaso === null || paso > ultimoPaso) && restanteMs > 3000)
      return { codigo: codigoTotp(uri, ahora), paso };
    await new Promise((r) => setTimeout(r, Math.min(restanteMs + 200, periodo * 1000)));
  }
}
