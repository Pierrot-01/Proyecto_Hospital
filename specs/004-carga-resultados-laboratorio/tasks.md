---
description: "Task list for feature 004-carga-resultados-laboratorio"
---

# Tasks: Carga de Resultados de Laboratorio e Imágenes Diagnósticas

**Input**: Design documents from `specs/004-carga-resultados-laboratorio/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, verificación de hash criptográfico SHA-256, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, formuladas en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos Zod y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/diagnostics/lab-upload.contract.ts` with Zod schemas for laboratory result metadata, test category, and upload response.
- [X] T002 [P] Create `packages/contracts/src/diagnostics/imaging-upload.contract.ts` with Zod schemas for radiologic study metadata, asset attachments (max 3 images), and response types.
- [X] T003 Export diagnostic intake contracts in `packages/contracts/src/index.ts` and verify build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Pruebas Unitarias (apps/api)

- [X] T004 [P] Create `apps/api/src/modules/diagnostics/domain/entities/resultado-diagnostico.ts` with status transitions (`PENDIENTE_VALIDACION`, `VALIDADO`, `PUBLICADO`, `RECHAZADO`).
- [X] T005 [P] Create `apps/api/src/modules/diagnostics/domain/value-objects/hash-sha256.ts` validating 64-character hexadecimal SHA-256 integrity checksums.
- [X] T006 [P] Create `apps/api/src/modules/diagnostics/domain/value-objects/archivo-clinico.ts` enforcing strict MIME types (`application/pdf`, `image/jpeg`, `image/png`).
- [X] T007 [P] Create `apps/api/src/modules/diagnostics/domain/policies/politica-limites-archivo.ts` validating 10 MB limit for PDFs and 5 MB limit with max 3 images for radiologic studies.
- [X] T008 [P] Create `apps/api/test/unit/domain/politica-limites-archivo.spec.ts` testing size bounds, unsupported extensions rejection, and max image count constraints.
- [X] T009 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- diagnostics-domain`.

---

## Phase 3: Adaptador MinIO S3 y Persistencia Drizzle (apps/api)

- [X] T010 Create `apps/api/src/modules/diagnostics/application/ports/object-storage.port.ts` defining streaming upload, hash computation, and deletion port for S3.
- [X] T011 Create `apps/api/src/modules/diagnostics/infrastructure/storage/minio-storage.adapter.ts` implementing `ObjectStoragePort` against MinIO bucket `hospital-diagnostics` with streaming SHA-256 calculation.
- [X] T012 Create `apps/api/src/modules/diagnostics/infrastructure/persistence/schema.ts` defining `diagnostic_results` and `diagnostic_assets` tables with Drizzle ORM.
- [X] T013 Create migration script `apps/api/src/modules/diagnostics/infrastructure/persistence/migrations/0008_diagnostics_schema.sql` adding diagnostic tables and foreign keys.
- [X] T014 Create `apps/api/src/modules/diagnostics/application/ports/resultado-diagnostico.repository.ts` defining persistence queries for diagnostic results.
- [X] T015 Create `apps/api/src/modules/diagnostics/infrastructure/persistence/resultado-diagnostico.drizzle-repository.ts` implementing Drizzle persistence methods.

---

## Phase 4: Casos de Uso de Ingesta y Rectificación (apps/api)

- [X] T016 Create `apps/api/src/modules/diagnostics/application/use-cases/cargar-resultado-laboratorio.usecase.ts` streaming PDF to MinIO, persisting metadata in PostgreSQL with `PENDIENTE_VALIDACION`, and logging audit trail.
- [X] T017 Create `apps/api/src/modules/diagnostics/application/use-cases/cargar-estudio-imagen.usecase.ts` uploading radiologic report PDF and up to 3 key images, verifying SHA-256 hashes, and persisting asset pointers.
- [X] T018 Create `apps/api/src/modules/diagnostics/application/use-cases/rectificar-archivo-borrador.usecase.ts` allowing file replacement strictly while in `PENDIENTE_VALIDACION` state and recording audit event.
- [X] T019 Create `apps/api/test/unit/application/cargar-resultado-laboratorio.spec.ts` testing successful lab upload, oversized file rejection, and patient not found error.
- [X] T020 Create `apps/api/test/unit/application/cargar-estudio-imagen.spec.ts` testing multi-asset image intake and max 3 images enforcement.
- [X] T021 Run application use-case unit tests to verify green status with `pnpm --filter @hhrh/api test -- diagnostics-application`.

---

## Phase 5: API REST y Controladores Asistenciales (apps/api)

- [X] T022 Create `apps/api/src/modules/diagnostics/presentation/controllers/lab-results.controller.ts` exposing `POST /lab/results` and `PUT /lab/results/:id/file` with `@fastify/multipart` and `RolesGuard(['LABORATORIO'])`.
- [X] T023 Create `apps/api/src/modules/diagnostics/presentation/controllers/imaging-results.controller.ts` exposing `POST /imaging/studies` and `POST /imaging/studies/:id/assets` with `RolesGuard(['IMAGENES'])`.
- [X] T024 Create `apps/api/src/modules/diagnostics/diagnostics.module.ts` assembling storage adapter, use cases, drizzle repositories, and controllers.
- [X] T025 Register `DiagnosticsModule` in `apps/api/src/app.module.ts`.
- [X] T026 Verify backend compilation with `pnpm --filter @hhrh/api build`.

---

## Phase 6: Frontend React 19 y Vistas Asistenciales (apps/web)

- [X] T027 Create `apps/web/src/features/diagnostics/api/diagnostics.api.ts` connecting TanStack Query with lab and imaging upload endpoints.
- [X] T028 Create `apps/web/src/features/diagnostics/pages/lab-upload-page.tsx` with DNI patient search, test category selector, and accessible PDF dropzone.
- [X] T029 Create `apps/web/src/features/diagnostics/pages/imaging-upload-page.tsx` supporting radiologic report upload and gallery preview for up to 3 key images.
- [X] T030 Create `apps/web/src/features/diagnostics/components/accessible-dropzone.tsx` with keyboard upload trigger, progress bar, and WCAG 2.2 AA compliant error announcements.

---

## Phase 7: Verificación Integral de Calidad (Gate 4)

- [X] T031 Run full verification suite: `pnpm test`, `pnpm typecheck`, `pnpm depcruise` ensuring 0 TypeScript errors and 0 architectural layer violations.

---

## Reconciliación de Verificación Real Backend (2026-11-26)

- **Contrato OpenAPI 3.0.3 y Esquemas Zod (`packages/contracts`):**
  - Especificación canónica: `specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml` (sincronizada en `packages/contracts/openapi/diagnostics-api.openapi.yaml` y validada por `openapi:check` y `openapi:lint`) y `packages/contracts/src/diagnostics/diagnostics.schemas.ts`.
- **Implementado y verificado con servicios reales (`hhrh_test`, MinIO `hospital-diagnostics`, `audit_events`):**
  - `POST /api/v1/diagnostics/laboratory/results` y `PUT /api/v1/diagnostics/laboratory/results/:id/file` (`LaboratoryController`, `@Roles('LABORATORIO')`) alineados a streaming `@fastify/multipart` (`diagnostics-multipart.parser.ts`) con cálculo de SHA-256 en vuelo.
  - `POST /api/v1/diagnostics/imaging/studies` y `PUT /api/v1/diagnostics/imaging/studies/:id/file` (`ImagingController`, `@Roles('IMAGENES')`) alineados a streaming `@fastify/multipart`.
  - `DiagnosticsUnitOfWork` obligatoria (sin `@Optional()` ni rutas alternativas), claves S3 únicas por operación (`operationId` UUID), control optimista de concurrencia con `expectedVersion` (`409 Conflict` ante colisión o estado `VALIDADO`), y separación estricta en `RectificarResultadoDiagnosticoUseCase` entre compensación pre-commit (acotada a `uploadedByThisOp`) y limpieza post-commit tolerante a fallos (`limpiarBorradoresSustituidosPostCommit`), impidiendo borrar archivos ya confirmados en PostgreSQL (corrección de implementación, sin cambio de requisitos).
  - Suite E2E, de concurrencia y de integridad pre/post-commit real: `apps/api/test/integration/diagnostics-workflow.spec.ts` (18 pruebas aprobadas, incluyendo `6.A–6.D`). Evidencia en `documentacion_HRH/06-metodologia-sdd/verificacion-flujo-diagnosticos-004-006-2026-11-26.md`.
- **Reconciliación Frontend + Contratos (2026-11-27):** Se añadieron los endpoints de consulta de bandeja por servicio (`GET /api/v1/diagnostics/laboratory/results` y `GET /api/v1/diagnostics/imaging/studies`) en OpenAPI, `@hhrh/contracts` y `apps/api` (`ListarResultadosServicioUseCase`), soporte `FormData` en `apps/web/src/shared/lib/http-client.ts`, renovación de CSRF en `auth.api.ts`, y las vistas `T027–T030` verificadas en Chromium real contra `hhrh_test`, Redis DB 1 y MinIO (`diagnostics-browser-e2e.spec.ts` + `diagnostics-workflow.spec.ts`).
- **Pendientes concretos:** Recolección diferida de borradores no referenciados si falla limpieza post-commit (registrada abajo en Phase 8). Los informes externos quedan FUERA DEL ALCANCE por decisión de Jhony del 2026-11-27; su propuesta está archivada y no implementada.

- [X] SCOPE-EXT-01 Registrar la exclusión aprobada de informes externos y archivar su propuesta sin implementar código; continuar con frontend del circuito propio 004–006.

---

## Phase 8: Limpieza Diferida Segura de Borradores Huérfanos en MinIO (2026-11-27)

- [X] T032 Create migration `0014_storage_cleanup_candidates.sql` + `0015_storage_cleanup_lease_token.sql` and Drizzle schema `storage_cleanup_candidates` with unique active key index, lease (`locked_until`, `claim_token`), retry metadata, and reference indexes on `diagnostic_results(report_file_key)` and `diagnostic_study_assets(file_key)`.
- [X] T033 Implement `StorageCleanupRepository` port and `StorageCleanupDrizzleRepository` supporting durable candidate registration, `FOR UPDATE SKIP LOCKED` bounded batch claiming con `claim_token`, atomic reference verification + deletion (`verifyUnreferencedAndRun` under `pg_advisory_xact_lock`), retry scheduling, bucket rejection, and claim-token-fenced status transitions.
- [X] T034 Integrate durable candidate registration into `RectificarResultadoDiagnosticoUseCase` (pre-commit transactional registration of superseded drafts + post-commit best-effort cleanup without reverting confirmed results) and extend `MinioStorageAdapter` with `getConfiguredBucket()`, bucket-checked `deleteFileIfPresent`, and bounded `listObjects`.
- [X] T035 Implement `ProcesarLimpiezaBorradoresUseCase` (bounded batch worker with exponential backoff, lease ownership fencing, bucket validation, TOCTOU lock retention, and strict protection of referenced/published files) and `DiagnosticarObjetosHistoricosMinioUseCase` (read-only diagnostic separating tracked candidates from untracked historical objects without automatic deletion).
- [X] T036 Verify all deferred cleanup, TOCTOU interleaving (`9A`/`9B`), lease ownership (`claim_token` `A` vs `B`), bucket mismatch rejection, immediate-cleanup vs claimed-candidate isolation (`12`/`13`), concurrency, idempotency, fault-injection, and historical diagnostic scenarios against real PostgreSQL (`hhrh_test`) and MinIO (`hospital-diagnostics`) in `apps/api/test/integration/storage-cleanup.spec.ts` (13/13 aprobadas). Diseño y guía operativa en `documentacion_HRH/06-metodologia-sdd/diseno-limpieza-diferida-minio-2026-11-27.md`.
