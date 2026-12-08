import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// 009 (US6, T094; research R08; FR-034 y SC-009): la meta de un requisito (≤ 3 s, ≤ 3 s, ≤ 3 s y p95 ≤ 2 s en la tabla
// de FR-034) se comprueba sobre varias repeticiones, no sobre una sola medición: la mediana (o el p95) debe quedar en
// la meta, y cada repetición bajo un techo de 2 veces la meta, que detecta un cuelgue sin depender de un pico aislado
// del equipo. **La meta no cambia.**
//
// - COBERTURA=1 (la corrida aparte de cobertura, que no cuenta para SC-009): istanbul vuelve el código más lento, así
//   que los tiempos se registran pero no se exigen. Las aserciones de comportamiento de cada repetición siguen activas:
//   un `expect` que falla dentro de `fn` falla igual.
// - MEDIR_METAS=1: cada medición se agrega a evidencia/pruebas-fragiles/<sello>-<prueba>.json (el sello sale de
//   MEDIR_METAS_SELLO o, si falta, de la fecha del día; la carpeta, de MEDIR_METAS_CARPETA si se da).

export interface OpcionesMedirMeta {
  /** Nombre del archivo de prueba, sin `.spec.ts` (por ejemplo, `degradacion-asistente`). */
  prueba: string;
  /** Qué se mide dentro de la prueba. */
  caso: string;
  /** La meta del requisito en ms. No cambia. */
  meta: number;
  repeticiones?: number;
  /** Tope de cada repetición; por defecto, 2 veces la meta. */
  techo?: number;
  /** 50 (mediana, por defecto) o 95 (p95, la meta de 006 SC-005). */
  percentil?: 50 | 95;
  /** Variables de entorno (por defecto, process.env; la prueba unitaria pasa las suyas). */
  entorno?: NodeJS.ProcessEnv;
}

export interface ResultadoMeta {
  prueba: string;
  caso: string;
  meta: number;
  techo: number;
  percentil: 50 | 95;
  repeticiones: number[];
  /** La mediana o el p95 de las repeticiones, en ms. */
  valor: number;
  /** Si la mediana (o el p95) quedó en la meta y ninguna repetición pasó el techo. */
  cumple: boolean;
  /** false con COBERTURA=1: se registraron, pero no se exigieron. */
  tiemposExigidos: boolean;
  fecha: string;
}

/** Percentil con interpolación lineal entre los dos valores vecinos (con 5 valores, la mediana es el del medio). */
export function calcularPercentil(valores: readonly number[], percentil: number): number {
  if (valores.length === 0) throw new Error('calcularPercentil: no hay valores.');
  const ordenados = [...valores].sort((a, b) => a - b);
  const posicion = (percentil / 100) * (ordenados.length - 1);
  const abajo = Math.floor(posicion);
  const arriba = Math.ceil(posicion);
  return ordenados[abajo] + (ordenados[arriba] - ordenados[abajo]) * (posicion - abajo);
}

/** Duración de `fn` en ms (enteros), con su valor. */
export async function cronometrar<T>(fn: () => PromiseLike<T>): Promise<{ ms: number; valor: T }> {
  const inicio = performance.now();
  const valor = await fn();
  return { ms: Math.round(performance.now() - inicio), valor };
}

function selloDelDia(): string {
  const d = new Date();
  const n = (x: number) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}`;
}

function guardarEvidencia(resultado: ResultadoMeta, entorno: NodeJS.ProcessEnv): void {
  const carpeta =
    entorno.MEDIR_METAS_CARPETA ?? resolve(__dirname, '..', '..', '..', 'evidencia', 'pruebas-fragiles');
  const sello = entorno.MEDIR_METAS_SELLO ?? selloDelDia();
  mkdirSync(carpeta, { recursive: true });
  const archivo = join(carpeta, `${sello}-${resultado.prueba}.json`);
  const previo = existsSync(archivo)
    ? (JSON.parse(readFileSync(archivo, 'utf8')) as { prueba: string; entradas: ResultadoMeta[] })
    : { prueba: resultado.prueba, entradas: [] as ResultadoMeta[] };
  previo.entradas.push(resultado);
  writeFileSync(archivo, `${JSON.stringify(previo, null, 2)}\n`);
}

/**
 * Ejecuta `fn` las veces pedidas (cada repetición devuelve los ms que midió, para no contar la preparación ni las
 * consultas de comprobación) y comprueba la meta sobre la mediana o el p95.
 */
export async function medirMeta(
  fn: (repeticion: number) => Promise<number>,
  opciones: OpcionesMedirMeta,
): Promise<ResultadoMeta> {
  const entorno = opciones.entorno ?? process.env;
  const repeticiones = opciones.repeticiones ?? 5;
  const percentil = opciones.percentil ?? 50;
  if (!(opciones.meta > 0)) throw new Error(`medirMeta: la meta debe ser mayor que 0 (${opciones.meta}).`);
  if (!Number.isInteger(repeticiones) || repeticiones < 1) {
    throw new Error(`medirMeta: el número de repeticiones debe ser un entero positivo (${repeticiones}).`);
  }
  const techo = opciones.techo ?? 2 * opciones.meta;

  const medidas: number[] = [];
  // Una tras otra: en paralelo se esperarían entre sí y la meta mediría otra cosa.
  for (let i = 0; i < repeticiones; i += 1) medidas.push(Math.round(await fn(i)));

  const valor = Math.round(calcularPercentil(medidas, percentil) * 10) / 10;
  const sobreElTecho = medidas.filter((ms) => ms > techo);
  const tiemposExigidos = entorno.COBERTURA !== '1';
  const resultado: ResultadoMeta = {
    prueba: opciones.prueba,
    caso: opciones.caso,
    meta: opciones.meta,
    techo,
    percentil,
    repeticiones: medidas,
    valor,
    cumple: valor <= opciones.meta && sobreElTecho.length === 0,
    tiemposExigidos,
    fecha: new Date().toISOString(),
  };
  console.info(`medirMeta · ${opciones.prueba} · ${opciones.caso}`, {
    [percentil === 50 ? 'medianaMs' : 'p95Ms']: valor,
    metaMs: opciones.meta,
    repeticionesMs: medidas,
    exigido: tiemposExigidos,
  });
  if (entorno.MEDIR_METAS === '1') guardarEvidencia(resultado, entorno);

  if (tiemposExigidos) {
    const nombre = percentil === 50 ? 'la mediana' : 'el p95';
    if (valor > opciones.meta) {
      throw new Error(
        `${opciones.prueba} · ${opciones.caso}: ${nombre} de ${repeticiones} repeticiones (${valor} ms) supera la meta de ${opciones.meta} ms. Repeticiones: [${medidas.join(', ')}] ms.`,
      );
    }
    if (sobreElTecho.length > 0) {
      throw new Error(
        `${opciones.prueba} · ${opciones.caso}: ${sobreElTecho.length} repetición(es) superan el techo de ${techo} ms (${sobreElTecho.join(', ')} ms), aunque ${nombre} (${valor} ms) cumple la meta. Repeticiones: [${medidas.join(', ')}] ms.`,
      );
    }
  }
  return resultado;
}
