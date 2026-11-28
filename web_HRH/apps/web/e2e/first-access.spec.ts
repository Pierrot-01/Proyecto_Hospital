import { expect, test } from '@playwright/test';

test('correo real → establecer contraseña → login por teclado', async ({ page, context }) => {
  test.skip(!process.env.E2E_FIRST_ACCESS_LINK, 'Ejecutar desde integración de identidad con IDENTITY_BROWSER_TESTS=1.');
  const password = process.env.E2E_FIRST_ACCESS_PASSWORD!;
  await page.goto(process.env.E2E_FIRST_ACCESS_LINK!);
  await expect(page.getByLabel(/^Nueva contraseña/)).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await page.getByLabel(/^Nueva contraseña/).fill(password);
  await page.getByLabel(/^Confirmar contraseña/).fill(password);
  await page.getByRole('button', { name: 'Guardar nueva contraseña' }).click();
  await expect(page.getByRole('status')).toContainText('Contraseña actualizada');
  await page.getByRole('link', { name: 'Iniciar sesión', exact: true }).click();
  await page.getByLabel('Número de documento').fill(process.env.E2E_FIRST_ACCESS_DOCUMENT!);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel(/^Contraseña/).press('Enter');
  await expect(page).toHaveURL(/\/app(?:\/|$)/);
  const session = (await context.cookies()).find((cookie) => cookie.name === 'hr_session');
  expect(session?.httpOnly).toBe(true);
  expect(session?.sameSite).toBe('Strict');
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
});
