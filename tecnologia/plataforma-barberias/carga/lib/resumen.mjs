// T035 de 009 (US1, FR-009, FR-010; research R02; contracts/evidencia.md): funciones PURAS que convierten el
// summary de k6 (`handleSummary(data)`) en el resumen legible de una medición. Sin dependencias de k6 ni de Node:
// las usan los escenarios (dentro de k6) y la prueba carga/test/resumen.test.mjs (con node --test).
//
// El veredicto de cada fila sale del umbral que evaluó k6 (`thresholds[...].ok`), nunca de un cálculo propio; la
// cifra sale de `values`. Una fila sin dato dice "sin dato": nunca se omite ni se completa con una estimación.

const LATENCIA = 'http_req_duration{fase:medicion}';
const SOLICITUDES = 'http_reqs{fase:medicion}';

/** Metas de cada escenario (EQ-01 y EQ-02, docs/01-analisis-de-sistema/08-escenarios-atributos-calidad.md). */
export const ESCENARIOS = {
  catalogo: {
    titulo: 'Catálogo público por slug',
    carga: '50 usuarios virtuales durante 2 minutos',
    atributo: 'EQ-01 (PR01)',
    umbrales: [
      {
        metrica: 'p95 de la latencia',
        meta: '< 800 ms',
        clave: LATENCIA,
        umbral: 'p(95)<800',
        valor: 'p(95)',
        unidad: 'ms',
      },
      {
        metrica: 'Respuestas 5xx',
        meta: '0',
        clave: 'errores_5xx',
        umbral: 'count<1',
        valor: 'count',
        unidad: '',
      },
    ],
  },
  horarios: {
    titulo: 'Horarios libres de días distintos',
    carga: '50 usuarios virtuales durante 2 minutos',
    atributo: 'EQ-01 (PR01)',
    umbrales: [
      {
        metrica: 'p95 de la latencia',
        meta: '< 800 ms',
        clave: LATENCIA,
        umbral: 'p(95)<800',
        valor: 'p(95)',
        unidad: 'ms',
      },
      {
        metrica: 'Respuestas 5xx',
        meta: '0',
        clave: 'errores_5xx',
        umbral: 'count<1',
        valor: 'count',
        unidad: '',
      },
    ],
  },
  reserva: {
    titulo: 'Reserva de citas en horarios distintos',
    carga: '20 llegadas por segundo (constant-arrival-rate) durante 5 minutos',
    atributo: 'EQ-02 (PR02)',
    umbrales: [
      {
        metrica: 'p95 de la latencia',
        meta: '< 1500 ms',
        clave: LATENCIA,
        umbral: 'p(95)<1500',
        valor: 'p(95)',
        unidad: 'ms',
      },
      {
        metrica: 'Error técnico',
        meta: '< 1 %',
        clave: 'error_tecnico',
        umbral: 'rate<0.01',
        valor: 'rate',
        unidad: '%',
      },
    ],
  },
  // 009, fase 6 (US5, FR-026): consultas críticas contra una barbería `volumen-*`, con poca carga y la misma en cada
  // punto de volumen. La agenda y la reserva no tienen meta propia: van en `informativas`, sin veredicto.
  volumen: {
    titulo: 'Consultas críticas con volumen (horarios libres, agenda y reportes)',
    carga: '4 llegadas por segundo (constant-arrival-rate) durante 2 minutos, rotando entre las consultas',
    atributo: 'FR-026 (US5); metas de EQ-01 para horarios y de 005 SC-005 para reportes',
    umbrales: [
      {
        metrica: 'p95 de horarios libres',
        meta: '< 800 ms',
        clave: 'http_req_duration{consulta:horarios}',
        umbral: 'p(95)<800',
        valor: 'p(95)',
        unidad: 'ms',
      },
      {
        metrica: 'p95 de reportes (30 días)',
        meta: '< 2000 ms',
        clave: 'http_req_duration{consulta:reportes}',
        umbral: 'p(95)<2000',
        valor: 'p(95)',
        unidad: 'ms',
      },
      {
        metrica: 'Respuestas 5xx',
        meta: '0',
        clave: 'errores_5xx',
        umbral: 'count<1',
        valor: 'count',
        unidad: '',
      },
    ],
    informativas: [
      {
        metrica: 'Agenda del día',
        clave: 'http_req_duration{consulta:agenda}',
        solicitudes: 'http_reqs{consulta:agenda}',
      },
      {
        metrica: 'Reserva del propietario (solo con K6_RESERVAR=1)',
        clave: 'http_req_duration{consulta:reserva}',
        solicitudes: 'http_reqs{consulta:reserva}',
      },
    ],
  },
};

