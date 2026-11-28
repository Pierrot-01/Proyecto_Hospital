import { describe, expect, it } from 'vitest';
import {
  DownloadAssetResponseSchema,
  PreviewValidationResponseSchema,
  RectifyDiagnosticResultResponseSchema,
  RectifyImagingStudySchema,
  RectifyLabResultSchema,
  UploadImagingStudySchema,
  UploadLabResultSchema,
  ValidateReportSchema,
} from '../diagnostics/diagnostics.schemas';

describe('Diagnostics Contracts Schemas (004–006)', () => {
  it('valida metadatos de carga de laboratorio e imágenes', () => {
    expect(
      UploadLabResultSchema.safeParse({
        patientDocument: '12345678',
        area: 'BIOQUIMICA',
        examCode: 'GLU-01',
        examName: 'Glucosa Basal',
      }).success,
    ).toBe(true);

    expect(
      UploadImagingStudySchema.safeParse({
        patientDocument: '12345678',
        modality: 'RAYOS_X',
        studyCode: 'RX-TOR-01',
        studyName: 'Radiografía de Tórax',
      }).success,
    ).toBe(true);
  });

  it('exige expectedVersion entero >= 1 en rectificación de laboratorio e imágenes (coerción desde multipart)', () => {
    const labOk = RectifyLabResultSchema.safeParse({ expectedVersion: '2' });
    expect(labOk.success).toBe(true);
    if (labOk.success) expect(labOk.data.expectedVersion).toBe(2);

    expect(RectifyLabResultSchema.safeParse({}).success).toBe(false);
    expect(RectifyLabResultSchema.safeParse({ expectedVersion: '0' }).success).toBe(false);

    const imgOk = RectifyImagingStudySchema.safeParse({
      expectedVersion: '1',
      replaceImages: 'true',
    });
    expect(imgOk.success).toBe(true);
    if (imgOk.success) {
      expect(imgOk.data.expectedVersion).toBe(1);
      expect(imgOk.data.replaceImages).toBe(true);
    }
  });

  it('exige motivo >= 10 caracteres al rechazar en ValidateReportSchema y admite expectedVersion opcional', () => {
    expect(ValidateReportSchema.safeParse({ action: 'APPROVE', expectedVersion: 1 }).success).toBe(
      true,
    );
    expect(ValidateReportSchema.safeParse({ action: 'REJECT', rejectionReason: 'corto' }).success).toBe(
      false,
    );
    expect(
      ValidateReportSchema.safeParse({
        action: 'REJECT',
        expectedVersion: 1,
        rejectionReason: 'Artefacto de movimiento en proyección lateral',
      }).success,
    ).toBe(true);
  });

  it('valida los contratos de respuesta de rectificación, previsualización y descarga de assets', () => {
    const uuid1 = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    const uuid2 = 'b0eebc99-9c0b-4ef8-bb6d-6bb9bd380a22';
    const sha = 'a'.repeat(64);

    expect(
      RectifyDiagnosticResultResponseSchema.safeParse({
        id: uuid1,
        status: 'PENDIENTE_VALIDACION',
        hashSha256: sha,
        version: 2,
      }).success,
    ).toBe(true);

    expect(
      PreviewValidationResponseSchema.safeParse({
        resultId: uuid1,
        status: 'PENDIENTE_VALIDACION',
        version: 1,
        serviceType: 'IMAGENES',
        examCode: 'RX-01',
        examName: 'Radiografía de Tórax',
        reportPreviewUrl: 'http://localhost:9000/hospital-diagnostics/rep.pdf?X-Amz-Expires=300',
        reportFileName: 'rep.pdf',
        reportHashSha256: sha,
        expiresInSeconds: 300,
        assets: [
          {
            assetId: uuid2,
            fileName: 'placa.png',
            mimeType: 'image/png',
            sizeBytes: 2048,
            assetOrder: 1,
            previewUrl: 'http://localhost:9000/hospital-diagnostics/placa.png?X-Amz-Expires=300',
          },
        ],
      }).success,
    ).toBe(true);

    expect(
      DownloadAssetResponseSchema.safeParse({
        resultId: uuid1,
        assetId: uuid2,
        downloadUrl: 'http://localhost:9000/hospital-diagnostics/placa.png?X-Amz-Expires=900',
        expiresInSeconds: 900,
        fileName: 'placa.png',
        mimeType: 'image/png',
      }).success,
    ).toBe(true);
  });
});
