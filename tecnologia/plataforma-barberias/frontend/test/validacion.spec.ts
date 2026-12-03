import { describe, expect, it } from 'vitest';
import { z as z3 } from 'zod/v3';
import { casillaMarcada, correoValido, minutosDelCampo, z } from '../src/validacion';

// Migración de zod 3 a zod 4: las reglas de los formularios deben aceptar lo mismo y dar el mismo primer mensaje que
// en zod 3. zod 4 trae zod 3 en 'zod/v3'; aquí solo sirve de referencia (la aplicación no lo usa).

/** El primer mensaje de error, o null si el valor es válido (lo que muestra react-hook-form por campo). */
const primerMensaje = (esquema: { safeParse(v: unknown): unknown }, valor: unknown): string | null => {
  const r = esquema.safeParse(valor) as { success: boolean; error?: { issues: { message: string }[] } };
  return r.success ? null : (r.error?.issues[0]?.message ?? null);
};

const CORREOS = [
  'ana@ejemplo.test',
  'Ana.Ruiz+citas@Ejemplo.Test',
  "o'brien@ejemplo.pe",
  'a_b-c@sub.dominio.com.pe',
  '',
  ' ',
  'sin-arroba',
  'ana@',
  '@ejemplo.test',
  'ana@ejemplo',
  'ana@ejemplo.t',
  '.ana@ejemplo.test',
  'ana.@ejemplo.test',
  'ana..ruiz@ejemplo.test',
  'ana@-ejemplo.test',
  'ana@ejemplo..test',
  'ana ruiz@ejemplo.test',
  'añá@ejemplo.test',
  'ana@ejemplo.test.',
  'ana@123.456',
  "'@ejemplo.test",
  '-@ejemplo.test',
  `${'a'.repeat(250)}@x.pe`,
];

describe('validacion (zod 4 con el comportamiento de zod 3)', () => {
  it.each(CORREOS)('el correo %j: mismo resultado y mensaje que zod 3', (correo) => {
    const antes = z3.string().trim().max(254).email('Ingresa un correo válido.');
    const ahora = z.string().trim().max(254).pipe(correoValido('Ingresa un correo válido.'));
    expect(primerMensaje(ahora, correo)).toBe(primerMensaje(antes, correo));
  });

  it.each([['ana@ejemplo.test'], ['ana..ruiz@ejemplo.test'], ['ana@ejemplo']])(
    'correoValido("") como en Clientes: %j igual que z3.string().email()',
    (correo) => {
      expect(correoValido('').safeParse(correo).success).toBe(z3.string().email().safeParse(correo).success);
    },
  );

  it.each([
    ['', 2, 120],
    ['a', 2, 120],
    ['ab', 2, 120],
    ['x'.repeat(121), 2, 120],
    ['x'.repeat(255), 1, 254],
    ['x'.repeat(201), 1, 200],
  ] as const)('textos con mínimo y máximo (mensaje por defecto de zod 3): %j', (valor, minimo, maximo) => {
    const antes = z3.string().trim().min(minimo, 'Mínimo propio.').max(maximo);
    const ahora = z.string().trim().min(minimo, 'Mínimo propio.').max(maximo);
    expect(primerMensaje(ahora, valor)).toBe(primerMensaje(antes, valor));
  });

  it.each([undefined, 3, null])('un texto que no llega como texto (%j): mensaje de zod 3', (valor) => {
    expect(primerMensaje(z.string(), valor)).toBe(primerMensaje(z3.string(), valor));
  });

  it.each([true, false, undefined, 'true', 'on'])('casilla %j: mismo resultado y mensaje', (valor) => {
    const mensaje = 'Debes aceptar los términos de uso.';
    const antes = z3.literal(true, { errorMap: () => ({ message: mensaje }) });
    expect(primerMensaje(casillaMarcada(mensaje), valor)).toBe(primerMensaje(antes, valor));
  });

  it.each(['30', '0', '', ' ', 'abc', '2.5', '-5', '4321', '1e999', '-1e999', '480', '35', '37', undefined])(
    'minutos %j (Servicios y Barbería): mismo resultado, mensaje y valor',
    (valor) => {
      const antes = z3.coerce
        .number({ invalid_type_error: 'Ingresa los minutos.' })
        .int('Ingresa minutos enteros.')
        .min(5, 'Entre 5 y 480 minutos.')
        .max(480, 'Entre 5 y 480 minutos.')
        .refine((v) => v % 5 === 0, 'Usa múltiplos de 5 minutos.');
      const ahora = minutosDelCampo('Ingresa los minutos.', 'Ingresa minutos enteros.')
        .min(5, 'Entre 5 y 480 minutos.')
        .max(480, 'Entre 5 y 480 minutos.')
        .refine((v) => v % 5 === 0, 'Usa múltiplos de 5 minutos.');
      expect(primerMensaje(ahora, valor)).toBe(primerMensaje(antes, valor));
      const a = antes.safeParse(valor);
      const b = ahora.safeParse(valor);
      if (a.success && b.success) expect(b.data).toBe(a.data);
    },
  );

  it('una regla de objeto (contraseñas que no coinciden) se evalúa igual con otros errores', () => {
    const coinciden = (d: { contrasena: string; confirmacion: string }) => d.contrasena === d.confirmacion;
    // Un objeto nuevo para cada esquema: zod 4 normaliza (modifica) el objeto de opciones que recibe.
    const regla = () => ({ message: 'No coinciden.', path: ['confirmacion'] });
    const antes = z3
      .object({ contrasena: z3.string().min(10, 'Corta.'), confirmacion: z3.string() })
      .refine(coinciden, regla());
    const ahora = z
      .object({ contrasena: z.string().min(10, 'Corta.'), confirmacion: z.string() })
      .refine(coinciden, regla());
    const mensajes = (r: {
      success: boolean;
      error?: { issues: { path: PropertyKey[]; message: string }[] };
    }) => (r.success ? [] : (r.error?.issues ?? []).map((i) => `${i.path.join('.')}: ${i.message}`));
    for (const valor of [
      { contrasena: 'corta', confirmacion: 'otra' },
      { contrasena: 'suficientemente-larga', confirmacion: 'otra' },
      { contrasena: 'suficientemente-larga', confirmacion: 'suficientemente-larga' },
    ]) {
      expect(mensajes(ahora.safeParse(valor) as never)).toEqual(mensajes(antes.safeParse(valor) as never));
    }
  });
});
