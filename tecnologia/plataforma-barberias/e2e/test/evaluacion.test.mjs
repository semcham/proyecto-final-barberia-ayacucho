// T061 de 009 (US2, FR-015): la evaluación de estabilidad lista cada corrida con sus pasadas, sus fallas y el motivo,
// y concluye "pasan" solo si TODAS las corridas pasaron 5 de 5.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generarEvaluacion } from '../evaluacion.mjs';

function informe(sello, fallas = []) {
  const pruebas = ['a', 'b', 'c', 'd', 'e'].map((t) => {
    const falla = fallas.find((f) => f[0] === t);
    return falla
      ? { titulo: t, archivo: `recorridos/${t}.spec.ts`, estado: 'failed', duracionMs: 10, error: falla[1] }
      : { titulo: t, archivo: `recorridos/${t}.spec.ts`, estado: 'passed', duracionMs: 10 };
  });
  return {
    sello,
    resumen: {
      total: 5,
      pasaron: pruebas.filter((p) => p.estado === 'passed').length,
      fallaron: fallas.length,
      omitidas: 0,
      duracionMs: 50,
    },
    pruebas,
  };
}

test('con todas las corridas en 5 de 5, la conclusión es que pasan en local', () => {
  const md = generarEvaluacion({ fecha: '2026-12-07-1500', corridas: [informe('s1'), informe('s2')] });
  assert.match(md, /\| 1 \| s1 \| 5 de 5 \|/);
  assert.match(md, /2 de 2 corridas locales pasaron 5 de 5/);
  assert.match(md, /Pendiente del responsable: 3 corridas del trabajo `e2e` en GitHub Actions/);
});

test('una corrida con una falla se lista con el recorrido y el motivo, y la conclusión no es "pasan"', () => {
  const md = generarEvaluacion({
    fecha: '2026-12-07-1500',
    corridas: [informe('s1'), informe('s2', [['c', 'Timeout 20000ms esperando "Confirmar cita"']])],
  });
  assert.match(md, /\| 2 \| s2 \| 4 de 5 \| c: Timeout 20000ms esperando "Confirmar cita" \|/);
  assert.match(md, /1 de 2 corridas locales pasaron 5 de 5/);
  assert.match(md, /no se agregan a los `push`/);
});

test('una corrida sin informe cuenta como fallida y lo dice', () => {
  const md = generarEvaluacion({ fecha: 'f', corridas: [informe('s1'), { sello: 's2', faltante: true }] });
  assert.match(md, /\| 2 \| s2 \| sin informe \|/);
  assert.match(md, /1 de 2 corridas locales/);
});
