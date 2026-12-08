import type { Config } from 'jest';
import { opcionesDeCobertura } from './jest.cobertura-opciones';

// Pruebas de integración y de contrato contra PostgreSQL real (RLS activo).
// La base la levanta test/helpers/test-db.ts: Testcontainers o, si existe
// TEST_DATABASE_ADMIN_URL, un PostgreSQL ya disponible (ver test/helpers/test-db.ts).
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testMatch: ['<rootDir>/test/integration/**/*.spec.ts', '<rootDir>/test/contract/**/*.spec.ts'],
  // 010 (T072, research R07): la medición de tiempos de SC-005 no es parte de test:int; corre con test:medicion.
  testPathIgnorePatterns: ['/node_modules/', '\\.medicion\\.spec\\.ts$'],
  globalSetup: '<rootDir>/test/helpers/global-setup.ts',
  globalTeardown: '<rootDir>/test/helpers/global-teardown.ts',
  setupFiles: ['reflect-metadata', '<rootDir>/test/helpers/entorno.ts'],
  testTimeout: 60_000,
  clearMocks: true,
  // 009 (US6, T086): opciones de cobertura para la corrida aparte (`npm run test:cobertura`, con COBERTURA=1). En la
  // CI la integración no lleva cobertura. Sin umbral.
  ...opcionesDeCobertura,
};

export default config;
