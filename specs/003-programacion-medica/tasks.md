---
description: "Task list for feature 003-programacion-medica"
---

# Tasks: Programación Médica, Agendas Asistenciales y Consultorios

**Input**: Design documents from `specs/003-programacion-medica/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, TypeScript strict mode, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, formuladas en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos Zod y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/appointments/schedules.contract.ts` with Zod schemas for specialty creation/update (`CreateSpecialtySchema`, `UpdateSpecialtySchema`), doctor registration (`RegisterDoctorSchema`), and schedule definition (`ConfigureScheduleSchema`).
- [X] T002 [P] Create `packages/contracts/src/appointments/block-schedule.contract.ts` with Zod schema for force majeure schedule blocking (`BlockScheduleSchema`) including date, doctor, reason, and cancellation notice payload.
- [X] T003 Export new schedule contracts in `packages/contracts/src/index.ts` and verify contract build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Pruebas Unitarias (apps/api)

- [X] T004 [P] Create `apps/api/src/modules/appointments/domain/entities/especialidad.ts` with code uniqueness invariant, active status, and historical naming retention.
- [X] T005 [P] Create `apps/api/src/modules/appointments/domain/entities/medico.ts` validating CMP, RNE format, and active professional status.
- [X] T006 [P] Create `apps/api/src/modules/appointments/domain/policies/politica-solapamiento.ts` implementing mathematical interval overlap detection for both doctors and physical consultorios.
- [X] T007 [P] Create `apps/api/src/modules/appointments/domain/value-objects/rango-horario.ts` validating hospital shift bounds (07:30 to 18:30) and exact divisibility by estimated average slot duration.
- [X] T008 [P] Create `apps/api/test/unit/domain/politica-solapamiento.spec.ts` testing doctor schedule collision, consultorio collision, adjacent shifts (valid), and non-overlapping shifts.
- [X] T009 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- schedules-domain`.

---

## Phase 3: Persistencia Drizzle y Repositorios (apps/api)

- [X] T010 Extend `apps/api/src/modules/appointments/application/ports/disponibilidad.repository.ts` with persistence methods for schedule creation, doctor linkage, schedule blocking, and specialty management.
- [X] T011 Implement schedule persistence methods in `apps/api/src/modules/appointments/infrastructure/persistence/horario.drizzle-repository.ts` using Drizzle ORM.
- [X] T012 Create `apps/api/src/modules/appointments/infrastructure/persistence/medico.drizzle-repository.ts` implementing doctor profile queries and registration with Drizzle ORM.

---

## Phase 4: Casos de Uso de Aplicación y Resiliencia Outbox (apps/api)

- [X] T013 Create `apps/api/src/modules/appointments/application/use-cases/gestionar-especialidades.usecase.ts` for creating, updating, and querying the official catalog of medical specialties.
- [X] T014 Create `apps/api/src/modules/appointments/application/use-cases/vincular-medico.usecase.ts` validating `MEDICO` role existence and saving CMP/RNE credentials.
- [X] T015 Create `apps/api/src/modules/appointments/application/use-cases/configurar-agenda-semanal.usecase.ts` enforcing zero-overlap policy in domain and persisting weekly schedule with consultorio.
- [X] T016 Create `apps/api/src/modules/appointments/application/use-cases/bloquear-agenda-fuerza-mayor.usecase.ts` updating active appointments to `CANCELADA_HOSPITAL` and enqueuing email notifications in `outbox` within a single PostgreSQL ACID transaction.
- [X] T017 Create `apps/api/test/unit/application/configurar-agenda-semanal.spec.ts` testing overlap rejection, consultorio collision rejection, and successful schedule creation.
- [X] T018 Create `apps/api/test/unit/application/bloquear-agenda-fuerza-mayor.spec.ts` testing bulk cancellation, outbox event insertion, and audit trail generation.
- [X] T019 Run application use-case unit tests to verify green status with `pnpm --filter @hhrh/api test -- schedules-application`.

---

## Phase 5: API REST y Controladores Administrativos (apps/api)

- [X] T020 Create `apps/api/src/modules/appointments/presentation/controllers/admin-schedules.controller.ts` exposing `GET/POST /admin/schedules` and `POST /admin/schedules/block` protected by `RolesGuard(['ADMINISTRADOR'])`.
- [X] T021 Create `apps/api/src/modules/appointments/presentation/controllers/specialties.controller.ts` exposing `GET /specialties` (public) and `POST/PUT /admin/specialties` (admin only).
- [X] T022 Register new controllers and use cases in `apps/api/src/modules/appointments/appointments.module.ts`.
- [X] T023 Update `apps/api/src/modules/appointments/infrastructure/persistence/seeds/appointments-seed.ts` with the official 24 medical specialties of Hospital Las Mercedes.
- [X] T024 Verify backend compilation and test suite with `pnpm --filter @hhrh/api build` and `pnpm --filter @hhrh/api test`.

---

## Phase 6: Frontend React 19 y Vistas Administrativas (apps/web)

- [X] T025 Create `apps/web/src/features/schedules/api/schedules.api.ts` connecting TanStack Query with administrative schedule endpoints.
- [ ] T026 Create `apps/web/src/features/schedules/pages/admin-schedules-page.tsx` displaying the weekly doctor schedule grid with consultorio indicators. *(Reconciliación 2026-11-27: implementado y verificado en Chromium en `apps/web/src/features/schedules/pages/schedules-admin-page.tsx`; queda abierto únicamente si se requiere renombrar/separar a los componentes modales `T027`–`T028`.)*
- [ ] T027 Create `apps/web/src/features/schedules/components/schedule-form-dialog.tsx` with Radix UI modal, slot duration selector, and accessible error summary. *(Funcionalidad cubierta en pestaña integrada de `schedules-admin-page.tsx`, pendiente solo extracción a diálogo Radix separado si se solicita.)*
- [ ] T028 Create `apps/web/src/features/schedules/components/block-schedule-dialog.tsx` confirming force majeure cancellation and displaying affected patient count. *(Funcionalidad cubierta en pestaña integrada de `schedules-admin-page.tsx` con toast de citas afectadas, pendiente solo extracción a diálogo Radix separado si se solicita.)*

---

## Phase 7: Verificación Integral de Calidad (Gate 4)

- [X] T029 Run full verification suite: `pnpm test`, `pnpm typecheck`, `pnpm depcruise` ensuring 0 TypeScript errors and 0 architectural layer violations.


## Correcciones de auditoría — 2026-11-20

- [X] COR-02: Ejecutar bloqueo, cancelación, Outbox y auditoría en una unidad de trabajo PostgreSQL; probar rollback y documentar integración pendiente.
  - Verificado en `apps/api/test/integration/agenda-transaction.spec.ts`: `AgendaDrizzleUnitOfWork` ejecuta bloqueo en `doctor_schedule_blocks`, cancelación masiva a `CANCELADA_HOSPITAL`, encolado en `outbox` y registro en `audit_events` compartiendo la misma transacción PostgreSQL bajo `pg_advisory_xact_lock`. Se verificó el caso de uso real `BloquearAgendaFuerzaMayorUseCase.ejecutar()` con reversión atómica demostrada (0 bloqueos, citas permanecen en `RESERVADA`, 0 eventos outbox, 0 auditorías) ante fallo provocado en auditoría post-modificación.
