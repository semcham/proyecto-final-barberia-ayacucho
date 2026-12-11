// T123 de 009 (US5, FR-024 y FR-026; research R07): consultas críticas contra una barbería `volumen-*` (creada por
// semilla/volumen.mjs), con POCA carga y la misma en cada punto de volumen (52 000, 130 000 y 260 000 citas), para
// comparar los tiempos entre volúmenes. 4 llegadas por segundo durante 2 minutos, que rotan entre:
// - horarios libres (público) de los días 1 a 5, que tienen citas;
// - agenda del propietario de un día entre −5 y +5;
// - reportes del propietario de los últimos 30 días.
// Con K6_RESERVAR=1 (solo para capturar planes con auto_explain), una de cada cuatro es una reserva del propietario
// (cita presencial a las 19:00 o 19:30, fuera de las franjas del volumen), para tener el plan del INSERT.
//
//   K6_SLUG, K6_CORREO y K6_CONTRASENA: de `node semilla/volumen.mjs --exportar-k6` (cuenta de prueba de la copia).
//   carga/medir.sh volumen   (K6_ETIQUETA=52k → carpeta <fecha>-volumen-52k)
//
// Umbrales: horarios p95 < 800 ms (EQ-01) y reportes p95 < 2 000 ms (005, SC-005); ninguna respuesta 5xx. La agenda
// no tiene meta propia: se registra su latencia sin veredicto.
import http from 'k6/http';
import exec from 'k6/execution';
import { CONFIG, opciones } from '../lib/opciones.js';
import { fechaLocal, inicioIso } from '../lib/preparar.js';
import { registrar } from '../lib/metricas.js';
import { crearHandleSummary } from '../lib/salida.js';

const RESERVAR = __ENV.K6_RESERVAR === '1';

export const options = opciones(
  {
    executor: 'constant-arrival-rate',
    rate: 4,
    timeUnit: '1s',
    duration: '2m',
    preAllocatedVUs: 10,
    maxVUs: 40,
  },
  {
    'http_req_duration{consulta:horarios}': ['p(95)<800'],
    'http_req_duration{consulta:reportes}': ['p(95)<2000'],
    // Sin meta: estos umbrales siempre se cumplen y solo hacen visibles las submétricas en el summary.
    'http_req_duration{fase:medicion}': ['max>=0'],
    'http_req_duration{consulta:agenda}': ['max>=0'],
    'http_req_duration{consulta:reserva}': ['max>=0'],
    'http_reqs{consulta:horarios}': ['count>=0'],
    'http_reqs{consulta:agenda}': ['count>=0'],
    'http_reqs{consulta:reportes}': ['count>=0'],
    'http_reqs{consulta:reserva}': ['count>=0'],
    errores_5xx: ['count<1'],
  },
);

function json(metodo, ruta, cuerpo, token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return http.request(metodo, `${CONFIG.api}${ruta}`, cuerpo ? JSON.stringify(cuerpo) : null, {
    headers: h,
    tags: { fase: 'preparacion' },
  });
}

export function setup() {
  if (!CONFIG.slug || !__ENV.K6_CORREO || !__ENV.K6_CONTRASENA) {
    exec.test.abort(
      'Faltan K6_SLUG, K6_CORREO o K6_CONTRASENA (node semilla/volumen.mjs --exportar-k6). No se mide.',
    );
  }
  const ingreso = json('POST', '/auth/login', { correo: __ENV.K6_CORREO, contrasena: __ENV.K6_CONTRASENA });
  if (ingreso.status !== 200)
    exec.test.abort(`El ingreso del propietario de volumen falló (${ingreso.status}). No se mide.`);
  const token = ingreso.json('tokenAcceso');
  const servicios = json('GET', '/servicios', null, token);
  const barberos = json('GET', '/barberos', null, token);
  if (servicios.status !== 200 || barberos.status !== 200)
    exec.test.abort('No se pudo leer el catálogo. No se mide.');
  let clientes = [];
  if (RESERVAR) {
    const r = json('GET', '/clientes?buscar=volumen', null, token);
    clientes = r.status === 200 ? (r.json() || []).map((c) => c.id) : [];
  }
  return {
    token,
    servicio: servicios.json('0.id'),
    barberos: (barberos.json() || []).map((b) => b.id),
    clientes,
  };
}

/** UUID v4 para la Idempotency-Key que exige POST /citas (como en reserva.js: solo debe ser única). */
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function (d) {
  const n = exec.scenario.iterationInTest;
  const auth = { Authorization: `Bearer ${d.token}` };
  if (RESERVAR && n % 4 === 3 && d.clientes.length > 0) {
    const k = Math.floor(n / 4);
    const r = http.post(
      `${CONFIG.api}/citas`,
      JSON.stringify({
        servicioId: d.servicio,
        barberoId: d.barberos[k % d.barberos.length],
        inicio: inicioIso(fechaLocal(1 + (k % 20)), 19 * 60 + 30 * (Math.floor(k / 20) % 2)),
        clienteId: d.clientes[k % d.clientes.length],
      }),
      {
        headers: { ...auth, 'Content-Type': 'application/json', 'Idempotency-Key': uuid() },
        tags: { consulta: 'reserva' },
      },
    );
    registrar(r, [201]);
    return;
  }
  const tipo = n % 3;
  let r;
  if (tipo === 0) {
    r = http.get(
      `${CONFIG.api}/publico/${CONFIG.slug}/horarios?servicio=${d.servicio}&fecha=${fechaLocal(1 + (n % 5))}`,
      {
        responseType: 'none',
        tags: { consulta: 'horarios' },
      },
    );
  } else if (tipo === 1) {
    r = http.get(`${CONFIG.api}/agenda?fecha=${fechaLocal((n % 11) - 5)}`, {
      headers: auth,
      responseType: 'none',
      tags: { consulta: 'agenda' },
    });
  } else {
    r = http.get(`${CONFIG.api}/reportes?desde=${fechaLocal(-30)}&hasta=${fechaLocal(-1)}`, {
      headers: auth,
      responseType: 'none',
      tags: { consulta: 'reportes' },
    });
  }
  registrar(r, [200]);
}

export const handleSummary = crearHandleSummary('volumen');
