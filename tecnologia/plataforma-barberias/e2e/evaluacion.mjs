// T061 de 009 (US2, FR-015): evidencia/e2e/<fecha>-evaluacion.md a partir de los informes filtrados de N corridas
// seguidas. Lo llaman e2e/estabilidad.sh y .ps1 en el equipo (Node 22), con las rutas de los informes.
//
// Uso: node e2e/evaluacion.mjs <fecha> <sello 1> [<sello 2> …]   (lee evidencia/e2e/<sello>-corrida/informe.json)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const una = (texto) => String(texto).replace(/\s+/g, ' ').replace(/\|/g, '/').trim().slice(0, 300);

/** @param {{ fecha: string, corridas: ({ sello: string, faltante?: boolean } & Record<string, any>)[] }} o */
export function generarEvaluacion({ fecha, corridas }) {
  const filas = corridas.map((c, i) => {
    if (c.faltante)
      return {
        n: i + 1,
        sello: c.sello,
        ok: false,
        texto: `| ${i + 1} | ${c.sello} | sin informe | La corrida no dejó informe filtrado. |`,
      };
    const fallas = c.pruebas.filter((p) => p.estado !== 'passed');
    const ok = fallas.length === 0 && c.resumen.total > 0;
    const motivos = fallas.map((p) => `${p.titulo}: ${una(p.error ?? p.estado)}`).join('; ') || '—';
    return {
      n: i + 1,
      sello: c.sello,
      ok,
      texto: `| ${i + 1} | ${c.sello} | ${c.resumen.pasaron} de ${c.resumen.total} | ${motivos} |`,
    };
  });
  const buenas = filas.filter((f) => f.ok).length;
  const todas = buenas === filas.length && filas.length > 0;
  return [
    `# Evaluación de estabilidad de los recorridos E2E (${fecha})`,
    '',
    'Corridas seguidas en local, en la copia de verificación, con `retries: 0` y un solo worker. Informes filtrados en',
    '`evidencia/e2e/<sello>-corrida/informe.json`.',
    '',
    '| Corrida | Sello | Recorridos que pasaron | Fallas y motivo |',
    '| --- | --- | --- | --- |',
    ...filas.map((f) => f.texto),
    '',
    `**Local:** ${buenas} de ${filas.length} corridas locales pasaron 5 de 5.`,
    '',
    '**CI:** Pendiente del responsable: 3 corridas del trabajo `e2e` en GitHub Actions (lanzado a mano), con su enlace y',
    'su resultado.',
    '',
    todas
      ? '**Decisión (local):** las corridas locales pasan. Si las 3 del CI también pasan, el trabajo `e2e` se agrega a los `push` de `main` en un commit aparte del responsable; si no, queda como comando manual (FR-015).'
      : '**Decisión:** las corridas locales no pasaron todas: los recorridos no se agregan a los `push` y siguen como comando manual (FR-015).',
    '',
  ].join('\n');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [fecha, ...sellos] = process.argv.slice(2);
  if (!fecha || sellos.length === 0) {
    console.error('Uso: node e2e/evaluacion.mjs <fecha> <sello 1> [<sello 2> …]');
    process.exit(1);
  }
  const raiz = 'evidencia/e2e';
  const corridas = sellos.map((sello) => {
    const ruta = join(raiz, `${sello}-corrida`, 'informe.json');
    return existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : { sello, faltante: true };
  });
  const destino = join(raiz, `${fecha}-evaluacion.md`);
  writeFileSync(destino, generarEvaluacion({ fecha, corridas }));
  console.log(`Evaluación: ${destino}`);
}
