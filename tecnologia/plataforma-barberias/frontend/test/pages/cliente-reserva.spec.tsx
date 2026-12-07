import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { clavesConsulta } from '../../src/api/claves';
import { tokenEnMemoria } from '../../src/api/client';
import type { components } from '../../src/api/schema-002';
import { indicadorSesion } from '../../src/auth/indicadorSesion';
import { RutaProtegida } from '../../src/auth/RutaProtegida';
import { SesionProvider } from '../../src/auth/SesionProvider';
import { VERSION_POLITICA_DATOS } from '../../src/legal';
import ClienteSinSesion from '../../src/pages/cliente/ClienteSinSesion';
import IngresarBarberia from '../../src/pages/publico/IngresarBarberia';
import RegistroCliente from '../../src/pages/publico/RegistroCliente';
import { ReservarProtegida } from '../../src/pages/publico/Reservar';
import { ultimaBarberia } from '../../src/ultima-barberia';
import { servidor } from '../setup';

// T082 · Pantallas de la cuenta de cliente y de la reserva (US3): registro con consentimiento, ingreso desde el
// enlace con unión, Idempotency-Key estable entre reintentos, 409 que vuelve a los horarios y confirmación.

type Sesion = components['schemas']['SesionResponse'];
type Catalogo = components['schemas']['CatalogoPublico'];
type Cita = components['schemas']['Cita'];

const SLUG = 'barberia-huamanga';
const SERVICIO = '0190a1b2-c3d4-7e5f-8a9b-000000000001';
const BARBERO = '0190a1b2-c3d4-7e5f-8a9b-000000000002';
// 10:00 en Lima (UTC-5) del martes 20 de octubre de 2026.
const INICIO = '2026-10-20T15:00:00Z';
const SELECCION = `servicio=${SERVICIO}&barbero=${BARBERO}&inicio=${encodeURIComponent(INICIO)}`;

const sesionCliente = (slug = SLUG, nombre = 'Barbería Huamanga'): Sesion => ({
  tokenAcceso: `token-${slug}`,
  tipo: 'Bearer',
  expiraEn: 900,
  usuario: {
    correoVerificado: true,
    id: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5c',
    nombre: 'Luis Huamán',
    correo: 'luis@prueba.pe',
    rol: 'CLIENTE',
    barberia: { id: '0190a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b', nombre, slug },
  },
});

const CATALOGO: Catalogo = {
  barberia: {
    nombre: 'Barbería Huamanga',
    slug: SLUG,
    direccion: 'Jr. Asamblea 120, Ayacucho',
    telefono: null,
    descripcion: null,
    zonaHoraria: 'America/Lima',
  },
  horario: { tramos: [{ diaSemana: 2, inicio: '09:00', fin: '19:00' }] },
  servicios: [
    { id: SERVICIO, nombre: 'Corte clásico', descripcion: null, precio: '25.00', duracionMinutos: 30 },
  ],
  barberos: [{ id: BARBERO, nombre: 'Carlos Ñaupa', servicioIds: [SERVICIO] }],
};

const CITA: Cita = {
  id: '0190a1b2-c3d4-7e5f-8a9b-000000000099',
  barberia: 'Barbería Huamanga',
  servicio: 'Corte clásico',
  barbero: 'Carlos Ñaupa',
  inicio: INICIO,
  fin: '2026-10-20T15:30:00Z',
  precio: '25.00',
  estado: 'CONFIRMADA',
  cancelacionTardia: false,
  origen: 'EN_LINEA',
};

const error = (estado: number, codigo: string, mensaje: string) =>
  HttpResponse.json({ codigo, mensaje, detalles: [] }, { status: estado });

function RutaActual() {
  const { pathname, search } = useLocation();
  return <output data-testid="ruta">{pathname + search}</output>;
}

/** Simula que el cliente vuelve al catálogo y elige otra hora (el catálogo es de US2). */
function OtraHora() {
  const navegar = useNavigate();
  const otra = encodeURIComponent('2026-10-20T16:00:00Z');
  return (
    <button
      type="button"
      onClick={() => navegar(`/b/${SLUG}/reservar?servicio=${SERVICIO}&barbero=${BARBERO}&inicio=${otra}`)}
    >
      elegir otra hora
    </button>
  );
}

