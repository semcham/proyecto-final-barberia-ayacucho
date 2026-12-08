import type { Config } from 'jest';
import { opcionesDeCobertura } from './jest.cobertura-opciones';

// Pruebas unitarias: dominio y aplicación sin infraestructura (sin base de datos).
const config: Config = {
  rootDir: '.',
  testEnvironment: 'node',
  transform: { '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.json' }] },
  moduleFileExtensions: ['ts', 'js', 'json'],
  testMatch: ['<rootDir>/test/unit/**/*.spec.ts'],
  setupFiles: ['reflect-metadata'],
  clearMocks: true,
  // 009 (US6, T086): `npm test -- --coverage` (la CI) usa estas opciones. Sin umbral.
  ...opcionesDeCobertura,
};

export default config;
