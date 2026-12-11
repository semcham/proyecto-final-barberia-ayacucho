// T157 de 009 (US8, fase 8; FR-043, FR-044; research R11): en el navegador, el subdominio de una barbería muestra
// la misma página pública que /b/<slug>. PREPARADO, NO PUBLICADO: corre contra el Nginx LOCAL con el override de la
// EC2 (despliegue-aws/docker-compose.aws.yml), sin DNS ni certificado. Chromium resuelve ayacuchobarber.shop y
// *.ayacuchobarber.shop hacia 127.0.0.1 (--host-resolver-rules, en playwright.config.ts) y el puente del 8080 lleva
// los bytes a nginx:8080. Las comprobaciones sin navegador van directo a 127.0.0.1 con el Host elegido: ninguna
// solicitud de esta prueba sale hacia el dominio real.
//
// Es un proyecto aparte ("subdominio"), no un sexto recorrido: los 5 recorridos de US2 y su evaluación de estabilidad
// ("5 de 5") no cambian, y sin el override de la EC2 este Nginx no tiene el server del subdominio.
// Ejecutar: docker compose ... --profile e2e run --rm e2e npx playwright test --project=subdominio
import { request as pedir } from 'node:http';
import { expect, test } from '@playwright/test';
import { CENTRO } from '../apoyo/datos';

const DOMINIO = 'ayacuchobarber.shop';
const SLUG = CENTRO.slugEsperado;
const SUBDOMINIO = `http://${SLUG}.${DOMINIO}:8080`;

/** GET a 127.0.0.1:8080 (el puente hacia nginx) con un Host elegido, sin seguir redirecciones. */
function cabecerasCon(host: string, ruta = '/'): Promise<{ estado: number; location?: string }> {
  return new Promise((resolver, rechazar) => {
    const solicitud = pedir({ host: '127.0.0.1', port: 8080, path: ruta, headers: { Host: host } }, (r) => {
      r.resume();
      resolver({ estado: r.statusCode ?? 0, location: r.headers.location });
    });
    solicitud.on('error', rechazar);
    solicitud.end();
  });
}

test('el subdominio de la barbería muestra su página pública, igual que /b/<slug>', async ({ page }) => {
  // Sin el override de la EC2, este Nginx no redirige el subdominio: se dice claramente, sin pasar en falso.
  const inicial = await cabecerasCon(`${SLUG}.${DOMINIO}`);
  expect(
    inicial,
    'GET / en el subdominio debe responder 302: ¿está levantado Nginx con despliegue-aws/docker-compose.aws.yml?',
  ).toEqual({ estado: 302, location: `/b/${SLUG}` });

  await page.goto(`${SUBDOMINIO}/`);
  await expect(page).toHaveURL(`${SUBDOMINIO}/b/${SLUG}`);
  await expect(page.getByRole('heading', { name: CENTRO.nombre }).first()).toBeVisible();
  const servicio = CENTRO.servicios[0].nombre;
  await expect(page.getByText(servicio).first()).toBeVisible();

  // La misma página por la ruta de siempre, en el dominio raíz (FR-044).
  await page.goto(`http://${DOMINIO}:8080/b/${SLUG}`);
  await expect(page.getByRole('heading', { name: CENTRO.nombre }).first()).toBeVisible();
  await expect(page.getByText(servicio).first()).toBeVisible();
});

test('un reservado (api) no abre ninguna barbería: redirige a la raíz', async () => {
  expect(await cabecerasCon(`api.${DOMINIO}`)).toEqual({ estado: 301, location: `https://${DOMINIO}/` });
});