function renderizar(
  ruta: string,
  clienteConsultas = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
) {
  render(
    <QueryClientProvider client={clienteConsultas}>
      <MemoryRouter initialEntries={[ruta]}>
        <SesionProvider>
          <Routes>
            <Route path="/b/:slug" element={<h1>Catálogo de la barbería</h1>} />
            <Route path="/b/:slug/registro" element={<RegistroCliente />} />
            <Route path="/b/:slug/ingresar" element={<IngresarBarberia />} />
            {/* 010 (T075): adónde lleva "¿Olvidaste tu contraseña?" y con qué barbería. */}
            <Route path="/recuperar" element={<EstadoRecuperar />} />
            <Route path="/b/:slug/reservar" element={<ReservarProtegida />} />
            <Route path="/mis-citas" element={<h1>Mis citas</h1>} />
            {/* Como en routes.tsx: sin sesión, la pantalla que explica cómo ingresar (010, US4). */}
            <Route
              path="/mis-citas/:citaId/adelanto"
              element={
                <RutaProtegida
                  roles={['CLIENTE']}
                  sinSesion={(desde) => <ClienteSinSesion pantalla="adelanto" desde={desde} />}
                >
                  <h1>Pagar adelanto</h1>
                </RutaProtegida>
              }
            />
          </Routes>
          <RutaActual />
          <OtraHora />
        </SesionProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return clienteConsultas;
}

const rutaActual = () => screen.getByTestId('ruta').textContent;

function EstadoRecuperar() {
  const estado = useLocation().state as { barberia?: string } | null;
  return <h1>Recuperar con {estado?.barberia ?? 'ninguna barbería'}</h1>;
}

afterEach(() => {
  tokenEnMemoria.limpiar();
  ultimaBarberia.olvidar();
});

describe('Registro de cliente desde el enlace (/b/:slug/registro)', () => {
  it('pide solo los datos mínimos y exige aceptar la política de datos, sin llamar a la API', async () => {
    indicadorSesion.quitar();
    renderizar(`/b/${SLUG}/registro`);
    const formulario = await screen.findByRole('form', { name: /crea tu cuenta/i });
    // Nombre, correo, teléfono, contraseña y la casilla de la política: nada más (minimización, FR-023).
    expect(formulario.querySelectorAll('input')).toHaveLength(5);
    expect(screen.getByLabelText(/política de tratamiento de datos/i)).not.toBeChecked();
    expect(screen.getByText(new RegExp(`versión ${VERSION_POLITICA_DATOS}`))).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: /crear mi cuenta/i }));
    expect(await screen.findByText(/debes aceptar la política de tratamiento de datos/i)).toBeInTheDocument();
    expect(screen.getByText(/ingresa un teléfono válido/i)).toBeInTheDocument();
  });

  it('con datos válidos registra en esa barbería, guarda el token y aterriza en su panel (Mis citas)', async () => {
    indicadorSesion.quitar();
    let cuerpo: unknown;
    servidor.use(
      http.post('/api/v1/clientes/registro', async ({ request }) => {
        cuerpo = await request.json();
        return HttpResponse.json(sesionCliente(), { status: 201 });
      }),
    );
    renderizar(`/b/${SLUG}/registro`);
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/tu nombre/i), 'Luis Huamán');
    await usuario.type(screen.getByLabelText(/correo/i), 'luis@prueba.pe');
    await usuario.type(screen.getByLabelText(/teléfono/i), '966 123 456');
    await usuario.type(screen.getByLabelText(/contraseña/i), 'mi corte de los sabados');
    await usuario.click(screen.getByLabelText(/política de tratamiento de datos/i));
    await usuario.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    expect(await screen.findByRole('heading', { name: 'Mis citas' })).toBeInTheDocument();
    expect(rutaActual()).toBe('/mis-citas');
    expect(tokenEnMemoria.obtener()).toBe(`token-${SLUG}`);
    expect(cuerpo).toEqual({
      barberia: SLUG,
      nombre: 'Luis Huamán',
      correo: 'luis@prueba.pe',
      telefono: '966 123 456',
      contrasena: 'mi corte de los sabados',
      aceptaPoliticaDatos: true,
      versionPoliticaDatos: VERSION_POLITICA_DATOS,
    });
  });

  it('ante CORREO_NO_DISPONIBLE invita a iniciar sesión desde el mismo enlace', async () => {
    indicadorSesion.quitar();
    servidor.use(
      http.post('/api/v1/clientes/registro', () =>
        error(409, 'CORREO_NO_DISPONIBLE', 'Ese correo no está disponible.'),
      ),
    );
    renderizar(`/b/${SLUG}/registro`);
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/tu nombre/i), 'Luis Huamán');
    await usuario.type(screen.getByLabelText(/correo/i), 'luis@prueba.pe');
    await usuario.type(screen.getByLabelText(/teléfono/i), '966123456');
    await usuario.type(screen.getByLabelText(/contraseña/i), 'mi corte de los sabados');
    await usuario.click(screen.getByLabelText(/política de tratamiento de datos/i));
    await usuario.click(screen.getByRole('button', { name: /crear mi cuenta/i }));

    const alerta = await screen.findByRole('alert');
    expect(alerta).toHaveTextContent(/ya tienes una cuenta/i);
    expect(within(alerta).getByRole('link', { name: /inicia sesión/i })).toHaveAttribute(
      'href',
      `/b/${SLUG}/ingresar`,
    );
    expect(tokenEnMemoria.obtener()).toBeNull();
  });
});

