---
description: "Task list for feature 006-entrega-resultados-minio"
---

# Tasks: Entrega Segura de Resultados y Visor de Diagnóstico en MinIO

**Input**: Design documents from `specs/006-entrega-resultados-minio/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, verificación de expiración de presigned URLs, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, formuladas en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos Zod y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/diagnostics/delivery-query.contract.ts` with Zod schemas for patient results list query, dependent filter, and pagination.
- [X] T002 [P] Create `packages/contracts/src/diagnostics/delivery-download.contract.ts` with Zod schema for download URL response payload (`{ downloadUrl, expiresInSeconds }`).
- [X] T003 Export diagnostic delivery contracts in `packages/contracts/src/index.ts` and verify build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Pruebas Unitarias (apps/api)

- [X] T004 [P] Create `apps/api/src/modules/diagnostics/domain/policies/politica-acceso-resultado.ts` validating that only published studies are accessible to patients or authorized representatives.
- [X] T005 [P] Create `apps/api/src/modules/diagnostics/domain/value-objects/tiempo-expiracion.ts` enforcing the maximum 900-second (15-minute) TTL invariant.
- [X] T006 [P] Create `apps/api/test/unit/domain/politica-acceso-resultado.spec.ts` testing access denial on unvalidated studies and representation scope verification.
- [X] T007 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- delivery-domain`.

---

## Phase 3: Casos de Uso de Aplicación y MinIO Presigned URLs (apps/api)

- [X] T008 Extend `apps/api/src/modules/diagnostics/application/ports/object-storage.port.ts` with `getPresignedDownloadUrl` specifying 900-second expiry.
- [X] T009 Implement `getPresignedDownloadUrl` in `apps/api/src/modules/diagnostics/infrastructure/storage/minio-storage.adapter.ts` using MinIO SDK.
- [X] T010 Create `apps/api/src/modules/diagnostics/application/use-cases/listar-resultados-paciente.usecase.ts` querying published studies for the authenticated patient or verified dependent.
- [X] T011 Create `apps/api/src/modules/diagnostics/application/use-cases/generar-enlace-descarga-resultado.usecase.ts` generating 15-minute presigned URL for report PDF and recording audit trail.
- [X] T012 Create `apps/api/src/modules/diagnostics/application/use-cases/generar-enlace-descarga-asset.usecase.ts` generating 15-minute presigned URL for specific imaging asset.
- [X] T013 Create `apps/api/test/unit/application/generar-enlace-descarga.spec.ts` testing 15-minute expiry generation, unauthorized patient rejection, and revoked representative denial.
- [X] T014 Run application use-case unit tests to verify green status with `pnpm --filter @hhrh/api test -- delivery-application`.

---

## Phase 4: Controladores REST y Guards de Titularidad (apps/api)

- [X] T015 Create `apps/api/src/modules/diagnostics/presentation/controllers/patient-results.controller.ts` exposing `GET /my`, `GET /:id`, and `GET /:id/download` protected by `AuthGuard` and `ObjectOwnerGuard`.
- [X] T016 Wire delivery use cases in `apps/api/src/modules/diagnostics/diagnostics.module.ts`.
- [X] T017 Verify backend compilation with `pnpm --filter @hhrh/api build`.

---

## Phase 5: Frontend React 19 y Visor HTML5 Canvas (apps/web)

- [X] T018 Create `apps/web/src/features/delivery/api/delivery.api.ts` connecting TanStack Query with patient results delivery endpoints.
- [X] T019 Create `apps/web/src/features/delivery/pages/patient-results-page.tsx` with Laboratory and Imaging tabs and empty state indicators.
- [X] T020 Create `apps/web/src/features/delivery/components/dependent-switcher.tsx` allowing parents to toggle between self and children diagnostic records.
- [X] T021 Create `apps/web/src/features/delivery/components/diagnostic-canvas-viewer.tsx` implementing 60 FPS HTML5 Canvas viewer with zoom (up to 3x), contrast inversion, and accessible keyboard toolbar.
- [X] T022 Create `apps/web/src/features/delivery/components/download-button.tsx` handling presigned URL request and background download with progress indicator.

---

## Phase 6: Verificación Integral de Calidad (Gate 4)

- [X] T023 Run full verification suite: `pnpm test`, `pnpm typecheck`, `pnpm depcruise` ensuring 0 TypeScript errors and 0 architectural layer violations.

---

## Reconciliación de Verificación Real Backend (2026-11-26)

- **Contrato OpenAPI 3.0.3 y Esquemas Zod (`packages/contracts`):**
  - Operaciones `/diagnostics/results/patient/{patientId}`, `/diagnostics/results/{id}/download` y `/diagnostics/results/{id}/assets/{assetId}/download` formalizadas en `specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml` y `packages/contracts/src/diagnostics/diagnostics.schemas.ts` (`DiagnosticResultItemSchema` con `version`, `DownloadResultResponseSchema`, `DownloadAssetResponseSchema`).
- **Implementado y verificado con servicios reales (`hhrh_test`, MinIO `hospital-diagnostics`, `audit_events`):**
  - `GET /api/v1/diagnostics/results/patient/:patientId`, `GET /api/v1/diagnostics/results/:id/download` y `GET /api/v1/diagnostics/results/:id/assets/:assetId/download` (`DeliveryController`, TTL estricto de 900 s).
  - Verificación real de descarga binaria HTTP desde MinIO (coincidencia exacta byte a byte y SHA-256 para informes PDF e imágenes PNG/JPEG cargados por `@fastify/multipart` y tras carreras de rectificación/aprobación), auditoría `CLINICAL_DATA_DOWNLOAD`, respuesta `404` controlada si falta el objeto físico en MinIO, ocultamiento de estado/motivo interno `RECHAZADO` al paciente, y bloqueo `403` para terceros, representantes sin alcance `RESULTADOS`/vencidos/revocados y roles no clínicos (`ADMINISTRADOR`, `AGENTE_ADMISION`, `AUDITOR`).
  - Suites reales: `apps/api/test/integration/diagnostics-authorization.spec.ts` (10 pruebas) y `apps/api/test/integration/diagnostics-workflow.spec.ts` (18 pruebas). Evidencia en `documentacion_HRH/06-metodologia-sdd/verificacion-flujo-diagnosticos-004-006-2026-11-26.md`.
- **Reconciliación Frontend + Contratos (2026-11-27):** Se añadió `GET /api/v1/diagnostics/results/contexts` en OpenAPI, `@hhrh/contracts` (`AccessiblePatientContextsResponseSchema`) y `DeliveryController` para exponer titular y representados con alcance `RESULTADOS` vigente; se implementaron y verificaron en Chromium real `T018–T022` (descarga verificada byte a byte y SHA-256 con `AbortController` y progreso accesible, visor Canvas con proporción preservada sin recarga en zoom/contraste, archivo ausente `404`, enlace vencido `403` y revocación inmediata de representación).
- **Pendiente concreto:** Ninguno dentro del circuito interno 006; Feature `007` (RAG) y errores ESLint preexistentes en `appointments`/`representations` permanecen fuera de este alcance.
