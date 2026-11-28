import { expect, test, type Page } from '@playwright/test';

async function loginAs(page: Page, documentNumber: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Número de documento').fill(documentNumber);
  await page.getByLabel(/^Contraseña/).fill(password);
  await page.getByLabel(/^Contraseña/).press('Enter');
  await expect(page).toHaveURL(/\/app(?:\/|$)/);
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
}

async function logout(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page).toHaveURL(/\/login/);
}

test('pantallas 001 US5, 003 Programación Médica, Representaciones y Auditoría en Chromium real', async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  test.skip(
    !process.env.E2E_ADMIN_SEED_JSON,
    'Ejecutar desde integración real con ADMIN_BROWSER_TESTS=1.',
  );

  const seed = JSON.parse(process.env.E2E_ADMIN_SEED_JSON!) as {
    password: string;
    adminDoc: string;
    admisionDoc: string;
    auditorDoc: string;
    patientDoc: string;
    newUserDoc: string;
    newUserEmail: string;
    targetDoc: string;
    newSpecCode: string;
    freshDoctorUserId: string;
    freshDoctorCmp: string;
    nextMonday: string;
  };

  // 1. PACIENTE: denegación de acceso a pantallas administrativas y de auditoría (/403)
  await loginAs(page, seed.patientDoc, seed.password);
  for (const ruta of ['/app/admin/users', '/app/admin/schedules', '/app/audit']) {
    await page.goto(ruta);
    await expect(page.getByText('403')).toBeVisible();
  }
  await page.goto('/app');
  await logout(page);

  // 2. ADMINISTRADOR — Feature 001 US5 completo
  await loginAs(page, seed.adminDoc, seed.password);
  await page.getByRole('link', { name: 'Usuarios y Roles' }).click();
  await expect(page.getByRole('heading', { name: 'Administración de Cuentas y Roles' })).toBeVisible();

  // 2a. Crear usuario SIN correo -> activación rechazada (422) -> editar para añadir correo y teléfono -> activar correctamente (ACTIVO)
  await page.getByRole('button', { name: 'Nuevo usuario' }).click();
  await page.getByLabel(/Número de documento/).fill(seed.newUserDoc);
  await page.getByLabel(/^Nombres/).fill('Sofía');
  await page.getByLabel(/^Apellidos/).fill('CreadaE2E');
  await page.getByRole('button', { name: 'Crear usuario' }).click();

  await page.locator('#users-search').fill(seed.newUserDoc);
  const newUserRow = page.locator('tbody tr', { hasText: seed.newUserDoc });
  await expect(newUserRow).toBeVisible();
  await expect(newUserRow).toContainText('INACTIVO');
  await expect(newUserRow).toContainText('Sin correo');

  // Intentar activar sin correo -> 422 visible y sigue INACTIVO
  await newUserRow.getByRole('button', { name: 'Activar' }).click();
  await expect(page.getByRole('alert')).toContainText(/correo electrónico/i);
  await expect(newUserRow).toContainText('INACTIVO');

  // Editar datos de cuenta admitidos por UpdateUserRequest (nombres, correo, teléfono)
  await newUserRow.getByRole('button', { name: 'Editar' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Editar datos de cuenta' });
  await expect(editDialog).toBeVisible();
  await editDialog.getByLabel(/^Nombres/).fill('Sofía Elena');
  await editDialog.getByLabel(/Correo institucional/).fill(seed.newUserEmail);
  await editDialog.getByLabel(/Teléfono/).fill('987654321');
  await editDialog.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(editDialog).toBeHidden();
  await expect(newUserRow).toContainText('Sofía Elena CreadaE2E');
  await expect(newUserRow).toContainText(seed.newUserEmail);
  await expect(newUserRow).toContainText('987654321');

  // Ahora sí activar -> pasa a ACTIVO
  await newUserRow.getByRole('button', { name: 'Activar' }).click();
  await expect(newUserRow).toContainText('ACTIVO');

  // 2b. Segundo contexto real para Mateo ObjetivoE2E: asignación de roles, revocación efectiva de sesiones, bloqueo administrativo y desbloqueo
  const targetContext = await browser.newContext();
  const targetPage = await targetContext.newPage();
  try {
    await loginAs(targetPage, seed.targetDoc, seed.password);
    const meInicial = await targetPage.request.get('/api/v1/auth/me');
    expect(meInicial.status()).toBe(200);
    const meInicialBody = (await meInicial.json()) as { roles: string[] };
    expect(meInicialBody.roles).toEqual(['LABORATORIO']);

    await page.locator('#users-search').fill(seed.targetDoc);
    const targetRow = page.locator('tbody tr', { hasText: seed.targetDoc });
    await expect(targetRow).toBeVisible();

    // Asignación de roles: agregar IMAGENES y verificar persistencia real
    await targetRow.getByRole('button', { name: 'Roles' }).click();
    const rolesDialog = page.getByRole('dialog', { name: 'Asignar roles de usuario' });
    await expect(rolesDialog).toBeVisible();
    await rolesDialog.getByLabel('IMAGENES').check();
    await rolesDialog.getByRole('button', { name: 'Guardar roles' }).click();
    await expect(rolesDialog).toBeHidden();
    await expect(targetRow).toContainText('LABORATORIO');
    await expect(targetRow).toContainText('IMAGENES');

    // Revocación efectiva de sesiones: sesión activa en targetContext cae a 401 inmediatamente
    await targetRow.getByRole('button', { name: 'Revocar sesiones' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Sesiones revocadas' })).toBeVisible();
    const meRevocado = await targetPage.request.get('/api/v1/auth/me');
    expect(meRevocado.status()).toBe(401);

    // Re-iniciar sesión en targetContext para verificar que el bloqueo administrativo también revoca sesiones e impide acceso
    await loginAs(targetPage, seed.targetDoc, seed.password);
    const meConNuevoRol = await targetPage.request.get('/api/v1/auth/me');
    expect(meConNuevoRol.status()).toBe(200);
    const meConNuevoRolBody = (await meConNuevoRol.json()) as { roles: string[] };
    expect(meConNuevoRolBody.roles).toContain('IMAGENES');

    // Bloqueo administrativo (PATCH /users/:id { status: 'BLOQUEADO' })
    await targetRow.getByRole('button', { name: 'Bloquear' }).click();
    await expect(targetRow).toContainText('BLOQUEADO');
    const meTrasBloqueo = await targetPage.request.get('/api/v1/auth/me');
    expect(meTrasBloqueo.status()).toBe(401);

    // Intentar login mientras está bloqueado -> rechazado
    await targetPage.goto('/login');
    await targetPage.getByLabel('Número de documento').fill(seed.targetDoc);
    await targetPage.getByLabel(/^Contraseña/).fill(seed.password);
    await targetPage.getByLabel(/^Contraseña/).press('Enter');
    await expect(targetPage.getByRole('alert')).toBeVisible();
    await expect(targetPage).toHaveURL(/\/login/);

    // Desbloqueo administrativo (POST /users/:id/unlock -> 204 -> ACTIVO)
    await targetRow.getByRole('button', { name: 'Desbloquear' }).click();
    await expect(targetRow).toContainText('ACTIVO');

    // Tras desbloquear, el usuario vuelve a poder iniciar sesión
    await loginAs(targetPage, seed.targetDoc, seed.password);
    expect((await targetPage.request.get('/api/v1/auth/me')).status()).toBe(200);
  } finally {
    await targetContext.close();
  }

  // 2c. Protección del último administrador activo (409 al bloquear y 409 al retirar rol ADMINISTRADOR)
  await page.locator('#users-search').fill(seed.adminDoc);
  const adminRow = page.locator('tbody tr', { hasText: seed.adminDoc });
  await expect(adminRow).toBeVisible();

  await adminRow.getByRole('button', { name: 'Bloquear' }).click();
  await expect(page.getByRole('alert')).toContainText(/último administrador activo/i);
  await expect(adminRow).toContainText('ACTIVO');

  await adminRow.getByRole('button', { name: 'Roles' }).click();
  const adminRolesDialog = page.getByRole('dialog', { name: 'Asignar roles de usuario' });
  await expect(adminRolesDialog).toBeVisible();
  await adminRolesDialog.getByLabel('AUDITOR').check();
  await adminRolesDialog.getByLabel('ADMINISTRADOR').uncheck();
  await adminRolesDialog.getByRole('button', { name: 'Guardar roles' }).click();
  await expect(adminRolesDialog.getByRole('alert')).toContainText(/último administrador activo/i);
  await page.keyboard.press('Escape');
  await expect(adminRolesDialog).toBeHidden();
  await expect(adminRow).toContainText('ADMINISTRADOR');

  // 3. ADMINISTRADOR — Feature 003 Programación Médica completa
  await page.getByRole('link', { name: 'Programación Médica' }).click();
  await expect(
    page.getByRole('heading', { name: 'Programación Médica, Especialidades y Agendas' }),
  ).toBeVisible();

  // 3a. Crear especialidad
  await page.getByLabel(/^Código/).fill(seed.newSpecCode);
  await page.getByLabel(/^Nombre/).fill('Dermatología E2E');
  await page.getByLabel(/^Descripción/).fill('Especialidad dermatológica de prueba');
  await page.getByRole('button', { name: 'Crear especialidad' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Dermatología E2E' })).toBeVisible();

  // 3b. Vincular médico + error por duplicado
  await page.getByRole('tab', { name: 'Médicos' }).click();
  await page.locator('#doc-user-id').fill(seed.freshDoctorUserId);
  await page
    .locator('#doc-spec-id')
    .selectOption({ label: `Dermatología E2E (${seed.newSpecCode})` });
  await page.locator('#doc-cmp').fill(seed.freshDoctorCmp);
  await page.getByRole('button', { name: 'Vincular médico' }).click();
  await expect(page.locator('tbody tr', { hasText: seed.freshDoctorCmp })).toBeVisible();

  // Intentar duplicar vinculación del mismo médico/CMP -> error visible
  await page.locator('#doc-user-id').fill(seed.freshDoctorUserId);
  await page
    .locator('#doc-spec-id')
    .selectOption({ label: `Dermatología E2E (${seed.newSpecCode})` });
  await page.locator('#doc-cmp').fill(seed.freshDoctorCmp);
  await page.getByRole('button', { name: 'Vincular médico' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  // Obtener doctorId real del nuevo médico vinculado
  const doctorsRes = await page.request.get('/api/v1/doctors?includeInactive=true');
  expect(doctorsRes.status()).toBe(200);
  const doctorsList = (await doctorsRes.json()) as Array<{ id: string; cmpNumber: string }>;
  const freshDoctor = doctorsList.find((d) => d.cmpNumber === seed.freshDoctorCmp);
  expect(freshDoctor).toBeDefined();
  const freshDoctorId = freshDoctor!.id;

  // 3c. Configurar turno semanal (Lunes 08:00-10:00, 30 min -> 4 cupos) + error por solapamiento
  await page.getByRole('tab', { name: 'Agendas y Bloqueos' }).click();
  await page.locator('#sch-doctor').selectOption(freshDoctorId);
  await page.locator('#sch-day').selectOption('1');
  await page.locator('#sch-start').fill('08:00');
  await page.locator('#sch-end').fill('10:00');
  await page.locator('#sch-duration').fill('30');
  await page.locator('#sch-consultorio').fill('Consultorio 305');
  await page.getByRole('button', { name: 'Guardar turno semanal' }).click();
  await expect(page.locator('tbody tr', { hasText: 'Consultorio 305' })).toBeVisible();

  // Intentar solapamiento en el mismo día y médico -> error 409 visible
  await page.locator('#sch-start').fill('09:00');
  await page.locator('#sch-end').fill('11:00');
  await page.getByRole('button', { name: 'Guardar turno semanal' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  // 3d. Comprobar disponibilidad real (4 cupos el próximo lunes)
  const availBefore = await page.request.get(
    `/api/v1/availability?doctorId=${encodeURIComponent(freshDoctorId)}&dateFrom=${seed.nextMonday}&dateTo=${seed.nextMonday}`,
  );
  expect(availBefore.status()).toBe(200);
  const availBeforeBody = (await availBefore.json()) as { slots: unknown[]; total: number };
  expect(availBeforeBody.slots.length).toBe(4);

  // 3e. Bloquear agenda del día -> disponibilidad cae a 0 cupos
  await page.locator('#block-doctor').selectOption(freshDoctorId);
  await page.locator('#block-date').fill(seed.nextMonday);
  await page.locator('#block-reason').fill('Licencia médica de emergencia E2E');
  await page.getByRole('button', { name: 'Bloquear agenda del día' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Agenda bloqueada' })).toBeVisible();

  const availBlocked = await page.request.get(
    `/api/v1/availability?doctorId=${encodeURIComponent(freshDoctorId)}&dateFrom=${seed.nextMonday}&dateTo=${seed.nextMonday}`,
  );
  expect(availBlocked.status()).toBe(200);
  const availBlockedBody = (await availBlocked.json()) as { slots: unknown[]; total: number };
  expect(availBlockedBody.slots.length).toBe(0);

  // 3f. Desbloquear agenda del día -> disponibilidad vuelve a 4 cupos
  await page.getByRole('button', { name: 'Desbloquear fecha' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Bloqueo levantado' })).toBeVisible();

  const availUnblocked = await page.request.get(
    `/api/v1/availability?doctorId=${encodeURIComponent(freshDoctorId)}&dateFrom=${seed.nextMonday}&dateTo=${seed.nextMonday}`,
  );
  expect(availUnblocked.status()).toBe(200);
  const availUnblockedBody = (await availUnblocked.json()) as { slots: unknown[]; total: number };
  expect(availUnblockedBody.slots.length).toBe(4);
  await logout(page);

  // 4. AGENTE_ADMISION: sin acceso a pantallas de administrador (/403), pero aprueba representación pendiente con constancia en /app/representations
  await loginAs(page, seed.admisionDoc, seed.password);
  for (const ruta of ['/app/admin/users', '/app/admin/schedules']) {
    await page.goto(ruta);
    await expect(page.getByText('403')).toBeVisible();
  }
  await page.goto('/app/representations');
  await expect(
    page.getByRole('heading', { name: 'Representaciones Legales y Vínculos Autorizados' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Aprobar con constancia' }).first().click();
  await page
    .getByLabel(/Constancia documental verificada/)
    .fill('Partida municipal E2E N° 77412 verificada en ventanilla');
  await page.getByRole('button', { name: 'Confirmar aprobación' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Representación aprobada' })).toBeVisible();
  await logout(page);

  // 5. AUDITOR: consulta bitácora inmutable en /app/audit y verifica filas reales sin error 500
  await loginAs(page, seed.auditorDoc, seed.password);
  await page.getByRole('link', { name: 'Auditoría' }).click();
  await expect(
    page.getByRole('heading', { name: 'Bitácora Inmutable de Auditoría Forense' }),
  ).toBeVisible();
  await expect(page.locator('tbody tr').first()).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await logout(page);
});