describe('Ingreso desde el enlace (/b/:slug/ingresar)', () => {
  // T075 de 010 (FR-018; research R03): el enlace lleva el slug de esta barbería para que el aviso salga de ella.
  it('"¿Olvidaste tu contraseña?" lleva a /recuperar con esta barbería', async () => {
    indicadorSesion.quitar();
    renderizar(`/b/${SLUG}/ingresar`);
    await userEvent.setup().click(await screen.findByRole('link', { name: '¿Olvidaste tu contraseña?' }));
    expect(await screen.findByRole('heading', { name: `Recuperar con ${SLUG}` })).toBeInTheDocument();
    expect(rutaActual()).toBe('/recuperar');
  });

  it('si la cuenta no es cliente de esta barbería, pide el consentimiento y el teléfono y se une', async () => {
    indicadorSesion.quitar();
    const cuerpos: Record<string, unknown>[] = [];
    servidor.use(
      http.post('/api/v1/auth/login', async ({ request }) => {
        const cuerpo = (await request.json()) as Record<string, unknown>;
        cuerpos.push(cuerpo);
        return cuerpo.aceptaPoliticaDatos
          ? HttpResponse.json(sesionCliente())
          : error(409, 'UNIRSE_REQUIERE_CONSENTIMIENTO', 'Para reservar aquí, acepta la política de datos.');
      }),
    );
    renderizar(`/b/${SLUG}/ingresar`);
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/correo/i), 'luis@prueba.pe');
    await usuario.type(screen.getByLabelText(/contraseña/i), 'mi corte de los sabados');
    await usuario.click(screen.getByRole('button', { name: /^ingresar$/i }));

    // Paso de unión: la casilla no viene marcada y sin ella no se envía nada.
    const casilla = await screen.findByLabelText(/política de tratamiento de datos/i);
    expect(casilla).not.toBeChecked();
    await usuario.click(screen.getByRole('button', { name: /unirme y continuar/i }));
    expect(await screen.findByText(/debes aceptar la política de tratamiento de datos/i)).toBeInTheDocument();
    expect(cuerpos).toHaveLength(1);

    await usuario.type(screen.getByLabelText(/teléfono/i), '966123456');
    await usuario.click(casilla);
    await usuario.click(screen.getByRole('button', { name: /unirme y continuar/i }));

    // Sin trámite pendiente, tras unirse aterriza en su panel.
    expect(await screen.findByRole('heading', { name: 'Mis citas' })).toBeInTheDocument();
    expect(rutaActual()).toBe('/mis-citas');
    expect(cuerpos).toEqual([
      { correo: 'luis@prueba.pe', contrasena: 'mi corte de los sabados', barberia: SLUG },
      {
        correo: 'luis@prueba.pe',
        contrasena: 'mi corte de los sabados',
        barberia: SLUG,
        aceptaPoliticaDatos: true,
        versionPoliticaDatos: VERSION_POLITICA_DATOS,
        telefono: '966123456',
      },
    ]);
    expect(tokenEnMemoria.obtener()).toBe(`token-${SLUG}`);
  });

  it('una cuenta del personal recibe el aviso de CUENTA_DE_PERSONAL y no se une', async () => {
    indicadorSesion.quitar();
    servidor.use(
      http.post('/api/v1/auth/login', () =>
        error(409, 'CUENTA_DE_PERSONAL', 'Esta cuenta pertenece al personal de una barbería.'),
      ),
    );
    renderizar(`/b/${SLUG}/ingresar`);
    const usuario = userEvent.setup();
    await usuario.type(await screen.findByLabelText(/correo/i), 'rosa@prueba.pe');
    await usuario.type(screen.getByLabelText(/contraseña/i), 'mi barberia en huamanga');
    await usuario.click(screen.getByRole('button', { name: /^ingresar$/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/personal de una barbería/i);
    expect(screen.queryByLabelText(/política de tratamiento de datos/i)).not.toBeInTheDocument();
  });
});

