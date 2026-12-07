// T053 de 009 (US2-1; FR-013): registro de una barbería `e2e-<sufijo>` y activación de una cuenta, en el navegador.
//
// En la aplicación, el registro de la barbería devuelve la sesión del propietario y lo lleva a su panel: la cuenta del
// propietario no recibe correo de activación (001; en 010 solo se exige verificar el correo al cliente). La cuenta que
// se ACTIVA con un enlace es la del barbero que crea el propietario: el panel le muestra el enlace de activación para
// entregárselo (001, FR-022). El recorrido sigue ese camino real; el buzón (Mailpit) lo usan reserva-cancelacion y
// asistente-falso para verificar el correo del cliente.
import { expect, test } from '@playwright/test';
import { contrasena, ingresarAlPanel, sufijo } from '../apoyo/datos';

test('una barbería se registra, el propietario ve su panel y un barbero activa su cuenta con el enlace', async ({
  page,
  browser,
}) => {
  const s = sufijo();
  const nombreBarberia = `e2e-${s}`;
  const propietario = {
    nombre: 'Propietaria E2E',
    correo: `propietario.e2e-${s}@ejemplo.test`,
    clave: contrasena(),
  };

  // 1. Registro de la barbería.
  await page.goto('/registro');
  await expect(page.getByRole('heading', { name: 'Registra tu barbería' })).toBeVisible();
  await page.getByLabel('Nombre de la barbería').fill(nombreBarberia);
  await page.getByLabel('Tu nombre').fill(propietario.nombre);
  await page.getByLabel('Correo').fill(propietario.correo);
  await page.getByLabel('Contraseña', { exact: true }).fill(propietario.clave);
  await page.getByRole('checkbox', { name: /términos de uso/ }).check();
  await page.getByRole('checkbox', { name: /política de tratamiento de datos/ }).check();
  await page.getByRole('button', { name: 'Crear mi barbería' }).click();

  // 2. El propietario llega a su panel, con su barbería.
  await expect(page).toHaveURL(/\/app$/);
  await expect(page.getByText(nombreBarberia).first()).toBeVisible();

  // 3. Crea la cuenta de un barbero; el panel muestra el enlace de activación.
  await page.goto('/app/usuarios');
  const nuevo = page.getByRole('region', { name: 'Nuevo barbero' });
  const barbero = { nombre: 'Barbero E2E', correo: `barbero.e2e-${s}@ejemplo.test`, clave: contrasena() };
  await nuevo.getByLabel('Nombre').fill(barbero.nombre);
  await nuevo.getByLabel('Correo').fill(barbero.correo);
  await nuevo.getByRole('button', { name: 'Crear barbero' }).click();
  const campoEnlace = page.getByRole('textbox', { name: 'Enlace de activación' });
  await expect(campoEnlace).toBeVisible();
  const enlace = new URL(await campoEnlace.inputValue());
  expect(enlace.pathname).toBe('/activar');

  // 4. El barbero, en otro navegador, activa su cuenta y entra al panel de la barbería.
  const contexto = await browser.newContext();
  const otra = await contexto.newPage();
  try {
    await otra.goto(`${enlace.pathname}${enlace.search}`);
    await expect(otra.getByRole('heading', { name: 'Activa tu cuenta' })).toBeVisible();
    await otra.getByLabel('Contraseña', { exact: true }).fill(barbero.clave);
    await otra.getByLabel('Repite la contraseña').fill(barbero.clave);
    await otra.getByRole('button', { name: 'Activar mi cuenta' }).click();
    await expect(otra).toHaveURL(/\/ingresar$/);
    await expect(otra.getByText('Tu cuenta está activa')).toBeVisible();
    await ingresarAlPanel(otra, barbero.correo, barbero.clave);
    await expect(otra.getByText(nombreBarberia).first()).toBeVisible();
  } finally {
    await contexto.close();
  }

  // 5. El propietario ve al barbero activo en su equipo.
  await page.reload();
  const fila = page.getByRole('list', { name: 'Usuarios de la barbería' }).getByRole('listitem').filter({
    hasText: barbero.nombre,
  });
  await expect(fila.getByText('Activo', { exact: true })).toBeVisible();
});