/**
 * Clasifica el estado HTTP de una solicitud medida (research R02). 409 = horario ocupado: no es error técnico y va a
 * su propio contador. 429, 5xx, error de red (estado 0) o cualquier otro estado no previsto sí lo son.
 * @param {number} estado
 * @returns {{ categoria: 'ok' | 'ocupado' | 'error_429' | 'error_5xx' | 'error_red' | 'error_otro', errorTecnico: boolean }}
 */
export function clasificarRespuesta(estado) {
  if (estado === 200 || estado === 201) return { categoria: 'ok', errorTecnico: false };
  if (estado === 409) return { categoria: 'ocupado', errorTecnico: false };
  if (estado === 429) return { categoria: 'error_429', errorTecnico: true };
  if (estado >= 500 && estado <= 599) return { categoria: 'error_5xx', errorTecnico: true };
  if (!estado) return { categoria: 'error_red', errorTecnico: true };
  return { categoria: 'error_otro', errorTecnico: true };
}

/** Número con hasta un decimal, sin ceros de relleno (420 → "420", 2210.73 → "2210.7"). */
function numero(x) {
  return String(Math.round(x * 10) / 10);
}

function cifraDe(u, metrica) {
  const v = metrica?.values?.[u.valor];
  if (typeof v !== 'number' || Number.isNaN(v)) return null;
  if (u.unidad === '%') return `${numero(v * 100)} %`;
  if (u.unidad === 'ms') return `${numero(v)} ms`;
  return numero(v);
}

/**
 * Veredicto de cada umbral del escenario, tal como lo evaluó k6.
 * @returns {{ metrica: string, meta: string, cifra: string | null, cumple: boolean | null }[]}
 */
export function veredictos(escenario, summary) {
  const def = ESCENARIOS[escenario];
  if (!def) throw new Error(`Escenario desconocido: ${escenario}`);
  // Sin solicitudes medidas (por ejemplo, setup() abortó), k6 da por cumplidos los umbrales sin datos: aquí no.
  const medido = huboMedicion(summary);
  return def.umbrales.map((u) => {
    const metrica = summary?.metrics?.[u.clave];
    const umbral = metrica?.thresholds?.[u.umbral];
    return {
      metrica: u.metrica,
      meta: u.meta,
      cifra: medido ? cifraDe(u, metrica) : null,
      cumple: medido && typeof umbral?.ok === 'boolean' ? umbral.ok : null,
    };
  });
}

/** Verdadero si el escenario hizo al menos una solicitud medida (fase:medicion). */
export function huboMedicion(summary) {
  const n = summary?.metrics?.[SOLICITUDES]?.values?.count;
  return typeof n === 'number' && n > 0;
}

/** Solicitudes medidas por réplica (cabecera X-Instancia); `cuadra` dice si la suma da el total medido. */
export function repartoPorInstancia(summary) {
  const metricas = summary?.metrics ?? {};
  const instancias = Object.keys(metricas)
    .map((k) => /^por_instancia\{instancia:(.+)\}$/.exec(k))
    .filter(Boolean)
    .map((m) => ({ nombre: m[1], cuenta: metricas[m[0]]?.values?.count ?? 0 }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre));
  const total = metricas[SOLICITUDES]?.values?.count ?? null;
  const suma = instancias.reduce((s, x) => s + x.cuenta, 0);
  return { total, instancias, cuadra: total !== null && suma === total };
}

/**
 * El summary que se guarda como crudo.json, sin `setup_data`: k6 incluye ahí lo que devolvió `setup()`, que lleva los
 * tokens de sesión de los clientes de carga. Todo lo demás (métricas, umbrales, estado) queda tal cual.
 */
export function crudoSinSecretos(data) {
  const crudo = { ...(data ?? {}) };
  delete crudo.setup_data;
  return crudo;
}

const textoVeredicto = (c) => (c === true ? 'cumple' : c === false ? 'no cumple' : 'sin dato');

function contador(summary, nombre) {
  const v = summary?.metrics?.[nombre]?.values?.count;
  return typeof v === 'number' ? String(v) : 'sin dato';
}

/**
 * Resumen en Markdown de una medición (resumen.md de contracts/evidencia.md).
 * @param {'catalogo' | 'horarios' | 'reserva' | 'volumen'} escenario
 * @param {object} summary  el `data` de handleSummary
 * @param {{ carpeta?: string, humo?: boolean }} [extra]
 */
