import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

function crearPngValido(width: number, height: number): Buffer {
  const crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    crcTable[n] = c >>> 0;
  }
  const crc32 = (buf: Buffer): number => {
    let c = 0xffffffff;
    for (let i = 0; i < buf.length; i += 1) {
      c = crcTable[(c ^ buf[i]!) & 0xff]! ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  };
  const chunk = (type: string, data: Buffer): Buffer => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length, 0);
    const typeBuf = Buffer.from(type, 'ascii');
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([len, typeBuf, data, crcBuf]);
  };

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  // Cada fila: 1 byte de filtro (0) + width * 3 bytes RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (1 + width * 3);
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      raw[px] = x % 2 === 0 ? 220 : 30;
      raw[px + 1] = 80;
      raw[px + 2] = x % 2 === 0 ? 40 : 210;
    }
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const MINIMAL_PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000010 00000 n \n0000000060 00000 n \n0000000117 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF\n',
);

const MINIMAL_PDF_V2 = Buffer.from(
  '%PDF-1.4\n% Corrected v2\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >> endobj\nxref\n0 4\n0000000000 65535 f \n0000000025 00000 n \n0000000075 00000 n \n0000000132 00000 n \ntrailer << /Size 4 /Root 1 0 R >>\nstartxref\n205\n%%EOF\n',
);

// PNG válido 2x1 píxeles con CRC32 y zlib reales (proporción exacta 2:1)
const MINIMAL_PNG_2X1 = crearPngValido(2, 1);

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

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

