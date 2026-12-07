// T033 de 009 (US1, US1-5; research R02): preparación de la barbería de carga en `setup()`, por la API PÚBLICA y a
// través del balanceador, como lo haría una persona. Ningún rol de base de datos. El slug lleva el prefijo `carga-`:
// así las citas de la prueba se distinguen siempre de la semilla de la demo.
//
// Pasos: registro de la barbería (devuelve la sesión del propietario), horario amplio, servicios, barberos con su
// disponibilidad y, si el escenario los pide, clientes registrados por el enlace de la barbería y verificados con el
// token del correo que llega a Mailpit (leído con http.get). Si cualquier paso falla, la ejecución se aborta ANTES de
// medir (exec.test.abort): nunca se mide con una preparación a medias.
//
// Nunca se escriben en la salida las contraseñas ni los tokens.
import http from 'k6/http';
import exec from 'k6/execution';
import { sleep } from 'k6';
import { CONFIG } from './opciones.js';

/** Zona de la barbería de carga: America/Lima (UTC−5 todo el año, sin horario de verano). */
const DESPLAZAMIENTO = '-05:00';
const DESPLAZAMIENTO_MS = -5 * 60 * 60 * 1000;

/** Horario amplio: todos los días de 00:00 a 23:45 (el contrato no admite 24:00). */
export const HORARIO_AMPLIO = [0, 1, 2, 3, 4, 5, 6].map((diaSemana) => ({
  diaSemana,
  inicio: '00:00',
  fin: '23:45',
}));
export const MINUTO_FIN = 23 * 60 + 45;

/** El plan TRIAL admite hasta 5 barberos. */
export const BARBEROS = 5;

/** Servicio de la reserva: 15 min, el paso de los horarios (HORARIOS_PASO_MINUTOS). */
export const SERVICIO_RESERVA = { nombre: 'Turno de carga', precio: '10.00', duracionMinutos: 15 };
/** Servicio de las lecturas: 30 min, como la preparación de EQ-01. */
export const SERVICIO_LECTURA = { nombre: 'Corte de carga', precio: '25.00', duracionMinutos: 30 };

function abortar(paso, respuesta) {
  const estado = respuesta ? respuesta.status : 'sin respuesta';
  // Solo el código del error de la API, nunca el cuerpo completo (podría traer datos de la cuenta).
  let codigo = '';
  try {
    codigo = respuesta && respuesta.json('codigo') ? ` (${respuesta.json('codigo')})` : '';
  } catch {
    codigo = '';
  }
  exec.test.abort(`Preparación de la carga fallida en "${paso}": estado ${estado}${codigo}. No se mide.`);
}

function cabeceras(token) {
  const h = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return { headers: h, tags: { fase: 'preparacion' } };
}

function enviar(metodo, ruta, cuerpo, token, paso, esperados) {
  const r = http.request(
    metodo,
    `${CONFIG.api}${ruta}`,
    cuerpo === undefined ? null : JSON.stringify(cuerpo),
    cabeceras(token),
  );
  if (!esperados.includes(r.status)) abortar(paso, r);
  return r;
}

