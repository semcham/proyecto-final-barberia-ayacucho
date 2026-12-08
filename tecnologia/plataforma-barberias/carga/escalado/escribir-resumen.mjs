#!/usr/bin/env node
// T079 de 009 (US4; research R06): escribe resumen.md de una medición de PR03 con el crudo.json de k6 y el eventos.json
// del script del alta. Lo llama carga/escalado/agregar-instancia.(sh|ps1) al terminar; también se puede volver a
// ejecutar a mano sobre una carpeta guardada (el resultado es el mismo: no mide nada).
//
//   node carga/escalado/escribir-resumen.mjs --carpeta evidencia/carga/<fecha>-escalado-pr03 [--tasa 40] [--duracion 4m]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { generarResumenEscalado } from './resumen-escalado.mjs';

const argumentos = process.argv.slice(2);
const opcion = (nombre) => {
  const i = argumentos.indexOf(`--${nombre}`);
  return i >= 0 ? argumentos[i + 1] : undefined;
};

const carpeta = opcion('carpeta');
if (!carpeta) {
  console.error(
    'Uso: node carga/escalado/escribir-resumen.mjs --carpeta evidencia/carga/<carpeta> [--tasa N] [--duracion D]',
  );
  process.exit(2);
}
const crudo = join(carpeta, 'crudo.json');
const eventos = join(carpeta, 'eventos.json');
for (const archivo of [crudo, eventos]) {
  if (!existsSync(archivo)) {
    console.error(`Falta ${archivo}: no se escribe el resumen.`);
    process.exit(1);
  }
}

const resumen = generarResumenEscalado(
  JSON.parse(readFileSync(crudo, 'utf8')),
  JSON.parse(readFileSync(eventos, 'utf8')),
  { carpeta: basename(carpeta), tasa: opcion('tasa'), duracion: opcion('duracion') },
);
writeFileSync(join(carpeta, 'resumen.md'), resumen);
console.log(resumen);