// T022 de 010 (US4; FR-029): el enlace del correo del adelanto (/mis-citas/:citaId/adelanto) abierto sin sesión. Tras
// ingresar desde esa pantalla, con o sin el paso de unión, el cliente llega a la misma dirección.
describe('Pago del adelanto abierto sin sesión (/mis-citas/:citaId/adelanto)', () => {
  const ADELANTO = `/mis-citas/${CITA.id}/adelanto`;

  it.each([
    ['ya es cliente de la barbería', false],
    ['tiene que unirse a la barbería', true],
  ])('tras ingresar (%s) vuelve a la pantalla de pago', async (_caso, pideUnion) => {
    indicadorSesion.quitar();
    ultimaBarberia.guardar({ slug: SLUG, nombre: 'Barbería Huamanga' });
    servidor.use(
      http.post('/api/v1/auth/login', async ({ request }) => {
        const cuerpo = (await request.json()) as Record<string, unknown>;
        return pideUnion && !cuerpo.aceptaPoliticaDatos
          ? error(409, 'UNIRSE_REQUIERE_CONSENTIMIENTO', 'Para reservar aquí, acepta la política de datos.')
          : HttpResponse.json(sesionCliente());
      }),
    );
    renderizar(ADELANTO);
    const usuario = userEvent.setup();

    expect(await screen.findByText(/para pagar el adelanto de tu cita/i)).toBeInTheDocument();
    await usuario.click(screen.getByRole('link', { name: 'Ingresar' }));
    await usuario.type(await screen.findByLabelText(/correo/i), 'luis@prueba.pe');
    await usuario.type(screen.getByLabelText(/contraseña/i), 'mi corte de los sabados');
    await usuario.click(screen.getByRole('button', { name: /^ingresar$/i }));

    if (pideUnion) {
      await usuario.type(await screen.findByLabelText(/teléfono/i), '966123456');
      await usuario.click(screen.getByLabelText(/política de tratamiento de datos/i));
      await usuario.click(screen.getByRole('button', { name: /unirme y continuar/i }));
    }

    expect(await screen.findByRole('heading', { level: 1, name: 'Pagar adelanto' })).toBeInTheDocument();
    expect(rutaActual()).toBe(ADELANTO);
    expect(screen.queryByText(/para pagar el adelanto de tu cita/i)).not.toBeInTheDocument();
    expect(tokenEnMemoria.obtener()).toBe(`token-${SLUG}`);
  });
});