/** Sello único y corto de la ejecución: base 36 del instante y 4 caracteres al azar. */
function sello() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function contrasena() {
  return `Carga-${Math.random().toString(36).slice(2, 10)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Espera máxima del correo de verificación: tras una medición de `reserva`, el outbox puede tener en cola las
 * notificaciones de cientos de citas y el correo nuevo sale detrás de ellas. Cabe en el setupTimeout de 10 min. */
const ESPERA_CORREO_S = 300;

/** Token de verificación del último correo para `correo` en Mailpit (enlace URL_PUBLICA/verificar#<token>). */
function tokenDeVerificacion(correo) {
  const patron = /\/verificar#([A-Za-z0-9_-]{20,128})/;
  for (let intento = 0; intento < ESPERA_CORREO_S * 2; intento++) {
    const busqueda = http.get(
      `${CONFIG.buzon}/api/v1/search?query=${encodeURIComponent(`to:${correo}`)}&limit=1`,
      {
        tags: { fase: 'preparacion' },
      },
    );
    if (busqueda.status === 200) {
      const mensajes = busqueda.json('messages') || [];
      if (mensajes.length > 0) {
        const mensaje = http.get(`${CONFIG.buzon}/api/v1/message/${encodeURIComponent(mensajes[0].ID)}`, {
          tags: { fase: 'preparacion' },
        });
        if (mensaje.status === 200) {
          const cuerpo = mensaje.json();
          const token = patron.exec(`${cuerpo.Text || ''}\n${cuerpo.HTML || ''}`);
          if (token) return token[1];
        }
      }
    }
    sleep(0.5);
  }
  exec.test.abort(
    `No llegó a Mailpit el correo de verificación de un cliente de carga en ${ESPERA_CORREO_S} s. No se mide.`,
  );
  return '';
}

/** Fecha local (AAAA-MM-DD) de hoy + `dias` en la zona de la barbería. */
export function fechaLocal(dias) {
  return new Date(Date.now() + DESPLAZAMIENTO_MS + dias * 86400000).toISOString().slice(0, 10);
}

/** Inicio ISO con desplazamiento para una fecha local y un minuto del día. */
export function inicioIso(fecha, minuto) {
  const hh = String(Math.floor(minuto / 60)).padStart(2, '0');
  const mm = String(minuto % 60).padStart(2, '0');
  return `${fecha}T${hh}:${mm}:00${DESPLAZAMIENTO}`;
}

/**
 * Crea la barbería de carga. Con K6_SLUG y sin clientes, no crea nada: lee el catálogo de esa barbería.
 * @param {{ clientes?: number }} [o]  clientes con sesión y correo verificado (solo para `reserva`)
 * @returns {{ slug: string, servicioReserva: string, servicioLectura: string, barberos: string[], clientes: string[] }}
 */
export function prepararBarberia(o = {}) {
  const nClientes = o.clientes || 0;
  if (CONFIG.slug && nClientes === 0) return datosDeSlug(CONFIG.slug);

  const s = sello();
  const registro = enviar(
    'POST',
    '/barberias',
    {
      nombreBarberia: `carga-${s}`,
      propietario: {
        nombre: 'Propietario de carga',
        correo: `propietario.carga-${s}@ejemplo.test`,
        contrasena: contrasena(),
      },
      aceptaciones: { terminosVersion: '2026-11', politicaDatosVersion: '2026-11' },
    },
    undefined,
    'registro de la barbería',
    [201],
  );
  const token = registro.json('sesion.tokenAcceso');
  const slug = registro.json('sesion.usuario.barberia.slug');
  if (!token || !slug || !String(slug).startsWith('carga-')) {
    exec.test.abort(`La barbería de carga no quedó con un slug "carga-*" (quedó "${slug}"). No se mide.`);
  }

  enviar('PUT', '/barberia/horario', { tramos: HORARIO_AMPLIO }, token, 'horario de la barbería', [200]);
  const servicioReserva = enviar(
    'POST',
    '/servicios',
    SERVICIO_RESERVA,
    token,
    'servicio de reserva',
    [201],
  ).json('id');
  const servicioLectura = enviar(
    'POST',
    '/servicios',
    SERVICIO_LECTURA,
    token,
    'servicio de lectura',
    [201],
  ).json('id');

  const barberos = [];
  for (let i = 1; i <= BARBEROS; i++) {
    const id = enviar(
      'POST',
      '/barberos',
      { nombre: `Barbero de carga ${i}`, servicioIds: [servicioReserva, servicioLectura] },
      token,
      `barbero ${i}`,
      [201],
    ).json('id');
    enviar(
      'PUT',
      `/barberos/${id}/disponibilidad`,
      { tramos: HORARIO_AMPLIO },
      token,
      `disponibilidad del barbero ${i}`,
      [200],
    );
    barberos.push(id);
  }

  const clientes = [];
  for (let i = 1; i <= nClientes; i++) {
    const correo = `cliente.carga-${s}-${i}@ejemplo.test`;
    const alta = enviar(
      'POST',
      '/clientes/registro',
      {
        barberia: slug,
        nombre: `Cliente de carga ${i}`,
        correo,
        telefono: `+51 900 100 ${String(i).padStart(3, '0')}`,
        contrasena: contrasena(),
        aceptaPoliticaDatos: true,
        versionPoliticaDatos: '2026-11',
      },
      undefined,
      `registro del cliente ${i}`,
      [201],
    );
    const tokenCliente = alta.json('tokenAcceso');
    if (alta.json('usuario.correoVerificado') === false) {
      enviar(
        'POST',
        '/cuenta/verificacion',
        { token: tokenDeVerificacion(correo) },
        undefined,
        `verificación del cliente ${i}`,
        [200],
      );
    }
    clientes.push(tokenCliente);
  }

  return { slug, servicioReserva, servicioLectura, barberos, clientes };
}

/** Datos de una barbería existente (K6_SLUG), leídos de su catálogo público. */
function datosDeSlug(slug) {
  const r = http.get(`${CONFIG.api}/publico/${encodeURIComponent(slug)}`, { tags: { fase: 'preparacion' } });
  if (r.status !== 200) abortar('catálogo de K6_SLUG', r);
  const servicios = r.json('servicios') || [];
  if (servicios.length === 0) exec.test.abort('La barbería de K6_SLUG no tiene servicios. No se mide.');
  return {
    slug,
    servicioReserva: servicios[0].id,
    servicioLectura: servicios[0].id,
    barberos: [],
    clientes: [],
  };
}
