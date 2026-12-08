/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En Docker Compose la API se atiende por el balanceador "nginx" (006, ADR-030); fuera de Docker se puede
// cambiar con VITE_API_PROXY (por ejemplo, http://localhost:3000).
const destinoApi = process.env.VITE_API_PROXY ?? 'http://nginx:80';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: { '/api': { target: destinoApi, changeOrigin: true } },
    // En Docker sobre Windows o macOS el volumen montado no avisa los cambios de archivos: se sondean.
    watch: process.env.VITE_SONDEO === 'true' ? { usePolling: true, interval: 300 } : undefined,
  },
  build: {
    rollupOptions: {
      output: {
        // Librerías en archivos propios: cambian poco, así el navegador las reutiliza entre despliegues.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (/[\\/](react|react-dom|scheduler|react-router|react-router-dom)[\\/]/.test(id)) return 'react';
          if (id.includes('@tanstack')) return 'consultas';
          if (/[\\/](zod|react-hook-form|@hookform)[\\/]/.test(id)) return 'formularios';
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.spec.{ts,tsx}'],
    passWithNoTests: true,
    // Las esperas de Testing Library llegan a 10 s (test/setup.ts, pantallas con React.lazy): cada prueba
    // necesita más margen que esas esperas para no cortarse en equipos o CI cargados.
    testTimeout: 30_000,
    // 009 (US6, T087; research R08; FR-029 y FR-030): cobertura con `npm run test:cobertura` (también en la CI). Sin
    // umbral: se mide y se publica tal como sale. Se excluyen los tipos generados de la API (sin código ejecutable) y
    // las propias pruebas.
    coverage: {
      provider: 'v8',
      reporter: ['json-summary', 'text-summary', 'lcov'],
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/api/schema*.d.ts', 'test/**'],
      reportsDirectory: './coverage',
    },
  },
});