export function generarResumen(escenario, summary, extra = {}) {
  const def = ESCENARIOS[escenario];
  const filas = veredictos(escenario, summary);
  const medido = huboMedicion(summary);
  const global = !medido
    ? 'sin medición'
    : filas.some((f) => f.cumple === false)
      ? 'no cumple'
      : filas.every((f) => f.cumple === true)
        ? 'cumple'
        : 'sin dato';
  const reparto = repartoPorInstancia(summary);
  const lat = medido ? (summary?.metrics?.[LATENCIA]?.values ?? {}) : {};
  const ms = (k) => (typeof lat[k] === 'number' ? `${numero(lat[k])} ms` : 'sin dato');
  const errorTecnico = summary?.metrics?.error_tecnico?.values?.rate;

  const l = [];
  l.push(`# Medición de carga: ${escenario}`, '');
  if (extra.humo) {
    l.push(
      '> **Prueba de humo** (`K6_HUMO=1`, 1 usuario virtual durante 10 s): comprueba que el escenario corre; **no** es una medición.',
      '',
    );
  }
  l.push(`- Escenario: ${def.titulo}.`);
  l.push(`- Carga: ${extra.humo ? '1 usuario virtual durante 10 s (humo)' : def.carga}.`);
  l.push(`- Atributo: ${def.atributo}.`);
  if (!medido) {
    l.push(
      '- **Sin medición:** no hubo ninguna solicitud medida (la preparación abortó o no llegó a medir).',
    );
  }
  if (extra.carpeta)
    l.push(`- Carpeta: \`evidencia/carga/${extra.carpeta}/\` (con \`crudo.json\` y \`entorno.json\`).`);
  l.push(`- Veredicto: **${global}**.`, '');

  l.push('## Umbrales', '', '| Métrica | Meta | Cifra | Veredicto |', '| --- | --- | --- | --- |');
  for (const f of filas)
    l.push(`| ${f.metrica} | ${f.meta} | ${f.cifra ?? 'sin dato'} | ${textoVeredicto(f.cumple)} |`);
  l.push('');

  l.push(
    '## Latencia de las solicitudes medidas',
    '',
    '| Media | Mediana | p90 | p95 | Máxima |',
    '| --- | --- | --- | --- | --- |',
  );
  l.push(`| ${ms('avg')} | ${ms('med')} | ${ms('p(90)')} | ${ms('p(95)')} | ${ms('max')} |`, '');

  if (def.informativas) {
    l.push(
      '## Otras consultas (sin meta propia: solo la cifra)',
      '',
      '| Consulta | Solicitudes | Mediana | p95 | Máxima |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const x of def.informativas) {
      const n = medido ? summary?.metrics?.[x.solicitudes]?.values?.count : undefined;
      // Sin solicitudes de esa consulta, k6 da 0 ms en la submétrica vacía: eso es "sin dato", no una cifra.
      const v = medido && n ? (summary?.metrics?.[x.clave]?.values ?? {}) : {};
      const c = (k) => (typeof v[k] === 'number' ? `${numero(v[k])} ms` : 'sin dato');
      l.push(
        `| ${x.metrica} | ${typeof n === 'number' ? n : 'sin dato'} | ${c('med')} | ${c('p(95)')} | ${c('max')} |`,
      );
    }
    l.push('');
  }

  l.push('## Errores por causa', '', '| Causa | Solicitudes |', '| --- | --- |');
  l.push(`| 5xx | ${contador(summary, 'errores_5xx')} |`);
  l.push(`| 429 (límite de solicitudes) | ${contador(summary, 'errores_429')} |`);
  l.push(`| Error de red | ${contador(summary, 'errores_red')} |`);
  l.push(`| Otro estado no previsto | ${contador(summary, 'errores_otro')} |`);
  l.push(`| 409 (horario ocupado, no es error) | ${contador(summary, 'ocupado')} |`);
  l.push(
    `| **Tasa de error técnico** | ${typeof errorTecnico === 'number' ? `${numero(errorTecnico * 100)} %` : 'sin dato'} |`,
    '',
  );

  l.push(
    '## Reparto entre réplicas (cabecera `X-Instancia`)',
    '',
    '| Réplica | Solicitudes | Porcentaje |',
    '| --- | --- | --- |',
  );
  for (const x of reparto.instancias) {
    const pct = reparto.total ? `${numero((x.cuenta / reparto.total) * 100)} %` : 'sin dato';
    l.push(`| ${x.nombre} | ${x.cuenta} | ${pct} |`);
  }
  l.push(
    `| **Total medido** | ${reparto.total ?? 'sin dato'} | ${reparto.cuadra ? 'la suma cuadra' : 'la suma NO cuadra'} |`,
    '',
  );

  l.push(
    '## Comparabilidad con 006',
    '',
    'Los scripts de 006 (`medir:horarios`) midieron desde Node en secuencias fijas; k6 mide con usuarios virtuales',
    'concurrentes o una tasa de llegada. Solo se comparan las **metas** (p95 frente a EQ-01 o EQ-02), no las cifras',
    'absolutas entre sí (FR-012).',
    '',
  );
  return l.join('\n');
}
