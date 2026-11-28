---
description: "Task list for feature 005-validacion-medica"
---

# Tasks: Validación Médica Facultativa y Firma de Informes

**Input**: Design documents from `specs/005-validacion-medica/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, verificación de firma digital criptográfica, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, formuladas en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos Zod y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/diagnostics/validation-approve.contract.ts` with Zod schema for medical validation approval payload and signed response.
- [X] T002 [P] Create `packages/contracts/src/diagnostics/validation-reject.contract.ts` with Zod schema for technical rejection requiring minimum 10-character explanation.
- [X] T003 [P] Create `packages/contracts/src/diagnostics/validation-inbox.contract.ts` with Zod schema for medical review inbox filters and paginated pending studies.
- [X] T004 Export validation contracts in `packages/contracts/src/index.ts` and verify build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Criptografía (apps/api)

- [X] T005 [P] Create `apps/api/src/modules/diagnostics/domain/entities/firma-facultativa.ts` encapsulating physician credentials (CMP, RNE), timestamp UTC, and digital signature hash.
- [X] T006 [P] Create `apps/api/src/modules/diagnostics/domain/value-objects/payload-qr.ts` structuring the forensic verification string (`HHRH|DOC|{resultId}|{cmp}|{sha256}`).
- [X] T007 [P] Create `apps/api/src/modules/diagnostics/domain/policies/politica-inmutabilidad.ts` preventing updates or deletions on already validated diagnostic studies.
- [X] T008 [P] Create `apps/api/test/unit/domain/politica-inmutabilidad.spec.ts` testing post-validation mutation rejection and valid rejection text length.
- [X] T009 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- validation-domain`.

---

## Phase 3: Casos de Uso de Aplicación y Persistencia Drizzle (apps/api)

- [X] T010 Create `apps/api/src/modules/diagnostics/infrastructure/security/crypto-signature.service.ts` generating HMAC-SHA256 digital signatures using institutional secret and physician credentials.
- [X] T011 Create `apps/api/src/modules/diagnostics/application/use-cases/listar-estudios-pendientes.usecase.ts` querying studies with `PENDIENTE_VALIDACION` status filtered by physician specialty.
- [X] T012 Create `apps/api/src/modules/diagnostics/application/use-cases/validar-informe-medico.usecase.ts` generating HMAC signature, updating status to `VALIDADO`, and enqueuing patient notification in `outbox` in a single PostgreSQL ACID transaction.
- [X] T013 Create `apps/api/src/modules/diagnostics/application/use-cases/rechazar-estudio-diagnostico.usecase.ts` updating status to `RECHAZADO` with mandatory technical reason and logging audit trail.
- [X] T014 Create `apps/api/test/unit/application/validar-informe-medico.spec.ts` testing valid approval transaction, outbox event generation, and repeated validation conflict.
- [X] T015 Create `apps/api/test/unit/application/rechazar-estudio-diagnostico.spec.ts` testing rejection with valid reason and short reason rejection error.
- [X] T016 Run application use-case unit tests to verify green status with `pnpm --filter @hhrh/api test -- validation-application`.

---

## Phase 4: Controladores REST y Guards Asistenciales (apps/api)

- [X] T017 Create `apps/api/src/modules/diagnostics/presentation/controllers/validation.controller.ts` exposing `GET /pending`, `GET /:id/preview`, `POST /:id/approve`, and `POST /:id/reject` protected by `RolesGuard(['VALIDADOR', 'MEDICO'])`.
- [X] T018 Integrate validation controllers and use cases in `apps/api/src/modules/diagnostics/diagnostics.module.ts`.
- [X] T019 Verify backend compilation with `pnpm --filter @hhrh/api build`.

---

## Phase 5: Frontend React 19 y Bandeja Facultativa (apps/web)

- [X] T020 Create `apps/web/src/features/validation/api/validation.api.ts` connecting TanStack Query with validation endpoints.
- [X] T021 Create `apps/web/src/features/validation/pages/medical-review-inbox-page.tsx` displaying the pending review list with specialty filter tabs.
- [X] T022 Create `apps/web/src/features/validation/components/radiology-split-view.tsx` with dual-pane layout: diagnostic image zoom viewer on the left and structured report reader on the right.
- [X] T023 Create `apps/web/src/features/validation/components/sign-validation-dialog.tsx` requiring explicit confirmation before stamping digital signature.
- [X] T024 Create `apps/web/src/features/validation/components/reject-observation-dialog.tsx` with accessible textarea requiring at least 10 characters for technical rejection.

---

## Adecuación frontend del flujo acordado el 17 de noviembre de 2026

Documentación acordada en [flujo de resultados](../../documentacion_HRH/06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md).

- [X] F005-UI-01 Adecuar la bandeja médica a la revisión previa a firma y a la acción «Devolver para corrección», con motivo obligatorio y confirmación, manteniendo el estado interno RECHAZADO.
- [X] F005-UI-02 Adecuar el recorrido técnico de observación y reenvío, conservando adjuntos válidos y mostrando el motivo previo. La repetición de una toma corresponde a la decisión asistencial del servicio.
- [X] F005-UI-03 Verificar con datos de prueba carga → aprobación → disponibilidad en P05/P06 y devolución → corrección → revisión. Verificar descarga bloqueada antes de autorizar y aprobación posible de un informe conforme con valores alterados. *(Verificado el 2026-11-27 en Chromium real contra `hhrh_test`, Redis DB 1 y MinIO en `diagnostics-browser-e2e.spec.ts` + `diagnostics-workflow.spec.ts`, incluyendo persistencia de motivo previo para el médico tras reenvío y ocultamiento al paciente).*

## Phase 6: Verificación Integral de Calidad (Gate 4)

- [X] T025 Run full verification suite: `pnpm test`, `pnpm typecheck`, `pnpm depcruise` ensuring 0 TypeScript errors and 0 architectural layer violations.

---

## Reconciliación de Verificación Real Backend (2026-11-26)

- **Contrato OpenAPI 3.0.3 y Esquemas Zod (`packages/contracts`):**
  - Operaciones `/diagnostics/validation/pending`, `/diagnostics/validation/{id}/preview` y `/diagnostics/validation/{id}/validate` formalizadas en `specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml` y `packages/contracts/src/diagnostics/diagnostics.schemas.ts` (`PreviewValidationResponseSchema`, `ValidateReportSchema` con `expectedVersion` opcional).
- **Implementado y verificado con servicios reales (`hhrh_test`, MinIO, `outbox`, MailHog):**
  - `GET /api/v1/diagnostics/validation/pending`, `GET /api/v1/diagnostics/validation/:id/preview` (TTL 300 s) y `POST /api/v1/diagnostics/validation/:id/validate` (`APPROVE` / `REJECT` con motivo $\ge 10$ caracteres y verificación obligatoria de médico activo con `CMP` en tabla `doctors`).
  - `DiagnosticsUnitOfWork` obligatoria (sin `@Optional()` ni Outbox ficticios): transacción ACID en PostgreSQL abarcando `diagnostic_results` (`VALIDADO` / `RECHAZADO`), control de versión `expectedVersion`, firma `HMAC-SHA256` + `qrPayload` sobre la versión vigente, evento `DIAGNOSTIC_RESULT_PUBLISHED` en `outbox` y registro encadenado en `audit_events`, con rollback e intercalación concurrente rectificación/aprobación verificados.
  - Despacho real en `OutboxWorker` hacia MailHog únicamente a correos registrados autorizados (paciente titular o representante vigente con alcance `RESULTADOS`) sin exponer valores clínicos sensibles.
  - Suite E2E, de concurrencia y de integridad pre/post-commit real: `apps/api/test/integration/diagnostics-workflow.spec.ts` (18 pruebas aprobadas). Evidencia en `documentacion_HRH/06-metodologia-sdd/verificacion-flujo-diagnosticos-004-006-2026-11-26.md`.
- **Pendiente concreto:** Fase 5 Frontend (`T020–T024`) y adecuación UI (`F005-UI-01..03`) en `apps/web`.
