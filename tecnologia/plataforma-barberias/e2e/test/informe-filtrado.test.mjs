// T052 de 009 (US2; research R01 y R05, análisis A6): el informe JSON de Playwright que se versiona es un filtro del
// crudo. Conserva solo título, archivo, estado, duración y mensaje de error, con tokens y correos enmascarados.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enmascarar, filtrarInforme, escribirInformeFiltrado } from '../informe-filtrado.mjs';

const JWT =
  'eyJhbGciOiJFUzI1NiIsImtpZCI6ImRldi0xIn0.eyJzdWIiOiIxMjMiLCJyb2wiOiJDTElFTlRFIn0.c2lnbmF0dXJhLWZhbHNh';

/** Un informe crudo de ejemplo con la forma del reporter `json` de Playwright 1.65. */
function crudo() {
  return {
    config: { version: '1.65.1', rootDir: '/e2e' },
    suites: [
      {
        title: 'recorridos/reserva-cancelacion.spec.ts',
        file: 'recorridos/reserva-cancelacion.spec.ts',
        specs: [
          {
            title: 'un cliente reserva y cancela',
            file: 'recorridos/reserva-cancelacion.spec.ts',
            line: 10,
            tests: [
              {
                projectName: 'recorridos',
                status: 'unexpected',
                results: [
                  {
                    status: 'failed',
                    duration: 4321,
                    error: {
                      message: `\u001b[31mError:\u001b[39m Authorization: Bearer ${JWT} para e2e-abc@ejemplo.test en /verificar#AbCdEfGhIjKlMnOpQrStUvWx y otpauth://totp/Barberias:x?secret=JBSWY3DPEHPK3PXP`,
                      stack: 'Error: …\n    at /e2e/recorridos/reserva-cancelacion.spec.ts:20:5',
                    },
                    errors: [{ message: 'otro' }],
                    stdout: [{ text: `token ${JWT}` }],
                    stderr: [{ text: 'set-cookie: refresh=abc' }],
                    attachments: [{ name: 'trace', path: '/evidencia/e2e/no-versionado/x/trace.zip' }],
                  },
                ],
              },
            ],
          },
        ],
        suites: [
          {
            title: 'anidada',
            file: 'recorridos/reserva-cancelacion.spec.ts',
            specs: [
              {
                title: 'otra prueba',
                file: 'recorridos/reserva-cancelacion.spec.ts',
                tests: [
                  {
                    projectName: 'recorridos',
                    status: 'expected',
                    results: [{ status: 'passed', duration: 1000, attachments: [], stdout: [], stderr: [] }],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    errors: [],
    stats: {
      startTime: '2026-12-07T15:00:00.000Z',
      duration: 6000,
      expected: 1,
      unexpected: 1,
      flaky: 0,
      skipped: 0,
    },
  };
}

test('conserva solo título, archivo, estado, duración y error de cada prueba, también de las suites anidadas', () => {
  const filtrado = filtrarInforme(crudo());
  assert.equal(filtrado.pruebas.length, 2);
  const [fallida, pasada] = filtrado.pruebas;
  assert.deepEqual(
    Object.keys(fallida).sort(),
    ['archivo', 'duracionMs', 'error', 'estado', 'titulo'].sort(),
  );
  assert.equal(fallida.titulo, 'un cliente reserva y cancela');
  assert.equal(fallida.archivo, 'recorridos/reserva-cancelacion.spec.ts');
  assert.equal(fallida.estado, 'failed');
  assert.equal(fallida.duracionMs, 4321);
  assert.deepEqual(Object.keys(pasada).sort(), ['archivo', 'duracionMs', 'estado', 'titulo'].sort());
  assert.equal(pasada.titulo, 'anidada › otra prueba');
  assert.equal(pasada.estado, 'passed');
});

test('cuenta el resumen a partir de las pruebas', () => {
  const { resumen } = filtrarInforme(crudo());
  assert.deepEqual(resumen, { total: 2, pasaron: 1, fallaron: 1, omitidas: 0, duracionMs: 6000 });
  assert.equal(filtrarInforme(crudo()).herramienta.version, '1.65.1');
});

test('enmascara JWT, Bearer, otpauth, tokens de enlaces y correos, y quita los códigos de color', () => {
  const { pruebas } = filtrarInforme(crudo());
  const error = pruebas[0].error;
  assert.doesNotMatch(error, /eyJ/);
  assert.doesNotMatch(error, /otpauth:\/\//);
  assert.doesNotMatch(error, /JBSWY3DPEHPK3PXP/);
  assert.doesNotMatch(error, /@ejemplo\.test/);
  assert.doesNotMatch(error, /AbCdEfGhIjKlMnOpQrStUvWx/);
  assert.doesNotMatch(error, /\u001b\[/);
  assert.match(error, /Bearer \[oculto\]/);
  assert.match(error, /\[correo\]/);
  assert.equal(enmascarar('token=abcDEF123456789012345&x=1'), 'token=[oculto]&x=1');
});

test('no conserva adjuntos, salida estándar, salida de error, pila ni configuración', () => {
  const texto = JSON.stringify(filtrarInforme(crudo()));
  for (const prohibido of [
    'trace.zip',
    'set-cookie',
    'stdout',
    'stderr',
    'attachments',
    'rootDir',
    'stack',
    'at /e2e',
  ]) {
    assert.ok(!texto.includes(prohibido), `no debe aparecer «${prohibido}»`);
  }
});

test('escribe el informe filtrado en <destino>/<sello>-corrida/informe.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'e2e-filtrado-'));
  const origen = join(dir, 'crudo.json');
  writeFileSync(origen, JSON.stringify(crudo()));
  const ruta = escribirInformeFiltrado({
    crudo: origen,
    destino: join(dir, 'evidencia'),
    sello: '2026-12-07-1000',
  });
  assert.equal(ruta, join(dir, 'evidencia', '2026-12-07-1000-corrida', 'informe.json'));
  const escrito = JSON.parse(readFileSync(ruta, 'utf8'));
  assert.equal(escrito.pruebas.length, 2);
  assert.equal(escrito.sello, '2026-12-07-1000');
});
