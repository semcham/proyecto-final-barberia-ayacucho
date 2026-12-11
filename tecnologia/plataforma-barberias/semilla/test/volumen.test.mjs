// T114 de 009 (US5; research R07, análisis M4): el generador del volumen.
// - Las franjas no solapan las citas de un mismo barbero ni de un mismo cliente dentro de una barbería (las
//   restricciones de exclusión de la migración 0011), tampoco al acumular (52 000 → 130 000 → 260 000).
// - El total pedido se reparte entre las barberías sin perder ni sumar citas.
// - Una muestra cuyo ritmo proyecta más de 45 minutos termina con el código 7 y propone el mayor múltiplo de 52 000
//   que cabe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CODIGO_PROYECCION,
  DURACION_MIN,
  evaluarMuestra,
  franja,
  generarFranjas,
  repartir,
} from '../volumen.mjs';

const BARBEROS = ['b1', 'b2', 'b3', 'b4', 'b5'];
const CLIENTES = ['c1', 'c2', 'c3', 'c4', 'c5'];

/** Minuto absoluto de inicio de una franja, contado desde el día ancla. */
const inicio = (f) => f.dia * 1440 + f.minuto;

function sinSolapes(franjas, clave) {
  const porDueno = new Map();
  for (const f of franjas) {
    const lista = porDueno.get(f[clave]) ?? [];
    lista.push(inicio(f));
    porDueno.set(f[clave], lista);
  }
  for (const [dueno, inicios] of porDueno) {
    inicios.sort((a, b) => a - b);
    for (let i = 1; i < inicios.length; i++) {
      assert.ok(
        inicios[i] - inicios[i - 1] >= DURACION_MIN,
        `${clave} ${dueno}: citas a los minutos ${inicios[i - 1]} y ${inicios[i]} se solapan`,
      );
    }
  }
}

test('ningún barbero ni cliente tiene dos citas que se solapen (3 120 citas, pasado y futuro)', () => {
  const franjas = generarFranjas({ desde: 0, cantidad: 3120, barberos: BARBEROS, clientes: CLIENTES });
  assert.equal(franjas.length, 3120);
  sinSolapes(franjas, 'barbero');
  sinSolapes(franjas, 'cliente');
  assert.ok(
    franjas.some((f) => f.dia < 0),
    'hay citas pasadas (para los reportes)',
  );
  assert.ok(
    franjas.some((f) => f.dia > 0),
    'hay citas futuras (para los horarios libres)',
  );
  assert.ok(
    franjas.every((f) => f.dia !== 0),
    'el día de hoy queda libre',
  );
});

test('al acumular, las citas nuevas no chocan con las que ya estaban', () => {
  const primeras = generarFranjas({ desde: 0, cantidad: 1040, barberos: BARBEROS, clientes: CLIENTES });
  const nuevas = generarFranjas({ desde: 1040, cantidad: 1560, barberos: BARBEROS, clientes: CLIENTES });
  const todas = [...primeras, ...nuevas];
  sinSolapes(todas, 'barbero');
  sinSolapes(todas, 'cliente');
  const claves = new Set(todas.map((f) => `${f.barbero}|${inicio(f)}`));
  assert.equal(claves.size, todas.length, 'ninguna franja se repite');
});

test('las citas futuras quedan activas y las pasadas cerradas, como en una barbería real', () => {
  for (let i = 0; i < 400; i++) {
    const f = franja(i, { barberos: BARBEROS, clientes: CLIENTES });
    if (f.dia > 0) assert.ok(['PENDIENTE', 'CONFIRMADA'].includes(f.estado), `${i}: ${f.estado}`);
    else assert.ok(['COMPLETADA', 'CANCELADA', 'NO_ASISTIO'].includes(f.estado), `${i}: ${f.estado}`);
  }
});

test('con menos clientes que barberos se niega (un cliente quedaría en dos sillas a la vez)', () => {
  assert.throws(
    () => generarFranjas({ desde: 0, cantidad: 10, barberos: BARBEROS, clientes: ['c1', 'c2'] }),
    /clientes/,
  );
});

test('reparte el total pedido entre las barberías, sin perder ni sumar citas', () => {
  for (const [total, n] of [
    [52_000, 50],
    [130_000, 50],
    [260_000, 50],
    [7, 3],
    [0, 4],
  ]) {
    const partes = repartir(total, n);
    assert.equal(partes.length, n);
    assert.equal(
      partes.reduce((s, x) => s + x, 0),
      total,
    );
    assert.ok(Math.max(...partes) - Math.min(...partes) <= 1, 'reparto parejo');
  }
});

test('una muestra que proyecta más de 45 minutos termina con el código 7 y propone el mayor múltiplo de 52 000', () => {
  // 10 000 citas en 60 s → 260 000 citas tardarían 26 min: cabe.
  const cabe = evaluarMuestra({
    muestraCitas: 10_000,
    muestraMs: 60_000,
    objetivo: 260_000,
    yaCargadas: 10_000,
  });
  assert.equal(cabe.codigo, 0);
  assert.ok(cabe.minutosProyectados < 45);

  // 10 000 citas en 180 s → quedan 250 000 por cargar: 75 min. No cabe.
  const lenta = evaluarMuestra({
    muestraCitas: 10_000,
    muestraMs: 180_000,
    objetivo: 260_000,
    yaCargadas: 10_000,
  });
  assert.equal(lenta.codigo, CODIGO_PROYECCION);
  assert.equal(CODIGO_PROYECCION, 7);
  assert.ok(lenta.minutosProyectados > 45);
  // En 45 min caben 150 000 más: con las 10 000 ya cargadas, 160 000; el mayor múltiplo de 52 000 es 156 000.
  assert.equal(lenta.propuesta, 156_000);
  assert.equal(lenta.propuesta % 52_000, 0);
  assert.match(lenta.mensaje, /156000|156 000/);
});

test('si ni siquiera 52 000 cabe, la propuesta es 0 y lo dice', () => {
  // 120 ms por cita: las 42 000 que faltan tardarían 84 min; en 45 min caben 22 500 más (32 500 en total).
  const r = evaluarMuestra({
    muestraCitas: 10_000,
    muestraMs: 1_200_000,
    objetivo: 52_000,
    yaCargadas: 10_000,
  });
  assert.equal(r.codigo, CODIGO_PROYECCION);
  assert.equal(r.propuesta, 0);
  assert.match(r.mensaje, /ningún múltiplo/);
});
