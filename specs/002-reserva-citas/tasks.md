---
description: "Task list for feature 002-reserva-citas"
---

# Tasks: Reserva y Cancelación de Citas Médicas con Prevención Concurrente

**Input**: Design documents from `specs/002-reserva-citas/`  
**Prerequisites**: `spec.md`, `plan.md`  
**Tests**: Vitest para dominio y aplicación, TypeScript strict mode, y `dependency-cruiser` para límites arquitectónicos.  
**Organization**: Tareas atómicas organizadas por fases de ingeniería, cada una formulada en exactamente una sola frase ejecutable.

---

## Phase 1: Contratos y Tipos Compartidos (packages/contracts)

- [X] T001 [P] Create `packages/contracts/src/appointments/availability.contract.ts` with Zod schemas for availability query parameters and available slot responses.
- [X] T002 [P] Create `packages/contracts/src/appointments/booking.contract.ts` with Zod schemas for appointment booking payload, cancellation payload, and appointment response.
- [X] T003 [P] Create `packages/contracts/src/appointments/ticket.contract.ts` with Zod schema for printable appointment ticket details.
- [X] T004 Export appointment contracts in `packages/contracts/src/index.ts` and verify contract build with `pnpm --filter @hhrh/contracts build`.

---

## Phase 2: Dominio en TypeScript Puro y Pruebas Unitarias (apps/api)

- [X] T005 [P] Create `apps/api/src/modules/appointments/domain/entities/cita.ts` representing the appointment entity with status transitions and cancellation checks.
- [X] T006 [P] Create `apps/api/src/modules/appointments/domain/entities/horario-medico.ts` representing doctor shift schedules and slot generation logic.
- [X] T007 [P] Create `apps/api/src/modules/appointments/domain/policies/politica-cancelacion.ts` enforcing the minimum 24-hour advance cancellation rule.
- [X] T008 [P] Create `apps/api/src/modules/appointments/domain/policies/politica-reserva.ts` preventing duplicate appointments for the same patient in the same specialty on the same date.
- [X] T009 [P] Create `apps/api/test/unit/domain/politica-cancelacion.spec.ts` testing the 24-hour advance cancellation boundary conditions.
- [X] T010 [P] Create `apps/api/test/unit/domain/politica-reserva.spec.ts` testing non-duplicate appointment constraints.
- [X] T011 [P] Create `apps/api/test/unit/domain/cita-entidad.spec.ts` testing appointment entity state transitions and validation rules.
- [X] T012 Run domain unit tests to verify green status with `pnpm --filter @hhrh/api test -- domain`.

---

## Phase 3: Esquema de Persistencia Drizzle y Repositorios (apps/api)

- [X] T013 Create `apps/api/src/modules/appointments/infrastructure/persistence/schema.ts` defining `specialties`, `doctors`, `doctor_schedules`, and `appointments` tables with the conditional unique index anti-double-booking.
- [X] T014 Create migration script `apps/api/src/modules/appointments/infrastructure/persistence/migrations/0007_appointments_schema.sql` adding appointment tables and indexes.
- [X] T015 Create `apps/api/src/modules/appointments/application/ports/cita.repository.ts` defining the persistence port for appointments.
- [X] T016 Create `apps/api/src/modules/appointments/application/ports/disponibilidad.repository.ts` defining the persistence port for schedule and slot availability queries.
- [X] T017 Create `apps/api/src/modules/appointments/infrastructure/persistence/cita.drizzle-repository.ts` implementing `CitaRepository` using Drizzle ORM.
- [X] T018 Create `apps/api/src/modules/appointments/infrastructure/persistence/horario.drizzle-repository.ts` implementing `DisponibilidadRepository` using Drizzle ORM.

---

## Phase 4: Concurrencia Redlock y Casos de Uso de Aplicación (apps/api)

- [X] T019 Create `apps/api/src/modules/appointments/application/ports/distributed-lock.port.ts` defining the distributed lock interface for slot booking.
- [X] T020 Create `apps/api/src/modules/appointments/infrastructure/concurrency/redis-distributed-lock.adapter.ts` implementing `DistributedLockPort` using Redis and atomic Lua scripts.
- [X] T021 Create `apps/api/src/modules/appointments/application/use-cases/consultar-disponibilidad.usecase.ts` retrieving free slots with Redis cache.
- [X] T022 Create `apps/api/src/modules/appointments/application/use-cases/reservar-cita.usecase.ts` acquiring Redlock, validating policies, persisting appointment in a transaction, and recording audit events.
- [X] T023 Create `apps/api/src/modules/appointments/application/use-cases/cancelar-cita.usecase.ts` evaluating the 24-hour rule, releasing the slot, and logging audit trail.
- [X] T024 Create `apps/api/src/modules/appointments/application/use-cases/listar-citas-paciente.usecase.ts` querying appointments for patients or authorized representatives.
- [X] T025 Create `apps/api/src/modules/appointments/application/use-cases/obtener-ticket-cita.usecase.ts` compiling appointment data for printed ticket generation.
- [X] T026 Create `apps/api/test/unit/application/reservar-cita.spec.ts` testing successful booking, Redlock collision rejection, and policy validations.
- [X] T027 Create `apps/api/test/unit/application/cancelar-cita.spec.ts` testing cancellation under 24 hours rejection, successful cancellation, and audit generation.
- [X] T028 Run application use-case unit tests to verify green status with `pnpm --filter @hhrh/api test -- application`.

