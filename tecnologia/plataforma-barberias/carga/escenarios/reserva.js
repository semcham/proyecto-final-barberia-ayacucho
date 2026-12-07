// T038 de 009 (US1, EQ-02, PR02, FR-023; research R02): reserva de citas, 20 llegadas por segundo
// (constant-arrival-rate) durante 5 minutos, cada una en un horario distinto y con su Idempotency-Key. Umbrales:
// p95 < 1500 ms y error técnico < 1 % (un 409 por horario ocupado no cuenta como error).
//
// Reparto de horarios sin choques: la reserva i va al barbero i % 5, con el cliente i % 5 (cada cliente reserva
// siempre con el mismo barbero, así nunca se solapan sus citas) y al turno floor(i / 5) de ese barbero. Los turnos son
// de 15 minutos de 00:00 a 23:45, de mañana a 28 días adelante: 5 × 95 × 28 = 13 300 horarios, más de los 6 000.
//
//   carga/medir.sh reserva   (o: docker compose --profile carga run --rm k6 run /carga/escenarios/reserva.js)
import http from 'k6/http';
import exec from 'k6/execution';
import { CONFIG, opciones } from '../lib/opciones.js';
import {
  BARBEROS,
  MINUTO_FIN,
  SERVICIO_RESERVA,
  fechaLocal,
  inicioIso,
  prepararBarberia,
} from '../lib/preparar.js';
import { registrar } from '../lib/metricas.js';
import { crearHandleSummary } from '../lib/salida.js';

const TURNOS_POR_DIA = Math.floor(MINUTO_FIN / SERVICIO_RESERVA.duracionMinutos); // 95
const DIAS = 28;

export const options = opciones(
  {
    executor: 'constant-arrival-rate',
    rate: 20,
    timeUnit: '1s',
    duration: '5m',
    preAllocatedVUs: 50,
    maxVUs: 200,
  },
  {
    'http_req_duration{fase:medicion}': ['p(95)<1500'],
    error_tecnico: ['rate<0.01'],
  },
);

export function setup() {
  return prepararBarberia({ clientes: BARBEROS });
}

/** UUID v4 para la Idempotency-Key (solo debe ser única; no necesita ser criptográfica). */
function uuid() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export default function (datos) {
  const i = exec.scenario.iterationInTest;
  const barbero = i % BARBEROS;
  const turno = Math.floor(i / BARBEROS);
  const dia = 1 + Math.floor(turno / TURNOS_POR_DIA);
  if (dia > DIAS) exec.test.abort('Se acabaron los horarios distintos de la barbería de carga.');
  const inicio = inicioIso(fechaLocal(dia), (turno % TURNOS_POR_DIA) * SERVICIO_RESERVA.duracionMinutos);

  const r = http.post(
    `${CONFIG.api}/citas`,
    JSON.stringify({ servicioId: datos.servicioReserva, barberoId: datos.barberos[barbero], inicio }),
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${datos.clientes[barbero]}`,
        'Idempotency-Key': uuid(),
      },
      responseType: 'none',
    },
  );
  registrar(r, [201]);
}

export const handleSummary = crearHandleSummary('reserva');
