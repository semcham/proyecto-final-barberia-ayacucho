import type { Config } from 'jest';

// 009 (US6, T086; research R08; FR-029 y FR-030): opciones de cobertura compartidas por jest.config.ts (unidad, y
// `npm test -- --coverage` en la CI), jest.int.config.ts y jest.cobertura.config.ts (unidad e integración juntas).
// Sin umbral: la cobertura se mide y se publica tal como sale, nunca hace fallar una corrida.
//
// Qué se excluye y por qué (se escribe también en evidencia/cobertura/<fecha>-backend/resumen.md):
// - solo se instrumenta src/: test/, simulador-pagos/, simulador-whatsapp/, scripts/ y migrations/ quedan fuera
//   (pruebas, simuladores de desarrollo, scripts de demostración y migraciones: las migraciones se prueban por
//   integración, pero no son lógica que se cubra);
// - los archivos de declaraciones de tipos (*.d.ts), que no tienen código ejecutable.
export const EXCLUSIONES_DE_COBERTURA = [
  'test/',
  'simulador-pagos/',
  'simulador-whatsapp/',
  'scripts/',
  'migrations/',
  '**/*.d.ts',
] as const;

export const opcionesDeCobertura: Pick<
  Config,
  'collectCoverageFrom' | 'coveragePathIgnorePatterns' | 'coverageReporters' | 'coverageDirectory'
> = {
  collectCoverageFrom: ['<rootDir>/src/**/*.ts', '!**/*.d.ts'],
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '<rootDir>/test/',
    '<rootDir>/simulador-pagos/',
    '<rootDir>/simulador-whatsapp/',
    '<rootDir>/scripts/',
    '<rootDir>/migrations/',
  ],
  coverageReporters: ['json-summary', 'text-summary', 'lcov'],
  coverageDirectory: '<rootDir>/coverage',
};
