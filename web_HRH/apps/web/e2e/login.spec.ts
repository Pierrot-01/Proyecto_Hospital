import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const tipoDocumento = process.env.E2E_DOCUMENT_TYPE ?? 'DNI';
const numeroDocumento = process.env.E2E_DOCUMENT_NUMBER ?? '';
const password = process.env.E2E_PASSWORD ?? '';

test.describe('Inicio de sesión', () => {
  test.skip(
    numeroDocumento === '' || password === '',
    'Defina E2E_DOCUMENT_NUMBER y E2E_PASSWORD para ejecutar la prueba E2E.',
  );

  test('inicia sesión por teclado sin almacenar tokens en el navegador', async ({
    page,
    context,
  }) => {
    await page.goto('/login');

    await page.getByLabel('Tipo de documento').selectOption(tipoDocumento);
    await page.getByLabel('Número de documento').fill(numeroDocumento);
    // La etiqueta incluye el asterisco de campo obligatorio y el botón contiguo se
    // llama «Mostrar contraseña»: se ancla el inicio para seleccionar solo el campo.
    await page.getByLabel(/^Contraseña/).fill(password);

    // Envío exclusivamente por teclado (Enter), sin usar el ratón.
    await page.getByLabel(/^Contraseña/).press('Enter');

    await expect(page).toHaveURL(/\/app(\/|$)/, { timeout: 15_000 });

    const cookies = await context.cookies();
    const sesion = cookies.find((cookie) => cookie.name === 'hr_session');
    expect(sesion, 'La cookie de sesión debe existir').toBeDefined();
    expect(sesion?.httpOnly).toBe(true);
    expect(sesion?.sameSite).toBe('Strict');

    const almacenamiento = await page.evaluate(() => ({
      local: localStorage.length,
      sesion: sessionStorage.length,
    }));
    expect(almacenamiento.local).toBe(0);
    expect(almacenamiento.sesion).toBe(0);

    const accesibilidad = await new AxeBuilder({ page }).analyze();
    expect(accesibilidad.violations).toEqual([]);
  });
});
