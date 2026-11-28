import {
  DiagnosticResultItemSchema,
  RectifyDiagnosticResultResponseSchema,
  UploadImagingStudyResponseSchema,
  UploadImagingStudySchema,
  UploadLabResultResponseSchema,
  UploadLabResultSchema,
  type DiagnosticResultItem,
  type ListServiceResultsQuery,
  type RectifyDiagnosticResultResponse,
  type UploadImagingStudyInput,
  type UploadImagingStudyResponse,
  type UploadLabResultInput,
  type UploadLabResultResponse,
} from '@hhrh/contracts';
import { z } from 'zod';
import { apiFetch } from '../../../shared/lib/http-client';
import { asegurarCsrf } from '../../auth/api/auth.api';

function buildQuery(query?: ListServiceResultsQuery): string {
  const params = new URLSearchParams();
  if (query?.status) params.set('status', query.status);
  if (query?.patientDocument?.trim()) params.set('patientDocument', query.patientDocument.trim());
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

export const diagnosticsApi = {
  async listLabResults(
    query?: ListServiceResultsQuery,
    signal?: AbortSignal,
  ): Promise<DiagnosticResultItem[]> {
    const data = await apiFetch<unknown>(
      `/diagnostics/laboratory/results${buildQuery(query)}`,
      signal ? { signal } : {},
    );
    return z.array(DiagnosticResultItemSchema).parse(data);
  },

  async uploadLabResult(
    input: UploadLabResultInput,
    file: File,
  ): Promise<UploadLabResultResponse> {
    const parsed = UploadLabResultSchema.parse(input);
    await asegurarCsrf();
    const form = new FormData();
    form.append('patientDocument', parsed.patientDocument);
    if (parsed.patientId) form.append('patientId', parsed.patientId);
    form.append('area', parsed.area);
    form.append('examCode', parsed.examCode);
    form.append('examName', parsed.examName);
    form.append('file', file, file.name);

    const data = await apiFetch<unknown>('/diagnostics/laboratory/results', {
      method: 'POST',
      body: form,
      csrf: true,
    });
    return UploadLabResultResponseSchema.parse(data);
  },

  async rectifyLabResult(
    resultId: string,
    expectedVersion: number,
    file: File,
  ): Promise<RectifyDiagnosticResultResponse> {
    await asegurarCsrf();
    const form = new FormData();
    form.append('expectedVersion', String(expectedVersion));
    form.append('file', file, file.name);

    const data = await apiFetch<unknown>(
      `/diagnostics/laboratory/results/${encodeURIComponent(resultId)}/file`,
      {
        method: 'PUT',
        body: form,
        csrf: true,
      },
    );
    return RectifyDiagnosticResultResponseSchema.parse(data);
  },

  async listImagingStudies(
    query?: ListServiceResultsQuery,
    signal?: AbortSignal,
  ): Promise<DiagnosticResultItem[]> {
    const data = await apiFetch<unknown>(
      `/diagnostics/imaging/studies${buildQuery(query)}`,
      signal ? { signal } : {},
    );
    return z.array(DiagnosticResultItemSchema).parse(data);
  },

  async uploadImagingStudy(
    input: UploadImagingStudyInput,
    report: File,
    images: File[],
  ): Promise<UploadImagingStudyResponse> {
    const parsed = UploadImagingStudySchema.parse(input);
    await asegurarCsrf();
    const form = new FormData();
    form.append('patientDocument', parsed.patientDocument);
    if (parsed.patientId) form.append('patientId', parsed.patientId);
    form.append('modality', parsed.modality);
    form.append('studyCode', parsed.studyCode);
    form.append('studyName', parsed.studyName);
    form.append('report', report, report.name);
    for (const img of images) {
      form.append('images', img, img.name);
    }

    const data = await apiFetch<unknown>('/diagnostics/imaging/studies', {
      method: 'POST',
      body: form,
      csrf: true,
    });
    return UploadImagingStudyResponseSchema.parse(data);
  },

  async rectifyImagingStudy(
    resultId: string,
    expectedVersion: number,
    report: File,
    options?: { images?: File[]; replaceImages?: boolean },
  ): Promise<RectifyDiagnosticResultResponse> {
    await asegurarCsrf();
    const form = new FormData();
    form.append('expectedVersion', String(expectedVersion));
    if (options?.replaceImages !== undefined) {
      form.append('replaceImages', String(options.replaceImages));
    }
    form.append('report', report, report.name);
    if (options?.images) {
      for (const img of options.images) {
        form.append('images', img, img.name);
      }
    }

    const data = await apiFetch<unknown>(
      `/diagnostics/imaging/studies/${encodeURIComponent(resultId)}/file`,
      {
        method: 'PUT',
        body: form,
        csrf: true,
      },
    );
    return RectifyDiagnosticResultResponseSchema.parse(data);
  },
};
