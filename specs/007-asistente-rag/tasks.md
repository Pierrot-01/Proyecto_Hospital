---
description: "Task list for feature 007-asistente-rag"
---

# Tasks: Asistente Clínico Inteligente y Búsqueda Semántica (RAG)

**Input**: Design documents from `specs/007-asistente-rag/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, verificación de guardrails éticos, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, formuladas en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos Zod y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/assistant/chat-message.contract.ts` with Zod schemas for user message request and conversation session.
- [X] T002 [P] Create `packages/contracts/src/assistant/chat-response.contract.ts` with Zod schemas for assistant reply, emergency flag, clinical disclaimer, action buttons, and source references.
- [X] T003 Export assistant contracts in `packages/contracts/src/index.ts` and verify build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Pruebas Unitarias (apps/api)

- [X] T004 [P] Create `apps/api/src/modules/assistant/domain/guards/emergency-triage.guard.ts` detecting life-threatening clinical symptoms and emitting emergency triage payloads.
- [X] T005 [P] Create `apps/api/src/modules/assistant/domain/guards/clinical-ethics.guard.ts` enforcing RC04 and RF15 by blocking formal medical diagnoses and pharmaceutical prescriptions.
- [X] T006 [P] Create `apps/api/src/modules/assistant/domain/policies/similarity-threshold.policy.ts` validating minimum cosine similarity threshold ($\ge 0.65$) to prevent hallucinations.
- [X] T007 [P] Create `apps/api/src/modules/assistant/domain/builders/rag-prompt-context.builder.ts` assembling system prompt, medical guidelines context, and immutable legal disclaimer.
- [X] T008 [P] Create `apps/api/test/unit/domain/emergency-triage-guard.spec.ts` testing red alert triggering for severe chest pain, dyspnea, and loss of consciousness.
- [X] T009 [P] Create `apps/api/test/unit/domain/clinical-ethics-guard.spec.ts` testing rejection and guidance when users request antibiotic prescriptions or disease diagnosis.
- [X] T010 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- assistant-domain`.

---

## Phase 3: Persistencia y Repositorio PgVector (apps/api)

- [X] T011 Create `apps/api/src/modules/assistant/infrastructure/persistence/migrations/0008_assistant_rag_schema.sql` declaring `knowledge_documents` and `document_embeddings` with HNSW vector index.
- [X] T012 Create `apps/api/src/modules/assistant/infrastructure/persistence/schemas/assistant.schema.ts` defining Drizzle ORM schema for vector tables using `pgvector`.
- [X] T013 Create `apps/api/src/modules/assistant/application/ports/vector-repository.port.ts` specifying semantic nearest neighbor search and chunk storage operations.
- [ ] T014 Implement `apps/api/src/modules/assistant/infrastructure/repositories/drizzle-vector.repository.ts` executing cosine distance queries (`<=>`) in PostgreSQL 16.

---

## Phase 4: Casos de Uso de Aplicación y Gateways (apps/api)

- [ ] T015 Create `apps/api/src/modules/assistant/application/ports/embedding-gateway.port.ts` and `apps/api/src/modules/assistant/application/ports/llm-gateway.port.ts` declaring vector generation and text completion contracts.
- [ ] T016 Implement mock and production adapters for embedding and LLM gateways in `apps/api/src/modules/assistant/infrastructure/adapters/`.
- [ ] T017 Create `apps/api/src/modules/assistant/application/use-cases/indexar-documento-institucional.usecase.ts` chunking official preparation guides and persisting vector embeddings.
- [ ] T018 Create `apps/api/src/modules/assistant/application/use-cases/consultar-asistente-rag.usecase.ts` executing emergency check, semantic retrieval, LLM synthesis, and action button generation.
- [X] T019 Create `apps/api/src/modules/assistant/application/use-cases/consultar-proximas-citas-asistente.usecase.ts` retrieving active patient appointments with strict multitenant `patient_id` isolation.
- [ ] T020 Create `apps/api/test/unit/application/consultar-asistente-rag.spec.ts` testing full RAG pipeline with mocked LLM and similarity threshold validation.
- [X] T021 Run application unit tests to verify green status with `pnpm --filter @hhrh/api test -- assistant-application`.

---

## Phase 5: Controladores REST y Módulos NestJS (apps/api)

- [X] T022 Create `apps/api/src/modules/assistant/presentation/controllers/assistant.controller.ts` exposing `POST /assistant/chat` and `GET /assistant/citas` with rate limiting and input validation.
- [X] T023 Create `apps/api/src/modules/assistant/presentation/controllers/assistant-admin.controller.ts` exposing document indexing endpoints protected by `Roles('ADMIN')`.
- [X] T024 Wire assistant module components in `apps/api/src/modules/assistant/assistant.module.ts` and register in root `AppModule`.
- [X] T025 Verify backend compilation with `pnpm --filter @hhrh/api build`.

---

## Phase 6: Frontend React 19 y Widget Conversacional Accesible (apps/web)

- [ ] T026 Create `apps/web/src/features/assistant/api/assistant.api.ts` connecting TanStack Query with chat and appointment query endpoints.
- [ ] T027 Create `apps/web/src/features/assistant/components/assistant-chat-widget.tsx` implementing accessible floating chat button and expandable panel.
- [ ] T028 Create `apps/web/src/features/assistant/components/chat-message-list.tsx` rendering markdown bubbles, citation sources, and `aria-live="polite"` screen-reader updates.
- [ ] T029 Create `apps/web/src/features/assistant/components/emergency-alert-banner.tsx` displaying high-contrast red warning when vital risk is detected.
- [ ] T030 Create `apps/web/src/features/assistant/components/suggested-action-button.tsx` rendering interactive buttons for direct appointment booking in the suggested specialty.

---

## Phase 7: Verificación Integral de Arquitectura y Reglas Constitucionales

- [X] T031 Run dependency boundaries check with `pnpm --filter @hhrh/api exec depcruise src` verifying clean separation of domain, application, and infrastructure layers.
- [X] T032 Verify ethical compliance test suite ensuring zero diagnostic or prescription output across all prompt edge cases.
- [X] T033 Execute complete workspace test suite with `pnpm test` ensuring 0 regressions across all modules.


## Correcciones de auditoría — 2026-11-20

- [ ] COR-03: Retirar guías y referencias no verificadas; deshabilitar embeddings léxicos como sustituto semántico; mantener recuperación segura pendiente de modelo y corpus aprobados (referencia solicitada: Hospital Regional de Ayacucho).

COR-03: saneamiento implementado; falta modelo semántico aprobado y corpus verificado. Referencia provisional: Hospital Regional de Ayacucho. Las rutas assistant/ de las tareas históricas requieren reconciliación con rag/; las casillas heredadas no acreditan cierre integral.
