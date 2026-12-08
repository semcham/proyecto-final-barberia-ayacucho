// T079 de 009 (US4, US4-2, FR-023; research R06; EQ-03, PR03): funciones PURAS para la medición del alta de una
// tercera réplica con tráfico. Sin dependencias de k6 ni de Node: las usan el escenario de k6 (escalado.js), el script
// que escribe el resumen (escribir-resumen.mjs) y la prueba carga/test/escalado.test.mjs.
//
// k6 cuenta, en ventanas de 10 s desde un origen común (el reloj de la máquina virtual de Docker, el mismo que ve k6):
// - escalado_ok{ventana,instancia}: respuestas 200 por réplica (cabecera X-Instancia);
// - escalado_perdidas{ventana}: solicitudes perdidas (error de red o 5xx).
// El script del alta registra en eventos.json los segundos desde ese origen en que arrancó backend-3 (altaInicio), en
// que respondió /salud/listo (lista), en que Nginx recargó con ella (recarga) y en que terminó k6 (fin).
//
// Ninguna cifra se completa ni se estima: sin ventanas medidas, el veredicto es "sin dato".

export const VENTANA_S = 10;
/** 60 ventanas de 10 s = 10 minutos desde el origen: la preparación y la medición caben de sobra. */
export const VENTANAS = 60;
export const INSTANCIAS = ['backend-1', 'backend-2', 'backend-3', 'sin-instancia'];
/** Tras la recarga de Nginx se espera una ventana antes de contar el "después". */
export const ESTABILIZACION_S = 10;
/** EQ-03 (docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md). */
export const META_RAZON = 1.6;
/** PR02 no se mide otra vez en la fase 4 (análisis M11): se cita la medición de reserva de la fase 2. */
export const CARPETA_PR02 = 'evidencia/carga/2026-12-07-1323-reserva/';

const etiqueta = (v) => String(v).padStart(2, '0');

/** Etiqueta de la ventana del instante `ahoraMs` (epoch en ms) respecto de `origenMs`; fuera del rango, null. */
export function ventanaDe(ahoraMs, origenMs) {
  const v = Math.floor((ahoraMs - origenMs) / (VENTANA_S * 1000));
  return v >= 0 && v < VENTANAS ? etiqueta(v) : null;
}

/** Umbrales que siempre se cumplen: sin un umbral, k6 no publica la submétrica en el summary. */
export function umbralesDeVentanas() {
  const u = {};
  for (let v = 0; v < VENTANAS; v++) {
    for (const i of INSTANCIAS) u[`escalado_ok{ventana:${etiqueta(v)},instancia:${i}}`] = ['count>=0'];
    u[`escalado_perdidas{ventana:${etiqueta(v)}}`] = ['count>=0'];
  }
  return u;
}

function cuenta(summary, clave) {
  const n = summary?.metrics?.[clave]?.values?.count;
  return typeof n === 'number' ? n : 0;
}

/** Serie por ventana: inicio y fin en segundos desde el origen, respuestas 200 por réplica, total y perdidas. */
export function serieDeVentanas(summary) {
  const serie = [];
  for (let v = 0; v < VENTANAS; v++) {
    const e = etiqueta(v);
    const porInstancia = Object.fromEntries(
      INSTANCIAS.map((i) => [i, cuenta(summary, `escalado_ok{ventana:${e},instancia:${i}}`)]),
    );
    const total = Object.values(porInstancia).reduce((s, x) => s + x, 0);
    serie.push({
      ventana: e,
      inicio: v * VENTANA_S,
      fin: (v + 1) * VENTANA_S,
      porInstancia,
      total,
      perdidas: cuenta(summary, `escalado_perdidas{ventana:${e}}`),
    });
  }
  return serie;
}

const redondear = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

function tramo(ventanas) {
  if (ventanas.length === 0) return { ventanas: [], solicitudes: 0, segundos: 0, porSegundo: null };
  const solicitudes = ventanas.reduce((s, x) => s + x.total, 0);
  const segundos = ventanas.length * VENTANA_S;
  return {
    ventanas: ventanas.map((x) => x.ventana),
    solicitudes,
    segundos,
    porSegundo: redondear(solicitudes / segundos, 2),
  };
}

/**
 * Throughput antes (2 réplicas) y después (3 réplicas), solicitudes perdidas y veredicto frente a EQ-03.
 * - Antes: ventanas completas que terminan antes del alta, sin la primera con tráfico (calentamiento).
 * - Después: ventanas completas que empiezan tras la recarga + ESTABILIZACION_S, sin la última con tráfico (incompleta).
 * - Perdidas durante el alta: ventanas que se solapan con [altaInicio, recarga + ESTABILIZACION_S).
 * @param {object} summary  el `data` de handleSummary de k6
 * @param {{ altaInicio: number, lista?: number, recarga: number, fin?: number }} eventos  segundos desde el origen
 */