---

## Phase 5: API REST, Controladores y Módulo NestJS (apps/api)

- [X] T029 Create `apps/api/src/modules/appointments/presentation/controllers/availability.controller.ts` exposing `GET /availability` with query validation.
- [X] T030 Create `apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts` exposing booking, cancellation, listing, and ticket endpoints with `AuthGuard`, `RolesGuard`, and `ObjectOwnerGuard`.
- [X] T031 Create `apps/api/src/modules/appointments/appointments.module.ts` assembling controllers, use cases, ports, and drizzle repositories.
- [X] T032 Register `AppointmentsModule` in `apps/api/src/app.module.ts`.
- [X] T033 Create `apps/api/src/modules/appointments/infrastructure/persistence/seeds/appointments-seed.ts` providing initial specialties, doctors, and schedules for Las Mercedes.
- [X] T034 Verify backend compilation and test suite with `pnpm --filter @hhrh/api build` and `pnpm --filter @hhrh/api test`.

---

## Phase 6: Frontend React 19 y Vistas Accesibles (apps/web)

- [X] T035 Create `apps/web/src/features/appointments/api/appointments.api.ts` implementing TanStack Query hooks and API clients with AbortSignal.
- [X] T036 Create `apps/web/src/features/appointments/components/availability-calendar.tsx` implementing accessible keyboard-navigable slot selection with CSS tokens.
- [X] T037 Create `apps/web/src/features/appointments/components/booking-dialog.tsx` implementing appointment confirmation modal with self and representation options.
- [X] T038 Create `apps/web/src/features/appointments/components/appointment-ticket.tsx` implementing printable ticket view with `@media print` styling.
- [X] T039 Create `apps/web/src/features/appointments/pages/book-appointment-page.tsx` integrating specialty selection, calendar, and booking confirmation.
- [X] T040 Create `apps/web/src/features/appointments/pages/my-appointments-page.tsx` displaying upcoming and past appointments with cancellation dialog and 24-hour policy feedback.
- [X] T041 Register appointment routes in `apps/web/src/App.tsx`.
- [X] T042 Verify frontend compilation with `pnpm --filter @hhrh/web exec tsc --noEmit` and `pnpm --filter @hhrh/web build`.

---

## Phase 7: Verificación Integral y Compuerta de Calidad (Gate 4)

- [X] T043 Run full unit test suite across all modules with `pnpm test`.
- [X] T044 Run architectural dependency audit with `pnpm depcruise` ensuring zero boundary violations.
- [X] T045 Verify zero TypeScript compilation errors across the entire monorepo with `pnpm exec tsc --build`.

## Notificaciones de citas pendientes (RF10)

- [X] T046 Registrar la reserva, el evento `APPOINTMENT_CONFIRMED` y la auditoría inmutable en la misma transacción atómica PostgreSQL mediante inyección estricta y obligatoria de `AgendaUnitOfWork` (sin fallback ni outbox ficticio). Despachar el correo de confirmación desde el worker resolviendo exclusivamente el correo registrado de destinatarios autorizados a partir de `patientId` (paciente titular o representante legal vigente con alcance `CITAS`; prohibido aceptar correos arbitrarios del payload o usar `actorUserId` como respaldo genérico) y con fecha/hora en horario de Perú (`America/Lima`). Verificado el 2026-11-26 en pruebas unitarias (`reservar-cita.spec.ts`, `reservar-cita-horarios.spec.ts`, `outbox-worker.spec.ts`) y de integración real en vivo (`appointments-outbox.spec.ts`: 11/11 aprobadas contra PostgreSQL 16 y MailHog; pendiente de auditoría de Codex).
- [X] T047 Registrar la cancelación, el evento `APPOINTMENT_CANCELLED` y la auditoría inmutable en la misma transacción atómica PostgreSQL mediante inyección estricta y obligatoria de `AgendaUnitOfWork` (sin fallback ni outbox ficticio). Despachar el correo de cancelación desde el worker resolviendo exclusivamente el correo registrado de destinatarios autorizados a partir de `patientId` con fecha/hora en horario de Perú. Verificado el 2026-11-26 en pruebas unitarias (`cancelar-cita.spec.ts`, `outbox-worker.spec.ts`) y de integración real en vivo (`appointments-outbox.spec.ts`: rollback por fallo en outbox/auditoría y recuperación transitoria SMTP sin atajo de correo en payload hacia MailHog; pendiente de auditoría de Codex).
- [X] T048 [P] Corregir autorización por paciente en appointments.controller.ts verificando titularidad y representación en lectura, reserva, cancelación y boleta (Hallazgo A01).
- [X] T049 [P] Incorporar validación de turnos médicos activos (`doctorSchedules`) y correlativo atómico con secuencia `appointment_code_seq` en citas (Hallazgo A04).
- [X] T050 [P] Implementar consistencia transaccional y reversión compensatoria ante fallos de auditoría en `ReservarCitaUseCase` y `CancelarCitaUseCase` (Hallazgo A05).
- [X] T051 [P] Unificar el ejecutor de migraciones de base de datos incluyendo `0007_appointments_schema.sql` en orden secuencial global (Hallazgo A06).
