import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { OpenApiGeneratorV3, OpenAPIRegistry, extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';
import YAML from 'yaml';
import {
  AvailabilityQuerySchema,
  AvailabilityResponseSchema,
  BlockScheduleSchema,
  BookAppointmentInputSchema,
  CancelAppointmentInputSchema,
  ConfigureScheduleSchema,
  CreateSpecialtySchema,
  DiagnosticResultItemSchema,
  DownloadAssetResponseSchema,
  DownloadResultResponseSchema,
  HealthResponseSchema,
  PreviewValidationResponseSchema,
  ProblemDetailsSchema,
  RectifyDiagnosticResultResponseSchema,
  RegisterDoctorSchema,
  UploadImagingStudyResponseSchema,
  UploadImagingStudySchema,
  UploadLabResultResponseSchema,
  UploadLabResultSchema,
  ValidateReportSchema,
} from '../src/index';

extendZodWithOpenApi(z);

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '../../../..');
const outputDir = resolve(here, '../openapi');

const CONTRACT_SPECS = [
  {
    name: 'auth-api.openapi.yaml',
    canonicalPath: resolve(repoRoot, 'specs/001-autenticacion-y-rbac/contracts/auth-api.openapi.yaml'),
  },
  {
    name: 'appointments-api.openapi.yaml',
    canonicalPath: resolve(repoRoot, 'specs/002-reserva-citas/contracts/appointments-api.openapi.yaml'),
  },
  {
    name: 'diagnostics-api.openapi.yaml',
    canonicalPath: resolve(
      repoRoot,
      'specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml',
    ),
  },
] as const;

function buildSchemaRegistry(): OpenAPIRegistry {
  const registry = new OpenAPIRegistry();
  registry.register('ProblemDetails', ProblemDetailsSchema);
  registry.register('HealthResponse', HealthResponseSchema);
  registry.register('AvailabilityQuery', AvailabilityQuerySchema);
  registry.register('AvailabilityResponse', AvailabilityResponseSchema);
  registry.register('BookAppointmentInput', BookAppointmentInputSchema);
  registry.register('CancelAppointmentInput', CancelAppointmentInputSchema);
  registry.register('CreateSpecialty', CreateSpecialtySchema);
  registry.register('RegisterDoctor', RegisterDoctorSchema);
  registry.register('ConfigureSchedule', ConfigureScheduleSchema);
  registry.register('BlockSchedule', BlockScheduleSchema);
  registry.register('UploadLabResultMetadata', UploadLabResultSchema);
  registry.register('UploadLabResultResponse', UploadLabResultResponseSchema);
  registry.register('UploadImagingStudyMetadata', UploadImagingStudySchema);
  registry.register('UploadImagingStudyResponse', UploadImagingStudyResponseSchema);
  registry.register('RectifyDiagnosticResultResponse', RectifyDiagnosticResultResponseSchema);
  registry.register('PreviewValidationResponse', PreviewValidationResponseSchema);
  registry.register('ValidateReportRequest', ValidateReportSchema);
  registry.register('DiagnosticResultItem', DiagnosticResultItemSchema);
  registry.register('DownloadResultResponse', DownloadResultResponseSchema);
  registry.register('DownloadAssetResponse', DownloadAssetResponseSchema);

  const document = new OpenApiGeneratorV3(registry.definitions).generateDocument({
    openapi: '3.0.3',
    info: { title: 'HHRH contracts', version: '1.0.0' },
  });
  if (
    !document.components?.schemas?.ProblemDetails ||
    !document.components?.schemas?.PreviewValidationResponse ||
    !document.components?.schemas?.RectifyDiagnosticResultResponse
  ) {
    throw new Error('Los esquemas Zod no pudieron convertirse a OpenAPI.');
  }
  return registry;
}

function main(): void {
  buildSchemaRegistry();
  const check = process.argv.includes('--check');

  if (!check) {
    mkdirSync(outputDir, { recursive: true });
  }

  for (const spec of CONTRACT_SPECS) {
    const canonical = readFileSync(spec.canonicalPath, 'utf8');
    const parsed = YAML.parse(canonical) as { openapi?: string; paths?: Record<string, unknown> };
    if (!parsed.openapi?.startsWith('3.0.')) {
      throw new Error(`El contrato canónico ${spec.name} no es OpenAPI 3.0.x.`);
    }
    if (!parsed.paths || Object.keys(parsed.paths).length === 0) {
      throw new Error(`El contrato canónico ${spec.name} no declara rutas.`);
    }

    const outputPath = resolve(outputDir, spec.name);
    if (check) {
      if (!existsSync(outputPath)) {
        throw new Error(`Falta ${outputPath}. Ejecuta openapi:generate.`);
      }
      const current = readFileSync(outputPath, 'utf8');
      if (current !== canonical) {
        throw new Error(`El OpenAPI versionado (${spec.name}) difiere del contrato canónico aprobado.`);
      }
    } else {
      writeFileSync(outputPath, canonical, 'utf8');
      process.stdout.write(`OpenAPI generado en ${outputPath}\n`);
    }
  }

  if (check) {
    process.stdout.write('openapi:check OK\n');
  }
}

main();