export function calcularEscalado(summary, eventos) {
  const serie = serieDeVentanas(summary);
  const conTrafico = serie.filter((x) => x.total > 0 || x.perdidas > 0);
  const primera = conTrafico[0]?.ventana;
  const ultima = conTrafico.at(-1)?.ventana;
  const util = serie.filter((x) => x.total > 0 && x.ventana !== primera && x.ventana !== ultima);
  const finMedicion = typeof eventos.fin === 'number' ? eventos.fin : Infinity;

  const antes = tramo(util.filter((x) => x.fin <= eventos.altaInicio));
  const despues = tramo(
    util.filter((x) => x.inicio >= eventos.recarga + ESTABILIZACION_S && x.fin <= finMedicion),
  );
  const finAlta = eventos.recarga + ESTABILIZACION_S;
  const enAlta = serie.filter((x) => x.fin > eventos.altaInicio && x.inicio < finAlta);
  const perdidasAlta = enAlta.reduce((s, x) => s + x.perdidas, 0);
  const perdidasTotal = serie.reduce((s, x) => s + x.perdidas, 0);

  const razon =
    antes.porSegundo && despues.porSegundo !== null
      ? redondear(despues.porSegundo / antes.porSegundo, 2)
      : null;
  const ventanasDespues = new Set(despues.ventanas);
  const repartoDespues = INSTANCIAS.map((nombre) => ({
    nombre,
    cuenta: serie
      .filter((x) => ventanasDespues.has(x.ventana))
      .reduce((s, x) => s + x.porInstancia[nombre], 0),
  }));

  let veredicto;
  if (razon === null || conTrafico.length === 0) veredicto = 'sin dato';
  else veredicto = razon >= META_RAZON && perdidasAlta === 0 ? 'cumple' : 'no cumple';

  return {
    antes,
    despues,
    razon,
    perdidasAlta,
    perdidasTotal,
    ventanasAlta: enAlta.map((x) => x.ventana),
    repartoDespues,
    veredicto,
    serie: conTrafico,
  };
}

const coma = (x) => String(x).replace('.', ',');
const cifra = (x, sufijo = '') => (x === null || x === undefined ? 'sin dato' : `${coma(x)}${sufijo}`);

function valor(summary, metrica, campo) {
  const v = summary?.metrics?.[metrica]?.values?.[campo];
  return typeof v === 'number' ? v : null;
}

/**
 * resumen.md de la medición de PR03 (contracts/evidencia.md).
 * @param {object} summary
 * @param {{ altaInicio: number, lista?: number, recarga: number, fin?: number }} eventos
 * @param {{ carpeta?: string, tasa?: number | string, duracion?: string }} extra
 */
