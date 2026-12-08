import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { calcularPercentil, medirMeta } from '../../helpers/medir-meta';

// 009 (US6, T094; research R08; FR-034): la meta de un requisito se comprueba con la mediana (o el p95) de varias
// repeticiones, y cada repetición con un techo de 2 veces la meta. La meta nunca cambia. Con COBERTURA=1 los tiempos
// se registran pero no se exigen; las aserciones de comportamiento de la prueba siguen activas. Con MEDIR_METAS=1 las
// repeticiones se guardan en evidencia/pruebas-fragiles/.

/** Una función que "mide" devolviendo los tiempos dados, uno por repetición. */
function tiempos(...ms: number[]): { fn: (i: number) => Promise<number>; llamadas: number[] } {
  const llamadas: number[] = [];
  return {
    llamadas,
    fn: async (i: number) => {
      llamadas.push(i);
      return ms[i];
    },
  };
}

const BASE = { prueba: 'prueba-unitaria', caso: 'caso', meta: 3000 };

describe('medirMeta', () => {
  const sinVariables = { COBERTURA: undefined, MEDIR_METAS: undefined } as NodeJS.ProcessEnv;

  beforeEach(() => jest.spyOn(console, 'info').mockImplementation(() => undefined));
  afterEach(() => jest.restoreAllMocks());

  it('repite 5 veces por defecto y devuelve la mediana y cada repetición', async () => {
    const t = tiempos(2900, 100, 3100, 200, 2950);
    const r = await medirMeta(t.fn, { ...BASE, entorno: sinVariables });
    expect(t.llamadas).toEqual([0, 1, 2, 3, 4]);
    expect(r.repeticiones).toEqual([2900, 100, 3100, 200, 2950]);
    expect(r.valor).toBe(2900);
    expect(r.percentil).toBe(50);
    expect(r.techo).toBe(6000);
    expect(r.cumple).toBe(true);
    expect(r.tiemposExigidos).toBe(true);
  });

  it('una repetición por encima de la meta, pero bajo el techo, no la hace fallar si la mediana cumple', async () => {
    const r = await medirMeta(tiempos(3200, 1000, 1000, 1000, 5900).fn, { ...BASE, entorno: sinVariables });
    expect(r.valor).toBe(1000);
    expect(r.cumple).toBe(true);
  });

  it('falla si la mediana supera la meta, y el mensaje trae la cifra real', async () => {
    await expect(
      medirMeta(tiempos(3100, 3200, 3050, 100, 200).fn, { ...BASE, entorno: sinVariables }),
    ).rejects.toThrow(/mediana.*3050 ms.*meta de 3000 ms/);
  });

  it('falla si una repetición supera el techo, aunque la mediana cumpla (detecta un cuelgue)', async () => {
    await expect(
      medirMeta(tiempos(100, 100, 100, 100, 6001).fn, { ...BASE, entorno: sinVariables }),
    ).rejects.toThrow(/techo de 6000 ms/);
  });

  it('con percentil 95 compara el p95 de las repeticiones', async () => {
    const valores = Array.from({ length: 20 }, (_, i) => (i === 19 ? 2500 : 100 + i));
    const r = await medirMeta(async (i) => valores[i], {
      ...BASE,
      meta: 2000,
      repeticiones: 20,
      percentil: 95,
      entorno: sinVariables,
    });
    expect(r.percentil).toBe(95);
    expect(r.valor).toBeCloseTo(calcularPercentil(valores, 95), 1);
    expect(r.valor).toBeLessThanOrEqual(2000);
  });

  it('calcularPercentil: mediana exacta con 5 valores e interpolación lineal en el p95', () => {
    expect(calcularPercentil([5, 1, 4, 2, 3], 50)).toBe(3);
    expect(calcularPercentil([1, 2, 3, 4], 50)).toBe(2.5);
    expect(calcularPercentil([10, 20, 30, 40, 50], 95)).toBe(48);
  });

  it('con COBERTURA=1 registra los tiempos pero no los exige', async () => {
    const r = await medirMeta(tiempos(9000, 9000, 9000, 9000, 9000).fn, {
      ...BASE,
      entorno: { COBERTURA: '1' } as NodeJS.ProcessEnv,
    });
    expect(r.tiemposExigidos).toBe(false);
    expect(r.cumple).toBe(false);
    expect(r.repeticiones).toEqual([9000, 9000, 9000, 9000, 9000]);
  });

  it('con COBERTURA=1 una aserción de comportamiento dentro de la repetición sigue fallando', async () => {
    await expect(
      medirMeta(
        async () => {
          expect(503).toBe(200);
          return 10;
        },
        { ...BASE, entorno: { COBERTURA: '1' } as NodeJS.ProcessEnv },
      ),
    ).rejects.toThrow();
  });

  it('rechaza una meta o un número de repeticiones no válidos', async () => {
    await expect(medirMeta(async () => 1, { ...BASE, meta: 0, entorno: sinVariables })).rejects.toThrow(
      /meta/,
    );
    await expect(
      medirMeta(async () => 1, { ...BASE, repeticiones: 0, entorno: sinVariables }),
    ).rejects.toThrow(/repeticiones/);
  });

  it('con MEDIR_METAS=1 guarda las repeticiones en <carpeta>/<sello>-<prueba>.json, una entrada por llamada', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'medir-metas-'));
    try {
      const entorno = {
        MEDIR_METAS: '1',
        MEDIR_METAS_CARPETA: carpeta,
        MEDIR_METAS_SELLO: '2026-12-08-0900',
      } as NodeJS.ProcessEnv;
      await medirMeta(tiempos(1, 2, 3, 4, 5).fn, { ...BASE, caso: 'uno', entorno });
      await medirMeta(tiempos(6, 7, 8, 9, 10).fn, { ...BASE, caso: 'dos', entorno });
      expect(readdirSync(carpeta)).toEqual(['2026-12-08-0900-prueba-unitaria.json']);
      const guardado = JSON.parse(
        readFileSync(join(carpeta, '2026-12-08-0900-prueba-unitaria.json'), 'utf8'),
      );
      expect(guardado.prueba).toBe('prueba-unitaria');
      expect(guardado.entradas.map((e: { caso: string }) => e.caso)).toEqual(['uno', 'dos']);
      expect(guardado.entradas[0]).toMatchObject({
        meta: 3000,
        techo: 6000,
        percentil: 50,
        repeticiones: [1, 2, 3, 4, 5],
        valor: 3,
        cumple: true,
        tiemposExigidos: true,
      });
    } finally {
      rmSync(carpeta, { recursive: true, force: true });
    }
  });

  it('sin MEDIR_METAS no escribe nada', async () => {
    const carpeta = mkdtempSync(join(tmpdir(), 'medir-metas-'));
    try {
      await medirMeta(tiempos(1, 2, 3, 4, 5).fn, {
        ...BASE,
        entorno: { MEDIR_METAS_CARPETA: carpeta } as NodeJS.ProcessEnv,
      });
      expect(readdirSync(carpeta)).toEqual([]);
    } finally {
      rmSync(carpeta, { recursive: true, force: true });
    }
  });
});
