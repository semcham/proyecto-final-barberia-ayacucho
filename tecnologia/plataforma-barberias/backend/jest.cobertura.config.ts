import type { Config } from 'jest';
import { opcionesDeCobertura } from './jest.cobertura-opciones';
import unidad from './jest.config';
import integracion from './jest.int.config';

// 009 (US6, T086 y T108; research R08, análisis A4): cobertura del backend con la unidad y la integración en una sola
// corrida (`npm run test:cobertura`), con un informe único. Es una corrida APARTE: istanbul instrumenta el código y lo
// vuelve más lento, así que con COBERTURA=1 `medirMeta` registra los tiempos de las metas pero no los exige. Todas
// las aserciones de comportamiento siguen activas. Esta corrida no cuenta para SC-009 (las 3 corridas sin cobertura).
// Sin umbral (FR-030). En la CI la integración no lleva cobertura: este archivo solo se usa en local.
process.env.COBERTURA = '1';

/** La configuración de un proyecto sin las opciones de cobertura, que en `projects` son de la corrida entera. */
function sinCobertura(config: Config): Config {
  const copia: Config = { ...config };
  delete copia.collectCoverageFrom;
  delete copia.coveragePathIgnorePatterns;
  delete copia.coverageReporters;
  delete copia.coverageDirectory;
  delete copia.testTimeout;
  return copia;
}

const config: Config = {
  projects: [
    { ...sinCobertura(unidad), displayName: 'unidad' },
    { ...sinCobertura(integracion), displayName: 'integracion' },
  ],
  // El de la integración (60 s): con la instrumentación, las pruebas tardan más.
  testTimeout: integracion.testTimeout,
  collectCoverage: true,
  ...opcionesDeCobertura,
};

export default config;