describe('Reserva (/b/:slug/reservar)', () => {
  const conSesionYCatalogo = (sesion: Sesion = sesionCliente()) =>
    servidor.use(
      http.post('/api/v1/auth/refresh', () => HttpResponse.json(sesion)),
      http.get(`/api/v1/publico/${SLUG}`, () => HttpResponse.json(CATALOGO)),
    );

  it('sin sesión lleva al ingreso de esa barbería', async () => {
    indicadorSesion.quitar();
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    expect(await screen.findByRole('button', { name: /^ingresar$/i })).toBeInTheDocument();
    expect(rutaActual()).toBe(`/b/${SLUG}/ingresar`);
  });

  // 009, T066: axe marcó label-content-name-mismatch (serious) en esta pantalla: el aria-label de los días y del menú
  // de la cuenta no incluía el texto visible ("Hoy", "Mañana", las iniciales). El nombre ahora va en texto.
  it('los días y el menú de la cuenta tienen un nombre accesible que incluye lo que se ve, sin aria-label', async () => {
    conSesionYCatalogo();
    servidor.use(http.get(`/api/v1/publico/${SLUG}/horarios`, () => HttpResponse.json({ horas: [] })));
    renderizar(`/b/${SLUG}/reservar?servicio=${SERVICIO}&barbero=${BARBERO}`);

    const grupo = await screen.findByRole('group', { name: 'Día' });
    const dias = within(grupo).getAllByRole('button');
    for (const dia of dias) expect(dia).not.toHaveAttribute('aria-label');
    expect(dias[0]).toHaveAccessibleName(/^Hoy, \S+, \d{1,2} de \S+(, cerrado)?$/);
    expect(dias[1]).toHaveAccessibleName(/^Mañana, \S+, \d{1,2} de \S+(, cerrado)?$/);
    // El catálogo solo atiende los martes: los demás días se anuncian cerrados y quedan deshabilitados.
    const cerrados = dias.filter((d) => d.hasAttribute('disabled'));
    expect(cerrados.length).toBeGreaterThan(0);
    for (const dia of cerrados) expect(dia).toHaveAccessibleName(/, cerrado$/);
    for (const dia of dias.slice(2)) expect(dia).toHaveAccessibleName(/^\S+, \d{1,2} de \S+(, cerrado)?$/);

    const cuenta = screen.getByRole('button', { name: 'Tu cuenta: Luis Huamán' });
    expect(cuenta).not.toHaveAttribute('aria-label');
  });

  it('la confirmación muestra todos los datos de la selección en la hora de la barbería', async () => {
    conSesionYCatalogo();
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    const resumen = await screen.findByRole('region', { name: /confirma tu cita/i });
    expect(screen.getByRole('heading', { level: 1, name: 'Reservar una cita' })).toBeInTheDocument();
    expect(screen.getAllByText('Barbería Huamanga').length).toBeGreaterThan(0);
    expect(resumen).toHaveTextContent('Corte clásico');
    expect(resumen).toHaveTextContent('Carlos Ñaupa');
    expect(resumen).toHaveTextContent(/martes,? 20 de octubre/i);
    expect(resumen).toHaveTextContent('10:00 (hora de la barbería)');
    expect(resumen).toHaveTextContent('30 min');
    expect(resumen).toHaveTextContent('S/ 25.00');
  });

  it('reutiliza la Idempotency-Key en los reintentos y muestra la cita confirmada', async () => {
    conSesionYCatalogo();
    const claves: (string | null)[] = [];
    let cuerpo: unknown;
    servidor.use(
      http.post('/api/v1/citas', async ({ request }) => {
        claves.push(request.headers.get('Idempotency-Key'));
        cuerpo = await request.json();
        // El primer intento se pierde (sin respuesta); el segundo crea la cita.
        return claves.length === 1 ? HttpResponse.error() : HttpResponse.json(CITA, { status: 201 });
      }),
    );
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /confirmar cita/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/no pudimos conectar/i);
    await usuario.click(screen.getByRole('button', { name: /confirmar cita/i }));

    const hecho = await screen.findByRole('region', { name: /tu cita está confirmada/i });
    expect(claves).toHaveLength(2);
    expect(claves[0]).toMatch(/^[0-9a-f-]{36}$/);
    expect(claves[1]).toBe(claves[0]);
    expect(cuerpo).toEqual({ servicioId: SERVICIO, barberoId: BARBERO, inicio: INICIO });
    expect(hecho).toHaveTextContent('Corte clásico');
    expect(hecho).toHaveTextContent('Carlos Ñaupa');
    expect(hecho).toHaveTextContent('10:00 (hora de la barbería)');
    expect(hecho).toHaveTextContent('S/ 25.00');
    expect(within(hecho).getByRole('link', { name: /ver mis citas/i })).toHaveAttribute('href', '/mis-citas');
  });

  // T027 de 008 · Con el adelanto activo, la cita nace PENDIENTE y la interfaz lleva a pagar el adelanto.
  it('una reserva con adelanto lleva a /mis-citas/:citaId/adelanto', async () => {
    conSesionYCatalogo();
    servidor.use(
      http.post('/api/v1/citas', () =>
        HttpResponse.json(
          {
            ...CITA,
            estado: 'PENDIENTE',
            adelanto: {
              citaId: CITA.id,
              estado: 'POR_PAGAR',
              montoCentimos: 500,
              precioCentimos: 2500,
              saldoCentimos: 2000,
              codigo: 'K7Q2MP',
              horaLimite: '2026-10-20T09:30:00-05:00',
              limiteRevision: '2026-10-20T10:00:00-05:00',
              pago: null,
              devueltoEn: null,
            },
          },
          { status: 201 },
        ),
      ),
    );
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    await userEvent.setup().click(await screen.findByRole('button', { name: /confirmar cita/i }));
    expect(await screen.findByRole('heading', { name: 'Pagar adelanto' })).toBeInTheDocument();
    expect(rutaActual()).toBe(`/mis-citas/${CITA.id}/adelanto`);
  });

  it('cambia la Idempotency-Key si cambia la selección', async () => {
    conSesionYCatalogo();
    const claves: (string | null)[] = [];
    servidor.use(
      http.post('/api/v1/citas', ({ request }) => {
        claves.push(request.headers.get('Idempotency-Key'));
        return error(500, 'ERROR_INTERNO', 'Ocurrió un error inesperado. Intenta de nuevo.');
      }),
    );
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /confirmar cita/i }));
    await screen.findByRole('alert');
    await usuario.click(screen.getByRole('button', { name: /elegir otra hora/i }));
    expect(await screen.findByText('11:00 (hora de la barbería)')).toBeInTheDocument();
    await usuario.click(screen.getByRole('button', { name: /confirmar cita/i }));
    await screen.findByRole('alert');

    expect(claves).toHaveLength(2);
    expect(claves[1]).not.toBe(claves[0]);
  });

  // Rediseño del 2026-11-24: la reserva guiada ya no vuelve al catálogo; se queda en la reserva con el servicio y el
  // barbero, y "Elegir otra hora" lleva al paso 3 del mismo día, con los horarios vueltos a pedir.
  it('ante 409 HORARIO_NO_DISPONIBLE lo explica y "Elegir otra hora" vuelve al paso 3 del mismo día', async () => {
    conSesionYCatalogo();
    servidor.use(
      http.post('/api/v1/citas', () =>
        error(409, 'HORARIO_NO_DISPONIBLE', 'Ese horario acaba de ocuparse. Elige otro.'),
      ),
    );
    const consultas = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const claveHorarios = clavesConsulta.horarios(SLUG, SERVICIO, '2026-10-20');
    consultas.setQueryData(claveHorarios, { horas: [] });
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`, consultas);
    const usuario = userEvent.setup();
    await usuario.click(await screen.findByRole('button', { name: /confirmar cita/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Ese horario acaba de ocuparse. Elige otro.');
    expect(screen.getByRole('button', { name: /confirmar cita/i })).toBeDisabled();
    // Los horarios guardados de ese día quedan vencidos: el paso 3 los vuelve a pedir.
    expect(consultas.getQueryState(claveHorarios)?.isInvalidated).toBe(true);

    const enPagina = screen.getAllByRole('button', { name: /elegir otra hora/i });
    await usuario.click(enPagina[0]);
    expect(await screen.findByRole('heading', { name: /qué día y a qué hora/i })).toBeInTheDocument();
    const ruta = new URLSearchParams(rutaActual()?.split('?')[1]);
    expect(ruta.get('servicio')).toBe(SERVICIO);
    expect(ruta.get('barbero')).toBe(BARBERO);
    expect(ruta.get('fecha')).toBe('2026-10-20');
    expect(ruta.get('inicio')).toBeNull();
  });

  // Rediseño del 2026-11-24: reserva guiada de punta a punta (1 Servicio, 2 Barbero, 3 Día y hora, 4 Confirmar).
  it('reserva guiada: servicio, barbero, día y hora, y confirmar, sin perder lo elegido', async () => {
    const abiertoSiempre: Catalogo = {
      ...CATALOGO,
      horario: {
        tramos: [0, 1, 2, 3, 4, 5, 6].map((d) => ({ diaSemana: d, inicio: '09:00', fin: '19:00' })),
      },
    };
    const consultasHorarios: string[] = [];
    let cuerpo: Record<string, unknown> | undefined;
    servidor.use(
      http.post('/api/v1/auth/refresh', () => HttpResponse.json(sesionCliente())),
      http.get(`/api/v1/publico/${SLUG}`, () => HttpResponse.json(abiertoSiempre)),
      http.get(`/api/v1/publico/${SLUG}/horarios`, ({ request }) => {
        const parametros = new URL(request.url).searchParams;
        consultasHorarios.push(parametros.toString());
        const fecha = parametros.get('fecha') as string;
        return HttpResponse.json({
          fecha,
          zonaHoraria: 'America/Lima',
          calculadoEn: new Date().toISOString(),
          servicioId: SERVICIO,
          horas: [
            { inicio: `${fecha}T10:00:00-05:00`, barberoIds: [BARBERO] },
            { inicio: `${fecha}T15:30:00-05:00`, barberoIds: [BARBERO] },
          ],
        });
      }),
      http.post('/api/v1/citas', async ({ request }) => {
        cuerpo = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({ ...CITA, inicio: cuerpo.inicio as string }, { status: 201 });
      }),
    );
    renderizar(`/b/${SLUG}/reservar`);
    const usuario = userEvent.setup();

    // Paso 1: el servicio.
    const progreso = await screen.findByRole('navigation', { name: /pasos de la reserva/i });
    expect(within(progreso).getByText('Servicio').closest('[aria-current]')).toHaveAttribute(
      'aria-current',
      'step',
    );
    await usuario.click(screen.getByRole('button', { name: /corte clásico/i }));

    // Paso 2: el barbero.
    await usuario.click(await screen.findByRole('button', { name: /carlos ñaupa/i }));

    // Paso 3: el día (el primero abierto viene elegido) y la hora; nada se reserva todavía.
    expect(await screen.findByRole('heading', { name: /qué día y a qué hora/i })).toBeInTheDocument();
    const tarde = await screen.findByRole('group', { name: /horas libres de la tarde/i });
    await usuario.click(within(tarde).getByRole('button', { name: '15:30' }));
    expect(within(tarde).getByRole('button', { name: '15:30' })).toHaveAttribute('aria-pressed', 'true');
    expect(consultasHorarios[0]).toContain(`servicio=${SERVICIO}`);
    const seleccion = screen.getByRole('region', { name: 'Tu selección' });
    expect(seleccion).toHaveTextContent('Corte clásico · S/ 25.00');
    expect(seleccion).toHaveTextContent('15:30');
    await usuario.click(within(seleccion).getByRole('button', { name: /continuar/i }));

    // Paso 4: confirmar, con todo lo elegido.
    const resumen = await screen.findByRole('region', { name: /confirma tu cita/i });
    expect(resumen).toHaveTextContent('Corte clásico · 30 min');
    expect(resumen).toHaveTextContent('Carlos Ñaupa');
    expect(resumen).toHaveTextContent('15:30 (hora de la barbería)');
    expect(resumen).toHaveTextContent('S/ 25.00');
    await usuario.click(screen.getByRole('button', { name: /confirmar cita/i }));

    expect(await screen.findByRole('region', { name: /tu cita está confirmada/i })).toBeInTheDocument();
    expect(cuerpo).toMatchObject({ servicioId: SERVICIO, barberoId: BARBERO });
    expect(String(cuerpo?.inicio)).toMatch(/T15:30:00-05:00$/);
  });

  it('con la sesión en otra barbería cambia de barbería; si no es cliente de ella, pide unirse', async () => {
    conSesionYCatalogo(sesionCliente('otra-barberia', 'Otra Barbería'));
    const cuerpos: Record<string, unknown>[] = [];
    servidor.use(
      http.post('/api/v1/auth/barberia', async ({ request }) => {
        const cuerpo = (await request.json()) as Record<string, unknown>;
        cuerpos.push(cuerpo);
        return cuerpo.aceptaPoliticaDatos
          ? HttpResponse.json(sesionCliente())
          : error(409, 'UNIRSE_REQUIERE_CONSENTIMIENTO', 'Para reservar aquí, acepta la política de datos.');
      }),
    );
    renderizar(`/b/${SLUG}/reservar?${SELECCION}`);
    const usuario = userEvent.setup();
    const casilla = await screen.findByLabelText(/política de tratamiento de datos/i);
    await usuario.type(screen.getByLabelText(/teléfono/i), '966123456');
    await usuario.click(casilla);
    await usuario.click(screen.getByRole('button', { name: /unirme y continuar/i }));

    expect(await screen.findByRole('region', { name: /confirma tu cita/i })).toBeInTheDocument();
    expect(cuerpos).toEqual([
      { barberia: SLUG },
      {
        barberia: SLUG,
        aceptaPoliticaDatos: true,
        versionPoliticaDatos: VERSION_POLITICA_DATOS,
        telefono: '966123456',
      },
    ]);
    expect(tokenEnMemoria.obtener()).toBe(`token-${SLUG}`);
  });
});
