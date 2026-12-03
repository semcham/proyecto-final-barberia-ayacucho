import { z } from 'zod';

// Validación de formularios con zod 4 (migración desde zod 3.25 por el aviso GHSA-mrhx-c7xc-m3w5). Todos los esquemas
// importan `z` de aquí, no de 'zod', para que lo de este módulo valga en la aplicación y en las pruebas.
//
// La migración no debe cambiar lo que ve la persona ni lo que se acepta. Por eso, en un solo lugar:
// 1. Los mensajes por defecto (de las reglas sin mensaje propio, como `.max(254)`) siguen siendo los de zod 3,
//    porque zod 4 cambió su texto. Solo se cubren los tipos de error que estos formularios pueden producir; el resto
//    queda con el mensaje de zod 4.
// 2. El correo se valida con la misma expresión regular de `z.string().email()` de zod 3: la de zod 4 es otra.
// 3. Los minutos (campos numéricos con `z.coerce.number()`): zod 4 rechaza `Infinity` como tipo inválido, y zod 3 lo
//    aceptaba como número y fallaba en `.int()`; se conserva el mensaje de zod 3.

/** Nombre del tipo recibido, como `getParsedType` de zod 3 (para "Expected string, received number"). */
function tipoComoZod3(valor: unknown): string {
  if (valor === null) return 'null';
  if (Array.isArray(valor)) return 'array';
  if (valor instanceof Date) return 'date';
  if (valor instanceof Map) return 'map';
  if (valor instanceof Set) return 'set';
  if (valor instanceof Promise) return 'promise';
  if (typeof valor === 'number') return Number.isNaN(valor) ? 'nan' : 'number';
  return typeof valor;
}

/** Valores de una lista como `util.joinValues` de zod 3: `'a' | 'b'`. */
const unirValores = (valores: readonly unknown[]) =>
  valores.map((v) => (typeof v === 'string' ? `'${v}'` : String(v))).join(' | ');

/** Mensajes por defecto de zod 3 (en inglés, como estaban) para las reglas sin mensaje propio. */
const mensajeComoZod3: z.core.$ZodErrorMap = (issue) => {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined
        ? 'Required'
        : `Expected ${issue.expected}, received ${tipoComoZod3(issue.input)}`;
    case 'too_small': {
      const minimo = String(issue.minimum);
      if (issue.origin === 'string')
        return `String must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at least' : 'over'} ${minimo} character(s)`;
      if (issue.origin === 'array')
        return `Array must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at least' : 'more than'} ${minimo} element(s)`;
      if (issue.origin === 'number' || issue.origin === 'int')
        return `Number must be ${issue.exact ? 'exactly equal to ' : issue.inclusive ? 'greater than or equal to ' : 'greater than '}${minimo}`;
      return undefined;
    }
    case 'too_big': {
      const maximo = String(issue.maximum);
      if (issue.origin === 'string')
        return `String must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at most' : 'under'} ${maximo} character(s)`;
      if (issue.origin === 'array')
        return `Array must contain ${issue.exact ? 'exactly' : issue.inclusive ? 'at most' : 'less than'} ${maximo} element(s)`;
      if (issue.origin === 'number' || issue.origin === 'int')
        return `Number must be ${issue.exact ? 'exactly' : issue.inclusive ? 'less than or equal to' : 'less than'} ${maximo}`;
      return undefined;
    }
    case 'invalid_value':
      return issue.values.length === 1
        ? `Invalid literal value, expected ${JSON.stringify(issue.values[0])}`
        : `Invalid enum value. Expected ${unirValores(issue.values)}, received '${String(issue.input)}'`;
    case 'custom':
      return 'Invalid input';
    default:
      return undefined;
  }
};

z.config({ customError: mensajeComoZod3 });

export { z };

/** La expresión regular de `z.string().email()` de zod 3.25. */
const CORREO_ZOD3 = /^(?!\.)(?!.*\.\.)([A-Z0-9_'+\-.]*)[A-Z0-9_+-]@([A-Z0-9][A-Z0-9-]*\.)+[A-Z]{2,}$/i;

/** Correo válido con la misma regla que zod 3 y el mensaje dado. */
export const correoValido = (mensaje: string) => z.email({ pattern: CORREO_ZOD3, error: mensaje });

/** Casilla que debe estar marcada (`true`), con el mismo mensaje para cualquier otro valor. */
export const casillaMarcada = (mensaje: string) => z.literal(true, { error: mensaje });

/**
 * Minutos escritos en un campo numérico: el número del campo (`z.coerce.number()`), entero. `mensajeTipo` es para un
 * valor que no es número; `mensajeEntero`, para uno con decimales. Un valor infinito (por ejemplo "1e999") recibe
 * `mensajeEntero`, como en zod 3. Los rangos se agregan con `.min()` y `.max()`. El tipo de entrada es `number`, como
 * en zod 3 (en zod 4 sería `unknown` y cambiaría los tipos del formulario).
 */
export const minutosDelCampo = (mensajeTipo: string, mensajeEntero: string) =>
  z.coerce
    .number<number>({
      error: (issue) =>
        issue.code === 'invalid_type' && (issue.input === Infinity || issue.input === -Infinity)
          ? mensajeEntero
          : mensajeTipo,
    })
    .int(mensajeEntero);