export function generarResumenEscalado(summary, eventos, extra = {}) {
  const r = calcularEscalado(summary, eventos);
  const l = [];
  l.push('# Medición de escalado: PR03 (agregar una tercera réplica con tráfico)', '');
  l.push(
    '- Escenario: horarios libres de días distintos (`GET /api/v1/publico/{slug}/horarios`) con una tasa constante de',
    `  llegadas (\`constant-arrival-rate\`${extra.tasa ? `, ${extra.tasa} por segundo` : ''}${extra.duracion ? ` durante ${extra.duracion}` : ''}), a través de Nginx.`,
  );
  l.push(
    '- Alta: con la carga en marcha se arranca `backend-3`, se espera a que responda `/salud/listo`, se escribe',
    '  `nginx/upstream-extra/backend-3.conf` y se recarga Nginx (`nginx -s reload`). Sin cambios de código.',
  );
  l.push('- Atributo: EQ-03 (PR03). Meta: throughput ≥ 1,6× y 0 solicitudes perdidas durante el alta.');
  if (extra.carpeta) {
    l.push(
      `- Carpeta: \`evidencia/carga/${extra.carpeta}/\` (con \`crudo.json\`, \`eventos.json\` y \`entorno.json\`).`,
    );
  }
  l.push(`- Veredicto: **${r.veredicto}**.`, '');
  l.push(
    '> **Aclaración (US4-2):** las instancias comparten la CPU de un solo equipo (Docker Desktop, 8 GB). Agregar una',
    '> réplica en la misma máquina no agrega CPU: el resultado no representa lo que pasaría con máquinas separadas en la',
    '> nube.',
    '',
  );

  l.push(
    '## Resultado frente a EQ-03',
    '',
    '| Métrica | Meta | Cifra | Veredicto |',
    '| --- | --- | --- | --- |',
  );
  const vRazon = r.razon === null ? 'sin dato' : r.razon >= META_RAZON ? 'cumple' : 'no cumple';
  l.push(`| Throughput con 3 réplicas frente a 2 | ≥ 1,6× | ${cifra(r.razon, '×')} | ${vRazon} |`);
  const vPerdidas = r.serie.length === 0 ? 'sin dato' : r.perdidasAlta === 0 ? 'cumple' : 'no cumple';
  l.push(
    `| Solicitudes perdidas durante el alta (error de red o 5xx) | 0 | ${r.serie.length === 0 ? 'sin dato' : r.perdidasAlta} | ${vPerdidas} |`,
    '',
  );

  l.push(
    '## Throughput (respuestas 200 por segundo)',
    '',
    '| Tramo | Ventanas de 10 s | Respuestas 200 | Por segundo |',
    '| --- | --- | --- | --- |',
  );
  const rango = (t) =>
    t.ventanas.length ? `${t.ventanas[0]}–${t.ventanas.at(-1)} (${t.ventanas.length})` : 'ninguna';
  l.push(
    `| Antes del alta (2 réplicas) | ${rango(r.antes)} | ${r.antes.solicitudes} | ${cifra(r.antes.porSegundo)} |`,
  );
  l.push(
    `| Después de la recarga (3 réplicas) | ${rango(r.despues)} | ${r.despues.solicitudes} | ${cifra(r.despues.porSegundo)} |`,
    '',
  );
  l.push(
    `Se descartan la primera ventana con tráfico (calentamiento), la última (incompleta) y las ${ESTABILIZACION_S} s`,
    'siguientes a la recarga.',
    '',
  );

  l.push(
    '## Instantes del alta (segundos desde el origen de las ventanas)',
    '',
    '| Evento | Segundo |',
    '| --- | --- |',
  );
  l.push(`| Arranque de backend-3 | ${cifra(eventos.altaInicio)} |`);
  l.push(`| backend-3 responde /salud/listo | ${cifra(eventos.lista)} |`);
  l.push(`| Nginx recargado con backend-3 | ${cifra(eventos.recarga)} |`);
  l.push(`| Fin de k6 | ${cifra(eventos.fin)} |`, '');

  l.push(
    '## Reparto después de la recarga (cabecera `X-Instancia`)',
    '',
    '| Réplica | Respuestas 200 |',
    '| --- | --- |',
  );
  for (const x of r.repartoDespues) l.push(`| ${x.nombre} | ${x.cuenta} |`);
  l.push('');
  if ((r.repartoDespues.find((x) => x.nombre === 'backend-3')?.cuenta ?? 0) === 0) {
    l.push('**Atención:** backend-3 no recibió ninguna solicitud después de la recarga.', '');
  }

  const n = (k, c) => {
    const v = valor(summary, k, c);
    return v === null ? 'sin dato' : String(v);
  };
  l.push('## Errores en toda la medición', '', '| Causa | Solicitudes |', '| --- | --- |');
  l.push(`| Perdidas (error de red o 5xx) | ${r.perdidasTotal} |`);
  l.push(`| 5xx | ${n('errores_5xx', 'count')} |`);
  l.push(`| Error de red | ${n('errores_red', 'count')} |`);
  l.push(`| 429 (límite de solicitudes) | ${n('errores_429', 'count')} |`);
  l.push(`| Otro estado no previsto | ${n('errores_otro', 'count')} |`);
  const descartadas = valor(summary, 'dropped_iterations', 'count');
  l.push(
    `| Llegadas que k6 no inició (sin usuarios virtuales libres; no se enviaron) | ${
      descartadas === null ? '0 (k6 no publica la métrica si no descartó ninguna)' : descartadas
    } |`,
  );
  l.push('');

  const p95 = valor(summary, 'http_req_duration{fase:medicion}', 'p(95)');
  l.push(
    `p95 de la latencia en toda la medición: ${p95 === null ? 'sin dato' : `${coma(redondear(p95, 1))} ms`}.`,
    '',
  );

  l.push(
    '## Serie por ventana',
    '',
    '| Ventana | Segundos | backend-1 | backend-2 | backend-3 | Total 200 | Perdidas |',
  );
  l.push('| --- | --- | --- | --- | --- | --- | --- |');
  for (const x of r.serie) {
    const p = x.porInstancia;
    l.push(
      `| ${x.ventana} | ${x.inicio}–${x.fin} | ${p['backend-1']} | ${p['backend-2']} | ${p['backend-3']} | ${x.total} | ${x.perdidas} |`,
    );
  }
  l.push('');

  l.push(
    '## PR02 (reservas con carga)',
    '',
    `No se mide otra vez en la fase 4 (análisis M11): \`/api/\` del 8080 va al mismo \`upstream api\`. Se cita la medición de la fase 2: [\`${CARPETA_PR02}\`](../2026-12-07-1323-reserva/resumen.md).`,
    '',
  );
  return l.join('\n');
}