test('circuito completo 004 → 005 → 006 en navegador real: bytes/hash, motivo previo, Canvas 2:1, conflicto 409, archivo ausente 404 y revocación', async ({
  page,
}) => {
  test.setTimeout(120_000);
  test.skip(
    !process.env.E2E_DIAGNOSTICS_SEED_JSON,
    'Ejecutar desde integración real con DIAGNOSTICS_BROWSER_TESTS=1.',
  );

  const seed = JSON.parse(process.env.E2E_DIAGNOSTICS_SEED_JSON!) as {
    password: string;
    labDoc: string;
    imgDoc: string;
    doctorDoc: string;
    patientDoc: string;
    patientId: string;
    representativeDoc: string;
    dependentDoc: string;
    dependentId: string;
    representationId: string;
    missingFileResultId: string;
    missingFileExamName: string;
    conflictStudyExamName: string;
    conflictStudyId: string;
    expiredPresignedUrl: string;
  };

  // 1. LABORATORIO: acceso, rol incorrecto -> 403, accesibilidad, error 404 y carga multipart real
  await loginAs(page, seed.labDoc, seed.password);
  await page.getByRole('link', { name: 'Carga de laboratorio' }).click();
  await expect(page.getByRole('heading', { name: 'Carga de resultados de laboratorio' })).toBeVisible();

  await page.goto('/app/diagnostics/imaging');
  await expect(page.getByText('403')).toBeVisible();
  await page.goto('/app/diagnostics/laboratory');

  const axeLab = await new AxeBuilder({ page }).analyze();
  expect(axeLab.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')).toEqual(
    [],
  );

  // Error de carga: paciente inexistente -> 404 comprensible
  await page.getByLabel(/Documento del paciente/).fill('99999999');
  await page.getByLabel(/Código de examen/).fill('ERR-404');
  await page.getByLabel(/Nombre del examen/).fill('Examen inexistente');
  await page.locator('#lab-pdf-file').setInputFiles({
    name: 'lab-err.pdf',
    mimeType: 'application/pdf',
    buffer: MINIMAL_PDF,
  });
  await page.getByRole('button', { name: 'Cargar resultado de laboratorio' }).click();
  await expect(page.getByRole('alert')).toBeVisible();

  // Carga válida para el paciente titular
  await page.getByLabel(/Documento del paciente/).fill(seed.patientDoc);
  await page.getByLabel(/Código de examen/).fill('HEM-E2E');
  await page.getByLabel(/Nombre del examen/).fill('Hemograma Completo E2E');
  await page.locator('#lab-pdf-file').setInputFiles({
    name: 'hemograma-v1.pdf',
    mimeType: 'application/pdf',
    buffer: MINIMAL_PDF,
  });
  await page.getByRole('button', { name: 'Cargar resultado de laboratorio' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Carga registrada' })).toBeVisible();
  await logout(page);

  // 2. PACIENTE antes de aprobación: estado pendiente sin botón de descarga y 403 directo en backend
  await loginAs(page, seed.patientDoc, seed.password);
  await page.getByRole('link', { name: 'Mis resultados' }).click();
  const hemCard = page.locator('article', { hasText: 'Hemograma Completo E2E' });
  await expect(hemCard).toBeVisible();
  await expect(hemCard.getByText('En proceso de validación médica')).toBeVisible();
  await expect(hemCard.getByRole('button', { name: 'Descargar PDF' })).toHaveCount(0);

  const listResp = await page.request.get(`/api/v1/diagnostics/results/patient/${seed.patientId}`);
  expect(listResp.status()).toBe(200);
  const items = (await listResp.json()) as Array<{ id: string; examName: string }>;
  const hemItem = items.find((i) => i.examName === 'Hemograma Completo E2E');
  expect(hemItem).toBeDefined();
  const deniedDownload = await page.request.get(
    `/api/v1/diagnostics/results/${hemItem!.id}/download`,
  );
  expect(deniedDownload.status()).toBe(403);
  await logout(page);

  // 3. MÉDICO VALIDADOR: previsualiza PDF real y devuelve para corrección con motivo obligatorio
  const motivoDevolucion = 'Falta unidad de medida en plaquetas.';
  await loginAs(page, seed.doctorDoc, seed.password);
  await page.getByRole('link', { name: 'Validación médica' }).click();
  const hemRow = page.locator('tr', { hasText: 'Hemograma Completo E2E' });
  await expect(hemRow).toBeVisible();
  await hemRow.getByRole('button', { name: 'Revisar estudio' }).click();
  await expect(page.locator('iframe[title*="Vista previa del informe"]')).toBeVisible();

  await page.getByRole('button', { name: 'Devolver para corrección' }).click();
  await page.getByLabel(/Motivo técnico de devolución/).fill(motivoDevolucion);
  await page.getByRole('button', { name: 'Confirmar devolución para corrección' }).click();
  await expect(hemRow).toHaveCount(0);
  await logout(page);

  // 4. LABORATORIO: consulta observación devuelta y reenvía corregido con expectedVersion
  await loginAs(page, seed.labDoc, seed.password);
  await page.getByRole('link', { name: 'Carga de laboratorio' }).click();
  await expect(page.getByText(motivoDevolucion)).toBeVisible();
  const labRow = page.locator('tr', { hasText: 'Hemograma Completo E2E' });
  await labRow.getByRole('button', { name: 'Corregir y reenviar' }).click();
  await page.locator('#lab-rectify-pdf').setInputFiles({
    name: 'hemograma-v2.pdf',
    mimeType: 'application/pdf',
    buffer: MINIMAL_PDF_V2,
  });
  await page.getByRole('button', { name: 'Reenviar informe corregido' }).click();
  await expect(labRow.getByText('Pendiente de validación')).toBeVisible();
  await logout(page);

  // 5. PACIENTE tras reenvío: sigue sin ver el motivo previo ni enlace de descarga
  await loginAs(page, seed.patientDoc, seed.password);
  await page.getByRole('link', { name: 'Mis resultados' }).click();
  await expect(page.getByText(motivoDevolucion)).toHaveCount(0);
  await logout(page);

  // 6. IMÁGENES: carga estudio con placa PNG 2x1 para el dependiente (representado)
  await loginAs(page, seed.imgDoc, seed.password);
  await page.getByRole('link', { name: 'Carga de imágenes' }).click();
  await page.getByLabel(/Documento del paciente/).fill(seed.dependentDoc);
  await page.getByLabel(/Código de estudio/).fill('RX-E2E');
  await page.getByLabel(/Nombre del estudio/).fill('Radiografía Tórax E2E');
  await page.locator('#img-report-pdf').setInputFiles({
    name: 'rx-informe.pdf',
    mimeType: 'application/pdf',
    buffer: MINIMAL_PDF,
  });
  await page.locator('#img-key-images').setInputFiles({
    name: 'placa-torax.png',
    mimeType: 'image/png',
    buffer: MINIMAL_PNG_2X1,
  });
  await page.getByRole('button', { name: 'Cargar estudio de imágenes' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Estudio registrado' })).toBeVisible();
  await logout(page);

  // 7. MÉDICO VALIDADOR: verifica que el motivo previo SIGUE visible tras reenvío, aprueba ambos y comprueba conflicto 409
  await loginAs(page, seed.doctorDoc, seed.password);
  await page.getByRole('link', { name: 'Validación médica' }).click();

  const hemRowV2 = page.locator('tr', { hasText: 'Hemograma Completo E2E' });
  await expect(hemRowV2).toBeVisible();
  await expect(hemRowV2).toContainText(motivoDevolucion);
  await hemRowV2.getByRole('button', { name: 'Revisar estudio' }).click();
  await expect(page.getByText(`Observación previa registrada: ${motivoDevolucion}`)).toBeVisible();

  await page.getByRole('button', { name: 'Aprobar y firmar' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Aprobar y firmar resultado' }).click();
  await expect(hemRowV2).toHaveCount(0);

  const rxRow = page.locator('tr', { hasText: 'Radiografía Tórax E2E' });
  await expect(rxRow).toBeVisible();
  await rxRow.getByRole('button', { name: 'Revisar estudio' }).click();
  await page.getByRole('button', { name: 'Aprobar y firmar' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Aprobar y firmar resultado' }).click();
  await expect(rxRow).toHaveCount(0);

  // Conflicto de versión (409): abrir revisión del estudio conflictStudy, rectificarlo en segundo plano y luego intentar aprobar con versión obsoleta
  const conflictRow = page.locator('tr', { hasText: seed.conflictStudyExamName });
  await expect(conflictRow).toBeVisible();
  await conflictRow.getByRole('button', { name: 'Revisar estudio' }).click();
  await expect(page.locator('iframe[title*="Vista previa del informe"]')).toBeVisible();

  // Simular edición concurrente real mediante un segundo contexto autenticado como LABORATORIO
  const labContext = await page.context().browser()!.newContext({
    baseURL: new URL(page.url()).origin,
  });
  const labPage = await labContext.newPage();
  await loginAs(labPage, seed.labDoc, seed.password);
  const csrfLab = String(
    ((await (await labPage.request.get('/api/v1/auth/csrf')).json()) as { csrfToken: string })
      .csrfToken,
  );
  const rectifyResp = await labPage.request.put(
    `/api/v1/diagnostics/laboratory/results/${seed.conflictStudyId}/file`,
    {
      headers: { 'X-CSRF-Token': csrfLab },
      multipart: {
        expectedVersion: '1',
        file: {
          name: 'concurrent-v2.pdf',
          mimeType: 'application/pdf',
          buffer: MINIMAL_PDF_V2,
        },
      },
    },
  );
  expect(rectifyResp.status()).toBe(200);
  await labContext.close();

  // El médico intenta aprobar con la versión v1 obsoleta -> 409 Conflict visible en UI sin sobrescribir
  await page.getByRole('button', { name: 'Aprobar y firmar' }).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Aprobar y firmar resultado' }).click();
  await expect(page.getByRole('alert')).toContainText('Conflicto de versión (409)');
  await page.getByRole('button', { name: 'Cerrar' }).click();
  await logout(page);

  // 8. PACIENTE TITULAR: descarga real PDF y compara bytes/SHA-256 exactos + archivo ausente 404 + enlace vencido 403
  await loginAs(page, seed.patientDoc, seed.password);
  await page.getByRole('link', { name: 'Mis resultados' }).click();
  const hemApprovedCard = page.locator('article', { hasText: 'Hemograma Completo E2E' });
  await expect(hemApprovedCard).toBeVisible();
  await expect(hemApprovedCard.getByText('Publicado y Disponible')).toBeVisible();

  const [pdfDownload] = await Promise.all([
    page.waitForEvent('download'),
    hemApprovedCard.getByRole('button', { name: 'Descargar PDF' }).click(),
  ]);
  const pdfPath = await pdfDownload.path();
  expect(pdfPath).toBeTruthy();
  const downloadedPdfBytes = readFileSync(pdfPath!);
  expect(downloadedPdfBytes.equals(MINIMAL_PDF_V2)).toBe(true);
  expect(sha256(downloadedPdfBytes)).toBe(sha256(MINIMAL_PDF_V2));

  // Archivo físico ausente en MinIO -> 404 controlado en UI
  const missingCard = page.locator('article', { hasText: seed.missingFileExamName });
  await expect(missingCard).toBeVisible();
  await missingCard.getByRole('button', { name: 'Descargar PDF' }).click();
  await expect(missingCard.getByRole('alert')).toContainText('no existe o no está disponible');

  // Enlace prefirmado vencido en MinIO -> 403 real
  const expiredResp = await page.request.get(seed.expiredPresignedUrl);
  expect(expiredResp.status()).toBe(403);

  const axeDelivery = await new AxeBuilder({ page }).analyze();
  expect(
    axeDelivery.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious'),
  ).toEqual([]);
  await logout(page);

  // 9. REPRESENTANTE: Canvas carga y dibuja placa 2x1 preservando proporción 2:1 sin re-descargar en zoom, descarga PNG y verifica bytes/SHA-256, y luego revocación corta acceso en navegador
  await loginAs(page, seed.representativeDoc, seed.password);
  await page.getByRole('link', { name: 'Mis resultados' }).click();
  await expect(page.getByLabel('Expediente a consultar')).toBeVisible();
  await page.getByRole('tab', { name: 'Imágenes Diagnósticas' }).click();
  const rxCard = page.locator('article', { hasText: 'Radiografía Tórax E2E' });
  await expect(rxCard).toBeVisible();

  // Descarga real de la placa PNG y comparación exacta de bytes y SHA-256
  const [pngDownload] = await Promise.all([
    page.waitForEvent('download'),
    rxCard.getByRole('button', { name: 'Descargar', exact: true }).click(),
  ]);
  const pngPath = await pngDownload.path();
  expect(pngPath).toBeTruthy();
  const downloadedPngBytes = readFileSync(pngPath!);
  expect(downloadedPngBytes.equals(MINIMAL_PNG_2X1)).toBe(true);
  expect(sha256(downloadedPngBytes)).toBe(sha256(MINIMAL_PNG_2X1));

  // Visor Canvas: contar peticiones a MinIO y comprobar que zoom/contraste no recargan la imagen y mantienen proporción 2:1
  let minioImageFetches = 0;
  page.on('request', (req) => {
    if (req.url().includes('hospital-diagnostics') && req.url().includes('.png')) {
      minioImageFetches += 1;
    }
  });

  await rxCard.getByRole('button', { name: 'Ver en visor' }).click();
  const canvas = page.locator('canvas[aria-label*="Lienzo de imagen diagnóstica"]');
  await expect(canvas).toHaveAttribute('data-rendered', 'true');
  expect(minioImageFetches).toBe(1);

  const canvasMetrics = await canvas.evaluate((el) => {
    const c = el as HTMLCanvasElement;
    const ctx = c.getContext('2d');
    const data = ctx ? ctx.getImageData(0, 0, c.width, c.height).data : new Uint8ClampedArray();
    let nonZeroAlpha = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! > 0) nonZeroAlpha += 1;
    }
    return {
      width: c.width,
      height: c.height,
      naturalWidth: Number(c.dataset.naturalWidth),
      naturalHeight: Number(c.dataset.naturalHeight),
      nonZeroAlpha,
    };
  });
  expect(canvasMetrics.naturalWidth).toBe(2);
  expect(canvasMetrics.naturalHeight).toBe(1);
  expect(canvasMetrics.width / canvasMetrics.height).toBeCloseTo(2, 2);
  expect(canvasMetrics.nonZeroAlpha).toBeGreaterThan(0);

  const canvasRegion = page.getByRole('region', { name: /Visor de imagen diagnóstica/ });
  await canvasRegion.focus();
  await page.keyboard.press('+');
  await expect(page.getByText('Zoom: 125%')).toBeVisible();
  await page.keyboard.press('i');
  await expect(page.getByRole('button', { name: 'Invertir contraste' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.keyboard.press('0');
  await expect(page.getByText('Zoom: 100%')).toBeVisible();
  // Zoom y contraste NO dispararon nuevas descargas de la imagen
  expect(minioImageFetches).toBe(1);

  await page.getByRole('button', { name: 'Cerrar' }).click();

  // Revocar representación y comprobar en el navegador que el acceso queda cortado de inmediato
  const csrfRep = String(
    ((await (await page.request.get('/api/v1/auth/csrf')).json()) as { csrfToken: string })
      .csrfToken,
  );
  const revokeResp = await page.request.post(
    `/api/v1/representations/${seed.representationId}/revoke`,
    {
      headers: { 'X-CSRF-Token': csrfRep },
      data: { reason: 'Revocación E2E desde navegador' },
    },
  );
  expect(revokeResp.status()).toBe(200);

  await page.reload();
  await expect(page.getByText('Sin expedientes clínicos vinculados')).toBeVisible();
  const revokedApiResp = await page.request.get(
    `/api/v1/diagnostics/results/patient/${seed.dependentId}`,
  );
  expect(revokedApiResp.status()).toBe(403);
  await logout(page);
});
