---
description: "Task list for feature 001-autenticacion-y-rbac"
---

# Tasks: Autenticación, Autorización por Roles y Representación de Pacientes

**Input**: Design documents from `specs/001-autenticacion-y-rbac/`
**Prerequisites**: `plan.md` (firmado 2026-11-07), `spec.md`, `research.md`, `data-model.md`, `contracts/`, `quickstart.md`
**Tests**: Incluidos. La Constitución (Compuerta 4), el plan y `quickstart.md` exigen Vitest, Playwright + axe y cobertura mínima de 80% en `domain/`.
**Organization**: Tareas agrupadas por historia de usuario para implementación y prueba independientes.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: paralelizable (archivo distinto, sin dependencia de tareas incompletas).
- **[Story]**: `[US1]`…`[US5]`, solo en fases de historia.
- Todas las rutas son relativas a la raíz del repositorio.

## Path Conventions

- Monorepo: `apps/api/`, `apps/web/`, `packages/contracts/`, `infra/`.
- Dominio de identidad: `apps/api/src/modules/identity/domain/` (TypeScript puro, sin NestJS/Fastify/Drizzle).
- Pruebas API: `apps/api/test/unit/`, `apps/api/test/integration/`.
- Pruebas E2E: `apps/web/e2e/`.
- Contratos: `packages/contracts/src/` y `packages/contracts/openapi/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Inicializar el monorepo, el tooling y la infraestructura local.

- [ ] T001 Create root `package.json` with pnpm workspaces and scripts `dev`, `build`, `test`, `test:e2e`, `lint`, `depcruise`, `openapi:check`.
- [ ] T002 [P] Create `pnpm-workspace.yaml` with `apps/*` and `packages/*`, and `.npmrc` with `strict-peer-dependencies=true` and `engine-strict=true`.
- [ ] T003 [P] Create `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noUnusedLocals` and `noUnusedParameters`.
- [ ] T004 [P] Create `eslint.config.mjs` with `@typescript-eslint/no-explicit-any: error`, `no-floating-promises: error` and `no-misused-promises: error`.
- [ ] T005 [P] Create `.prettierrc.json` and `.editorconfig` with 2-space indentation, LF and single quotes for TypeScript.
- [ ] T006 [P] Create `.dependency-cruiser.cjs` forbidding `domain/` → `@nestjs/*`, `fastify`, `drizzle-orm`, `ioredis`, `minio` and `presentation/`.
- [ ] T007 [P] Create `vitest.workspace.ts` covering `apps/api`, `apps/web` and `packages/contracts`.
- [ ] T008 Create `infra/docker-compose.yml` with PostgreSQL 16 + pgvector, Redis 7, MinIO and MailHog, including healthchecks and named volumes.
- [ ] T009 [P] Create `infra/postgres/init.sql` enabling `pgcrypto`, `citext` and `vector`, and creating roles `hhrh_app` (DML only) and `hhrh_admin` (migrations).
- [ ] T010 [P] Create `infra/minio/policies/evidence-cors.json` allowing `PUT`/`GET` from `http://localhost:5173` and the production origin.
- [ ] T011 Create `apps/api` scaffold: `package.json`, `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `.env.example`, `src/main.ts` and `src/app.module.ts` with Fastify adapter.
- [ ] T012 [P] Create `apps/web` scaffold: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx` and `src/vite-env.d.ts`.
- [ ] T013 [P] Create `packages/contracts` scaffold: `package.json`, `tsconfig.json`, `src/index.ts` and `scripts/generate-openapi.ts`.
- [ ] T014 [P] Create `.github/workflows/ci.yml` running install, lint, typecheck, unit/integration tests, `depcruise`, `openapi:check` and Playwright.

**Checkpoint**: El monorepo compila vacío y `docker compose up -d` levanta PostgreSQL, Redis, MinIO y MailHog.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Dominio, persistencia, seguridad y UI base que TODAS las historias necesitan.

**CRITICAL**: Ninguna historia puede comenzar hasta completar esta fase.

### Domain entities

- [ ] T015 [P] Create `apps/api/src/modules/identity/domain/entities/usuario.ts` with status `ACTIVO | INACTIVO | BLOQUEADO`, `email` nullable, `failedAttempts`, `lockedUntil` and invariant: un usuario `BLOQUEADO` siempre tiene `lockedUntil`.
- [ ] T016 [P] Create `apps/api/src/modules/identity/domain/entities/rol.ts` with fixed codes `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION`, `LABORATORIO`, `IMAGENES`, `VALIDADOR`, `MEDICO`, `ADMINISTRADOR`, `AUDITOR`.
- [ ] T017 [P] Create `apps/api/src/modules/identity/domain/entities/permiso.ts` with `code` format `recurso:accion:alcance` and `scopeType` `GLOBAL | SELF | REPRESENTED | ASSIGNED | SCOPED`.
- [ ] T018 [P] Create `apps/api/src/modules/identity/domain/entities/sesion.ts` with states `ACTIVA | CERRADA | EXPIRADA | REVOCADA`, 15 minutes idle and 8 hours absolute.
- [ ] T019 [P] Create `apps/api/src/modules/identity/domain/entities/representacion.ts` with states `PENDIENTE | ACTIVA | RECHAZADA | REVOCADA | VENCIDA` and terminal states `RECHAZADA`, `REVOCADA`, `VENCIDA`.
- [ ] T020 [P] Create `apps/api/src/modules/identity/domain/entities/evento-auditoria.ts` requiring `usuarioId` (nullable for anonymous), `occurredAt` in UTC, `ipOrigen`, `action`, `resourceType`, `resourceId`, `result` and `hash`.
- [ ] T021 [P] Create `apps/api/src/modules/identity/domain/entities/alcance-auditoria.ts` with `scopeType` `MODULE | PATIENT`, `scopeRef`, `grantedAt` and `revokedAt`.

### Value objects and domain services

- [ ] T022 [P] Create `apps/api/src/modules/identity/domain/value-objects/documento-identidad.ts` validating `documentType IN ('DNI','CE','PASAPORTE')` and `^[A-Za-z0-9]{6,20}$`.
- [ ] T023 [P] Create `apps/api/src/modules/identity/domain/value-objects/correo.ts` normalizing to lowercase and rejecting invalid emails.
- [ ] T024 [P] Create `apps/api/src/modules/identity/domain/value-objects/politica-sesion.ts` with `SESSION_IDLE_TTL_SECONDS=900` and `SESSION_ABSOLUTE_TTL_SECONDS=28800`.
- [ ] T025 [P] Create `apps/api/src/modules/identity/domain/value-objects/politica-password.ts` enforcing 12–128 characters and rejecting common passwords with local `zxcvbn` (score ≥ 3).
- [ ] T026 Create `apps/api/src/modules/identity/domain/services/matriz-permisos.ts` with the 26 permissions and the fixed 9-role matrix from `data-model.md` §3; `ADMINISTRADOR` has no clinical permissions and `AUDITOR` has only `audit:read:scoped`.
- [ ] T027 Create `apps/api/src/modules/identity/domain/services/politica-bloqueo.ts` implementing 5 failed attempts in 15 minutes → 15-minute lock, with counter reset on success.
- [ ] T028 Create `apps/api/src/modules/identity/domain/services/politica-representacion.ts` enforcing transitions `PENDIENTE→ACTIVA|RECHAZADA`, `ACTIVA→REVOCADA|VENCIDA`, no self-representation and no chained delegation.
- [ ] T029 Create `apps/api/src/modules/identity/domain/services/cadena-auditoria.ts` with deterministic canonical serialization and `SHA-256(canonicalEvent || prevHash)`.

### Ports

- [ ] T030 [P] Create `apps/api/src/modules/identity/application/ports/usuario.repository.ts` with `findById`, `findByDocument`, `create`, `updateStatus`, `recordFailedAttempt`, `resetFailedAttempts`, `updatePassword`.
- [ ] T031 [P] Create `apps/api/src/modules/identity/application/ports/sesion.repository.ts` with `create`, `findActiveById`, `rotate`, `markStatus`, `listActiveByUser`, `revokeAllByUser`.
- [ ] T032 [P] Create `apps/api/src/modules/identity/application/ports/representacion.repository.ts` with `create`, `findById`, `findActive`, `updateStatus`, `listVisible`, `expireDue`.
- [ ] T033 [P] Create `apps/api/src/modules/identity/application/ports/auditoria.repository.ts` with `append`, `findVisible`, `findById`, `getLastHash`.
- [ ] T034 [P] Create `apps/api/src/modules/identity/application/ports/rol.repository.ts` and `apps/api/src/modules/identity/application/ports/auditor-scope.repository.ts`.
- [ ] T035 [P] Create `apps/api/src/modules/identity/application/ports/password-hasher.port.ts` with `hash`, `verify` and `needsRehash`.
- [ ] T036 [P] Create `apps/api/src/modules/identity/application/ports/token-service.port.ts` with `signAccess`, `verifyAccess`, `generateRefresh` and `hashRefresh`.
- [ ] T037 [P] Create `apps/api/src/modules/identity/application/ports/notificador.port.ts` with `enqueuePasswordReset` and `enqueueSecurityAlert`.
- [ ] T038 [P] Create `apps/api/src/modules/identity/application/ports/reloj.port.ts` with `now(): Date` for deterministic tests.
- [ ] T039 [P] Create `apps/api/src/modules/identity/application/ports/evidence-storage.port.ts` with `presignPut` and `presignGet` limited to 900 seconds.
- [ ] T040 [P] Create `apps/api/src/modules/identity/application/ports/revocation-list.port.ts` with `revokeSession`, `revokeRepresentation` and `isRevoked`.

### Persistence and migrations

- [ ] T041 Create `apps/api/src/modules/identity/infrastructure/persistence/schema.ts` with all 14 tables and enums. Must include verbatim: `UNIQUE (document_type, document_number)`, `UNIQUE (email) WHERE email IS NOT NULL`, `UNIQUE (patient_id, representative_user_id) WHERE status = 'ACTIVA'`, `CHECK (size_bytes > 0 AND size_bytes <= 10485760)` and `UNIQUE (auditor_user_id, scope_type, scope_ref) WHERE revoked_at IS NULL`.
- [ ] T042 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0001_extensions.sql` enabling `pgcrypto`, `citext` and `vector`.
- [ ] T043 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0002_identity_schema.sql` for `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `password_reset_tokens`, `patients`, `representations`, `representation_scopes`, `representation_evidence` and `auditor_scopes`, with all constraints and indexes from `data-model.md`.
- [ ] T044 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0003_audit_schema.sql` for `audit_events` with `sequence bigserial UNIQUE`, `prev_hash char(64)`, `hash char(64) UNIQUE` and the four query indexes plus GIN on `metadata`.
- [ ] T045 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0004_outbox.sql` for `outbox` with `status IN ('PENDING','PROCESSING','SENT','FAILED')` and the partial index `WHERE status IN ('PENDING','PROCESSING')`.
- [ ] T046 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0005_audit_append_only.sql` executing `REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM hhrh_app;` and `GRANT INSERT, SELECT`, plus view `v_audit_visible`.
- [ ] T047 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0006_seed_roles_permissions.sql` seeding 9 roles, 26 permissions and the fixed `role_permissions` matrix.
- [ ] T048 Create `apps/api/src/modules/identity/infrastructure/persistence/seed.ts` idempotent seeder (`ON CONFLICT DO NOTHING`) and `apps/api/src/modules/identity/infrastructure/persistence/bootstrap-admin.ts` reading `BOOTSTRAP_ADMIN_*` env vars.
- [ ] T049 Create `apps/api/src/shared/database/drizzle.provider.ts` and `apps/api/src/shared/database/database.module.ts` using `DATABASE_URL` and `DATABASE_ADMIN_URL` only for migrations.

### Shared backend infrastructure

- [ ] T050 Create `apps/api/src/shared/config/env.schema.ts` (Zod) and `apps/api/src/shared/config/config.module.ts`; must reject missing `CSRF_SECRET`, `DATABASE_URL` or `JWT_*` values at startup.
- [ ] T051 Create `apps/api/src/shared/redis/redis.module.ts` and `apps/api/src/modules/identity/infrastructure/security/revocation-list.redis.ts` with TTL equal to session absolute lifetime.
- [ ] T052 Create `apps/api/src/shared/storage/minio.module.ts` and `apps/api/src/modules/identity/infrastructure/storage/minio-evidence.adapter.ts` with 900-second presigned URLs.
- [ ] T053 Create `apps/api/src/shared/logging/logger.module.ts` with `nestjs-pino`, `request_id` and redaction of `password`, `passwordHash`, `refreshToken`, `csrfToken` and `authorization`.
- [ ] T054 Create `apps/api/src/shared/http/problem-details.filter.ts` emitting RFC 7807 with generic `detail` and stable `code`; must never include stack traces or SQL.
- [ ] T055 Create `apps/api/src/shared/http/request-id.middleware.ts` generating/propagating `request_id`.
- [ ] T056 Create `apps/api/src/shared/http/security.plugins.ts` registering `@fastify/helmet` (HSTS 1 year, `includeSubDomains`), `@fastify/cookie`, `@fastify/csrf-protection` and `@fastify/rate-limit` with Redis store.
- [ ] T057 Create `apps/api/src/modules/identity/presentation/guards/auth.guard.ts` validating `hr_session` JWT, `sessions.status='ACTIVA'`, `absolute_expires_at`, idle timeout and Redis revocation.
- [ ] T058 Create `apps/api/src/modules/identity/presentation/guards/roles.guard.ts`, `apps/api/src/modules/identity/presentation/decorators/require-permission.decorator.ts` and `apps/api/src/modules/identity/presentation/decorators/current-user.decorator.ts`; deny by default.
- [ ] T059 Create `apps/api/src/modules/identity/presentation/guards/object-owner.guard.ts` resolving access as `SELF`, `REPRESENTED` (active representation + scope) or `ASSIGNED`.
- [ ] T060 Create `apps/api/src/modules/identity/infrastructure/persistence/auditoria.drizzle-repository.ts` with append inside a transaction using `SELECT ... FOR UPDATE` on the last sequence and `findVisible` filtered by `auditor_scopes`.
- [ ] T061 Create `apps/api/src/modules/identity/infrastructure/audit/audit.service.ts` exposing `append(event)` and `query(filters)`; every call records `usuario_id`, `timestamp` UTC and `ip_origen`.
- [ ] T062 Create `apps/api/src/modules/identity/infrastructure/messaging/outbox.repository.ts` and `apps/api/src/modules/identity/infrastructure/messaging/outbox.worker.ts` using `FOR UPDATE SKIP LOCKED`, exponential retries (1 m, 5 m, 15 m, 1 h, 6 h) and `FAILED` after 5 attempts.

### Shared frontend infrastructure

- [ ] T063 Create `apps/web/src/shared/styles/tokens.css` with institutional blue/green palette, typography scale, spacing, focus ring (`:focus-visible`) and reduced-motion media query; no external UI framework.
- [ ] T064 Create `apps/web/src/app/providers.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/shared/lib/query-client.ts` and `apps/web/src/shared/lib/http-client.ts`; `fetch` must use `credentials: 'include'`, `X-CSRF-Token`, `AbortSignal` and RFC 7807 parsing.
- [ ] T065 [P] Create form primitives `apps/web/src/shared/ui/button.tsx`, `input.tsx`, `field.tsx` and `dialog.tsx` using Radix UI Primitives + Motion, with keyboard and ARIA support.
- [ ] T066 [P] Create data primitives `apps/web/src/shared/ui/toast.tsx`, `table.tsx`, `pagination.tsx`, `skeleton.tsx` and `empty-state.tsx`.
- [ ] T067 Create `packages/contracts/src/index.ts` re-exporting `common.schemas.ts`, `auth.schemas.ts`, `users.schemas.ts`, `representations.schemas.ts` and `audit.schemas.ts`; copy the approved schemas from `specs/001-autenticacion-y-rbac/contracts/auth.schemas.ts` without adding `any`.
- [ ] T068 Create `packages/contracts/scripts/generate-openapi.ts` using `@asteasolutions/zod-to-openapi`, and scripts `openapi:generate`, `openapi:check` and `openapi:lint` in `packages/contracts/package.json`.
- [ ] T069 Create `apps/web/src/shared/ui/forbidden-page.tsx`, `apps/web/src/shared/ui/not-found-page.tsx` and `apps/web/src/shared/ui/error-boundary.tsx`.

**Checkpoint**: Dominio puro compila sin dependencias prohibidas; migraciones corren; API responde `/health`; UI base renderiza con tokens.

---

## Phase 3: User Story 1 — Inicio y cierre de sesión seguro (Priority: P1) MVP

**Goal**: Autenticar con cookies seguras, expirar sesiones, bloquear cuentas y recuperar contraseña.
**Independent Test**: Crear una cuenta activa, iniciar/cerrar sesión, verificar expiración, bloqueo y recuperación; comprobar que `localStorage` y `sessionStorage` están vacíos.

### Tests for User Story 1

> Escribir primero y verificar que fallan.

- [ ] T070 [P] [US1] Unit test `apps/api/test/unit/domain/politica-password.spec.ts`: 11 chars rejected, 12 accepted, common password rejected, 129 rejected.
- [ ] T071 [P] [US1] Unit test `apps/api/test/unit/domain/politica-sesion.spec.ts`: idle expiry at 15 min and absolute expiry at 8 h.
- [ ] T072 [P] [US1] Unit test `apps/api/test/unit/domain/politica-bloqueo.spec.ts`: 4 failures do not lock, 5 failures lock 15 min, success resets counter.
- [ ] T073 [P] [US1] Integration test `apps/api/test/integration/auth-login.spec.ts`: success, generic 401, disabled account 401, 5 failures → 423, audit `LOGIN_SUCCESS`/`LOGIN_FAILED`/`LOGIN_BLOCKED`.
- [ ] T074 [P] [US1] Integration test `apps/api/test/integration/auth-session.spec.ts`: logout invalidates server session, refresh rotation, reuse detection revokes session, idle and absolute expiry.
- [ ] T075 [P] [US1] Integration test `apps/api/test/integration/auth-password-reset.spec.ts`: generic 202 for existing and non-existing accounts, single-use token, 30-minute expiry, all sessions revoked.
- [ ] T076 [P] [US1] Contract test `packages/contracts/src/__tests__/auth.schemas.spec.ts` validating login, forgot, reset and change-password payloads against `auth.schemas.ts`.
- [ ] T077 [P] [US1] E2E test `apps/web/e2e/login.spec.ts`: login by keyboard, session cookie present, `localStorage`/`sessionStorage` empty and zero `axe` violations.

### Implementation for User Story 1

- [ ] T078 [US1] Implement `apps/api/src/modules/identity/infrastructure/security/argon2-password-hasher.ts` with Argon2id (`memoryCost=65536`, `timeCost=3`, `parallelism=1`).
- [ ] T079 [US1] Implement `apps/api/src/modules/identity/infrastructure/security/jose-token-service.ts` with access TTL 900 s, refresh TTL 28800 s, `jti`, `session_id` and `roles`.
- [ ] T080 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/usuario.drizzle-repository.ts`.
- [ ] T081 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/sesion.drizzle-repository.ts` including `rotate` and `revokeAllByUser`.
- [ ] T082 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/password-reset.drizzle-repository.ts` with unique partial index on active token.
- [ ] T083 [US1] Implement `apps/api/src/modules/identity/application/use-cases/autenticar-usuario.usecase.ts`: lock check, Argon2id verify, rotate session identifier, audit result, generic error.
- [ ] T084 [US1] Implement `apps/api/src/modules/identity/application/use-cases/cerrar-sesion.usecase.ts` setting `sessions.status='CERRADA'` and adding `session_id` to Redis revocation.
- [ ] T085 [US1] Implement `apps/api/src/modules/identity/application/use-cases/renovar-sesion.usecase.ts` with refresh rotation and `SESSION_REUSE_DETECTED` on hash mismatch.
- [ ] T086 [US1] Implement `apps/api/src/modules/identity/application/use-cases/recuperar-password.usecase.ts`: 32-byte token, SHA-256 at rest, 30-minute TTL, generic response and `outbox` enqueue.
- [ ] T087 [US1] Implement `apps/api/src/modules/identity/application/use-cases/restablecer-password.usecase.ts`: single use, `410` when used/expired, revoke all sessions.
- [ ] T088 [US1] Implement `apps/api/src/modules/identity/application/use-cases/cambiar-password.usecase.ts` revoking every session except the current one.
- [ ] T089 [US1] Implement `apps/api/src/modules/identity/presentation/cookies/session-cookies.ts` with `HttpOnly; SameSite=Strict; Secure; Path=/`, `hr_session` 900 s and `hr_refresh` 28800 s on `/api/v1/auth`.
- [ ] T090 [US1] Implement `apps/api/src/modules/identity/presentation/controllers/auth.controller.ts` for `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `GET /auth/me`, `GET /auth/csrf`, `POST /auth/password/forgot`, `POST /auth/password/reset` and `POST /auth/password/change`.
- [ ] T091 [US1] Implement `apps/api/src/modules/identity/presentation/controllers/sessions.controller.ts` for `GET /auth/sessions` and `DELETE /auth/sessions/{sessionId}`.
- [ ] T092 [US1] Implement `apps/api/src/modules/identity/presentation/presenters/me.presenter.ts` resolving permissions from `matriz-permisos.ts` and never returning hashes.
- [ ] T093 [US1] Wire CSRF issuance and validation in `apps/api/src/shared/http/security.plugins.ts` using constant-time comparison.
- [ ] T094 [US1] Wire rate limiting per IP and per account in `apps/api/src/modules/identity/presentation/controllers/auth.controller.ts` (5 attempts/15 min per account).
- [ ] T095 [US1] Wire audit events `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, `LOGOUT`, `SESSION_EXPIRED`, `SESSION_REVOKED`, `SESSION_REUSE_DETECTED`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED` and `PASSWORD_CHANGED` through `audit.service.ts`.
- [ ] T096 [US1] Implement `apps/web/src/features/auth/api/auth.api.ts` using contract types and `http-client.ts`.
- [ ] T097 [US1] Implement `apps/web/src/features/auth/hooks/use-csrf.ts` fetching `GET /auth/csrf` and keeping the token only in memory.
- [ ] T098 [US1] Implement `apps/web/src/features/auth/hooks/use-session.ts` with TanStack Query, `AbortSignal` and no persistence.
- [ ] T099 [US1] Implement `apps/web/src/features/auth/hooks/use-login.ts` and `apps/web/src/features/auth/hooks/use-logout.ts`.
- [ ] T100 [US1] Implement `apps/web/src/features/auth/pages/login-page.tsx` and `apps/web/src/features/auth/components/login-form.tsx` with semantic HTML, error summary and focus management.
- [ ] T101 [US1] Implement `apps/web/src/features/auth/pages/forgot-password-page.tsx` with generic success message.
- [ ] T102 [US1] Implement `apps/web/src/features/auth/pages/reset-password-page.tsx` reading the token from the URL fragment and clearing it after use.
- [ ] T103 [US1] Implement `apps/web/src/features/auth/pages/change-password-page.tsx` warning that other sessions will be closed.
- [ ] T104 [US1] Implement `apps/web/src/features/auth/pages/sessions-page.tsx` listing IP, user agent, last activity and current session, with revoke action.
- [ ] T105 [US1] Implement `apps/web/src/features/auth/components/protected-route.tsx` redirecting unauthenticated users and handling `AUTH_SESSION_EXPIRED`.
- [ ] T106 [US1] Run `pnpm --filter @hhrh/api test -- auth` and `pnpm --filter @hhrh/web test:e2e -- login`; fix failures until green.

**Checkpoint**: US1 funciona sola: solo usuarios autorizados entran, las sesiones expiran y se revocan, y no hay tokens en almacenamiento web.

---

## Phase 4: User Story 2 — Control de acceso por rol y por recurso (Priority: P1)

**Goal**: Denegar por defecto, aplicar la matriz fija y verificar titularidad del recurso.
**Independent Test**: Con cuentas de cada rol, intentar operaciones permitidas y prohibidas; 100% de denegaciones auditadas; paciente A no ve paciente B.

### Tests for User Story 2

- [ ] T107 [P] [US2] Unit test `apps/api/test/unit/domain/matriz-permisos.spec.ts`: exact permission set per role, `ADMINISTRADOR` without clinical permissions and `AUDITOR` without `patient:read:*`.
- [ ] T108 [P] [US2] Unit test `apps/api/test/unit/domain/politica-acceso-paciente.spec.ts`: self, active representation with scope, expired/revoked representation and assigned staff scope.
- [ ] T109 [P] [US2] Integration test `apps/api/test/integration/authorization.spec.ts`: patient A vs patient B → generic 404; laboratory cannot manage users; auditor outside scope sees nothing; self-escalation denied; role change applies on next request.
- [ ] T110 [P] [US2] E2E test `apps/web/e2e/forbidden.spec.ts`: forbidden page is keyboard operable and has zero `axe` violations.

### Implementation for User Story 2

- [ ] T111 [US2] Implement `apps/api/src/modules/identity/infrastructure/persistence/rol.drizzle-repository.ts` reading the fixed matrix with `SELECT` only.
- [ ] T112 [US2] Implement `apps/api/src/modules/identity/application/use-cases/autorizar-acceso.usecase.ts` combining role permission + object scope; deny by default.
- [ ] T113 [US2] Complete `auth.guard.ts` to reload user status and roles on every request (no cross-request cache) and reject disabled/blocked users.
- [ ] T114 [US2] Complete `roles.guard.ts` to require the exact permission code and return generic `403 FORBIDDEN_SCOPE`.
- [ ] T115 [US2] Complete `object-owner.guard.ts` to filter clinical queries by `patient_id` or active representation in SQL, never in memory.
- [ ] T116 [US2] Implement `apps/api/src/modules/identity/domain/services/politica-acceso-paciente.ts` with `SELF`, `REPRESENTED` and `ASSIGNED` rules.
- [ ] T117 [US2] Ensure `problem-details.filter.ts` returns `404 NOT_FOUND_GENERIC` instead of `403` when the resource is outside the caller's scope.
- [ ] T118 [US2] Audit every denial as `ACCESS_DENIED` with `result='DENIED'`, `resourceType`, `resourceId`, `usuario_id`, UTC timestamp and `ip_origen` in `apps/api/src/modules/identity/infrastructure/audit/audit.service.ts`.
- [ ] T119 [US2] Implement `apps/web/src/features/auth/hooks/use-permissions.ts` deriving permissions from `GET /auth/me`.
- [ ] T120 [US2] Implement `apps/web/src/features/auth/components/require-permission.tsx` hiding and blocking unauthorized routes.
- [ ] T121 [US2] Connect `apps/web/src/shared/ui/forbidden-page.tsx` to the router with a generic message that does not reveal resource existence.
- [ ] T122 [US2] Run `pnpm --filter @hhrh/api test -- authorization` and `pnpm --filter @hhrh/web test:e2e -- forbidden`; fix failures until green.

**Checkpoint**: US1 y US2 funcionan; ninguna ruta protegida responde sin sesión y ningún rol excede su matriz.

---

## Phase 5: User Story 3 — Representación autorizada de pacientes (Priority: P2)

**Goal**: Solicitar, aprobar, rechazar, revocar y vencer representaciones con evidencia en MinIO.
**Independent Test**: Crear paciente y representante, solicitar/aprobar/activar, verificar acceso, revocar y comprobar denegación inmediata y en ≤ 60 s.

### Tests for User Story 3

- [ ] T123 [P] [US3] Unit test `apps/api/test/unit/domain/representacion.spec.ts`: allowed and forbidden transitions; terminal states never reactivate.
- [ ] T124 [P] [US3] Unit test `apps/api/test/unit/domain/politica-representacion.spec.ts`: self-representation rejected, chained delegation rejected, `endsAt <= startsAt` rejected.
- [ ] T125 [P] [US3] Integration test `apps/api/test/integration/representations.spec.ts`: request → pending, approve → active, representative access within scope, revoke → immediate denial, expiry job → `VENCIDA`.
- [ ] T126 [P] [US3] Integration test `apps/api/test/integration/evidence.spec.ts`: presigned URL TTL 900 s, MIME limited to PDF/JPEG/PNG, size ≤ 10485760, `EVIDENCE_ACCESS` audited.
- [ ] T127 [P] [US3] E2E test `apps/web/e2e/representation.spec.ts`: request, upload evidence, approve as admission agent and revoke, with zero `axe` violations.

### Implementation for User Story 3

- [ ] T128 [US3] Implement `apps/api/src/modules/identity/infrastructure/persistence/representacion.drizzle-repository.ts` with the partial unique index on active representations.
- [ ] T129 [US3] Implement `apps/api/src/modules/identity/infrastructure/persistence/representation-scopes.drizzle-repository.ts`.
- [ ] T130 [US3] Implement `apps/api/src/modules/identity/infrastructure/persistence/representation-evidence.drizzle-repository.ts`.
- [ ] T131 [US3] Complete `minio-evidence.adapter.ts` with `presignPut`/`presignGet` for 900 s, object key `representations/{id}/{uuid}` and SHA-256 verification.
- [ ] T132 [US3] Implement `apps/api/src/modules/identity/application/use-cases/solicitar-representacion.usecase.ts`: requester must be patient, legal guardian or admission agent; no representative delegation.
- [ ] T133 [US3] Implement `apps/api/src/modules/identity/application/use-cases/aprobar-representacion.usecase.ts`: evidence required, agent cannot approve own representation, set `starts_at`, `ends_at` and `granted_by`.
- [ ] T134 [US3] Implement `apps/api/src/modules/identity/application/use-cases/rechazar-representacion.usecase.ts` requiring a 10–240 character reason.
- [ ] T135 [US3] Implement `apps/api/src/modules/identity/application/use-cases/revocar-representacion.usecase.ts` writing PostgreSQL and Redis revocation with ≤ 60 s propagation.
- [ ] T136 [US3] Implement `apps/api/src/modules/identity/infrastructure/jobs/representation-expiry.job.ts` marking `ACTIVA → VENCIDA` when `ends_at <= now()` and publishing revocation.
- [ ] T137 [US3] Implement `apps/api/src/modules/identity/presentation/controllers/representations.controller.ts` for `GET /representations`, `POST /representations`, `GET /representations/{representationId}`, `POST /representations/{representationId}/approve`, `POST /representations/{representationId}/reject` and `POST /representations/{representationId}/revoke`.
- [ ] T138 [US3] Add `POST /representations/{representationId}/evidence/upload-url` to `representations.controller.ts` validating `application/pdf`, `image/jpeg` and `image/png`.
- [ ] T139 [US3] Add `GET /representations/{representationId}/evidence/download-url` to `representations.controller.ts` auditing `EVIDENCE_ACCESS`.
- [ ] T140 [US3] Wire `REPRESENTATION_REQUESTED`, `REPRESENTATION_APPROVED`, `REPRESENTATION_REJECTED`, `REPRESENTATION_REVOKED` and `REPRESENTATION_EXPIRED` through `audit.service.ts`.
- [ ] T141 [US3] Implement `apps/web/src/features/representations/api/representations.api.ts`.
- [ ] T142 [US3] Implement `apps/web/src/features/representations/hooks/use-representations.ts` with query invalidation after every mutation.
- [ ] T143 [US3] Implement `apps/web/src/features/representations/pages/representations-page.tsx` for patients and representatives.
- [ ] T144 [US3] Implement `apps/web/src/features/representations/pages/representation-request-page.tsx` with scope selection and date validation.
- [ ] T145 [US3] Implement `apps/web/src/features/representations/pages/representation-review-page.tsx` for admission agents with evidence preview.
- [ ] T146 [US3] Implement `apps/web/src/features/representations/pages/representation-detail-page.tsx` and `apps/web/src/features/representations/components/revoke-dialog.tsx` with accessible confirmation.
- [ ] T147 [US3] Run `pnpm --filter @hhrh/api test -- representation` and `pnpm --filter @hhrh/web test:e2e -- representation`; fix failures until green.

**Checkpoint**: US3 funciona con US1 y US2; la revocación corta el acceso en ≤ 60 s y la evidencia nunca toca la BD.

---

## Phase 6: User Story 4 — Auditoría de accesos y operaciones clínicas (Priority: P2)

**Goal**: Registrar eventos inmutables con cadena de hash y permitir consulta filtrada por alcance.
**Independent Test**: Ejecutar acciones sensibles, consultar con auditor, verificar campos obligatorios, inmutabilidad y cadena válida.

### Tests for User Story 4

- [ ] T148 [P] [US4] Unit test `apps/api/test/unit/domain/cadena-auditoria.spec.ts`: deterministic hash, chain continuity and tamper detection.
- [ ] T149 [P] [US4] Integration test `apps/api/test/integration/audit-append.spec.ts`: required fields, UTC timestamp, `ip_origen`, and `UPDATE`/`DELETE` denied for `hhrh_app`.
- [ ] T150 [P] [US4] Integration test `apps/api/test/integration/audit-query.spec.ts`: filters by date/user/action/resource, pagination, scope enforcement and empty result outside scope.
- [ ] T151 [P] [US4] E2E test `apps/web/e2e/audit.spec.ts`: filters, pagination, UTC/Lima display and zero `axe` violations.

### Implementation for User Story 4

- [ ] T152 [US4] Complete `auditoria.drizzle-repository.ts` with append transaction, `prev_hash` chaining and `v_audit_visible` queries.
- [ ] T153 [US4] Implement `apps/api/src/modules/identity/infrastructure/audit/hash-chain-auditoria.ts` delegating canonicalization to `cadena-auditoria.ts`.
- [ ] T154 [US4] Complete `apps/api/src/modules/identity/infrastructure/audit/audit.service.ts` with a single append API and redaction of clinical payloads.
- [ ] T155 [US4] Implement `apps/api/src/modules/identity/application/use-cases/consultar-auditoria.usecase.ts` filtering by active `auditor_scopes` and auditing `AUDIT_QUERY`.
- [ ] T156 [US4] Implement `apps/api/src/modules/identity/infrastructure/persistence/auditor-scope.drizzle-repository.ts`.
- [ ] T157 [US4] Implement `apps/api/src/modules/identity/presentation/controllers/audit.controller.ts` for `GET /audit/events` and `GET /audit/events/{eventId}`.
- [ ] T158 [US4] Add `GET /audit/scopes`, `POST /audit/scopes` and `DELETE /audit/scopes/{scopeId}` to `audit.controller.ts` restricted to `ADMINISTRADOR`.
- [ ] T159 [US4] Implement `apps/api/src/modules/identity/infrastructure/audit/verify-chain.ts` and script `audit:verify-chain` reporting the first inconsistent `sequence`.
- [ ] T160 [US4] Implement `apps/api/src/modules/identity/infrastructure/audit/report-status-audit.ts` helper for `REPORT_STATUS_CHANGED` with `usuario_id`, UTC and `ip_origen` (contract for features 004 and 005).
- [ ] T161 [US4] Implement `apps/web/src/features/audit/api/audit.api.ts`.
- [ ] T162 [US4] Implement `apps/web/src/features/audit/hooks/use-audit-events.ts` with filters and pagination.
- [ ] T163 [US4] Implement `apps/web/src/features/audit/pages/audit-events-page.tsx` with date range, actor, event type, resource and result filters.
- [ ] T164 [US4] Implement `apps/web/src/features/audit/pages/audit-event-detail-page.tsx` showing `prev_hash`, `hash`, UTC timestamp and Lima time.
- [ ] T165 [US4] Implement `apps/web/src/features/audit/pages/audit-scopes-page.tsx` and `apps/web/src/shared/lib/format-lima.ts`.
- [ ] T166 [US4] Run `pnpm --filter @hhrh/api test -- audit` and `pnpm --filter @hhrh/web test:e2e -- audit`; fix failures until green.

**Checkpoint**: US4 funciona; la cadena de auditoría es válida y ningún rol puede alterar ni borrar eventos.

---

## Phase 7: User Story 5 — Administración de cuentas, roles y permisos (Priority: P3)

**Goal**: Crear, activar, desactivar, bloquear cuentas, asignar roles y revocar sesiones sin perder el último administrador.
**Independent Test**: Crear cuenta, asignar rol, deshabilitar y verificar efectos; duplicados rechazados; último administrador protegido.

### Tests for User Story 5

- [ ] T167 [P] [US5] Integration test `apps/api/test/integration/users-admin.spec.ts`: create inactive account, duplicate document/email → 409, disable revokes all sessions.
- [ ] T168 [P] [US5] Integration test `apps/api/test/integration/roles-admin.spec.ts`: assign/remove roles, last active administrator → 409, self-escalation denied and audited.
- [ ] T169 [P] [US5] Integration test `apps/api/test/integration/unlock.spec.ts`: unlock resets `failed_attempts` and `locked_until`.
- [ ] T170 [P] [US5] E2E test `apps/web/e2e/users-admin.spec.ts`: create, edit, assign role, disable and revoke sessions, with zero `axe` violations.

### Implementation for User Story 5

- [ ] T171 [US5] Implement `apps/api/src/modules/identity/application/use-cases/administrar-cuentas.usecase.ts` for create, update and status change; new accounts start `INACTIVO`.
- [ ] T172 [US5] Implement last-administrator protection in `administrar-cuentas.usecase.ts` using `SELECT ... FOR UPDATE` on active `ADMINISTRADOR` rows.
- [ ] T173 [US5] Implement `apps/api/src/modules/identity/application/use-cases/asignar-roles.usecase.ts` replacing the role set atomically.
- [ ] T174 [US5] Implement `apps/api/src/modules/identity/application/use-cases/desbloquear-cuenta.usecase.ts`.
- [ ] T175 [US5] Implement `apps/api/src/modules/identity/application/use-cases/revocar-sesiones.usecase.ts`.
- [ ] T176 [US5] Implement `apps/api/src/modules/identity/presentation/controllers/users.controller.ts` for `GET /users`, `POST /users`, `GET /users/{userId}`, `PATCH /users/{userId}`, `PUT /users/{userId}/roles`, `DELETE /users/{userId}/roles/{roleCode}`, `POST /users/{userId}/unlock` and `POST /users/{userId}/sessions/revoke`.
- [ ] T177 [US5] Wire `ACCOUNT_CREATED`, `ACCOUNT_STATUS_CHANGED`, `ROLE_ASSIGNED`, `ROLE_REVOKED` and `SESSION_REVOKED` through `audit.service.ts`.
- [ ] T178 [US5] Implement `apps/web/src/features/users/api/users.api.ts` and `apps/web/src/features/users/hooks/use-users.ts`.
- [ ] T179 [US5] Implement `apps/web/src/features/users/pages/users-page.tsx` with search, status/role filters and pagination.
- [ ] T180 [US5] Implement `apps/web/src/features/users/pages/user-create-page.tsx` with accessible validation summary.
- [ ] T181 [US5] Implement `apps/web/src/features/users/pages/user-detail-page.tsx` and `apps/web/src/features/users/components/user-sessions-dialog.tsx`.
- [ ] T182 [US5] Run `pnpm --filter @hhrh/api test -- users` and `pnpm --filter @hhrh/web test:e2e -- users-admin`; fix failures until green.

**Checkpoint**: Las cinco historias funcionan de forma independiente y en conjunto.

---

## Phase 8: Polish & Cross-Cutting Concerns

**Purpose**: Endurecimiento, contratos, rendimiento y validación final.

- [ ] T183 [P] Add `apps/api/test/integration/security-headers.spec.ts` verifying HSTS, `X-Content-Type-Options`, `Referrer-Policy` and secure cookie flags.
- [ ] T184 [P] Run `pnpm depcruise` with `.dependency-cruiser.cjs` and fix any `domain/` → framework/ORM violation.
- [ ] T185 [P] Run `pnpm --filter @hhrh/contracts openapi:generate` and `openapi:check`; commit the generated `packages/contracts/openapi/auth-api.openapi.yaml`.
- [ ] T186 [P] Configure coverage thresholds in `vitest.workspace.ts`: `domain/` ≥ 80%, global ≥ 70%.
- [ ] T187 [P] Extend Playwright + `axe-core` in `apps/web/e2e/` to login, recovery, sessions, representations, audit and users; zero violations.
- [ ] T188 [P] Create `apps/api/test/performance/auth.k6.js` with 200 virtual users and p95 ≤ 300 ms for login/me.
- [ ] T189 [P] Add `apps/web/e2e/no-web-storage.spec.ts` asserting `localStorage.length === 0` and `sessionStorage.length === 0` after login.
- [ ] T190 [P] Implement `apps/api/src/modules/identity/infrastructure/jobs/retention.job.ts` archiving sessions older than 30 days and respecting audit retention ≥ 5 years.
- [ ] T191 [P] Update `README.md` and `Docs/` with the feature status, role matrix and session policy.
- [ ] T192 [P] Create `specs/001-autenticacion-y-rbac/checklists/implementation.md` with the Gate 3/4 checklist.
- [ ] T193 Run the 13 scenarios of `specs/001-autenticacion-y-rbac/quickstart.md` (V-01…V-13) and record results.
- [ ] T194 Run `pnpm --filter @hhrh/api audit:verify-chain` on a seeded database and confirm `chain valid`.
- [ ] T195 Run `pnpm lint`, `pnpm typecheck` and `pnpm build` from `package.json`; confirm zero `any`, zero `@ts-ignore` and zero dependency violations.
- [ ] T196 Prepare the PR summary and the Gate 4 evidence package in `specs/001-autenticacion-y-rbac/checklists/implementation.md`; do not commit without explicit authorization from the Director de Proyecto.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; inicia de inmediato.
- **Foundational (Phase 2)**: depende de Phase 1 y BLOQUEA todas las historias.
- **US1 (Phase 3)**: depende de Phase 2.
- **US2 (Phase 4)**: depende de Phase 2 y de US1 para la sesión autenticada.
- **US3 (Phase 5)**: depende de Phase 2, US1 y US2 (autorización por objeto).
- **US4 (Phase 6)**: depende de Phase 2 y US1; consume eventos de US2, US3 y US5.
- **US5 (Phase 7)**: depende de Phase 2 y US1; comparte `users.controller.ts` con US2.
- **Polish (Phase 8)**: depende de todas las historias completadas.

### Within Each User Story

1. Pruebas primero y deben fallar.
2. Entidades y puertos antes de repositorios.
3. Repositorios antes de casos de uso.
4. Casos de uso antes de controladores.
5. Controladores antes de la UI.
6. UI antes de las pruebas E2E.

### Critical Path

`T001 → T011 → T041 → T049 → T057 → T083 → T090 → T106 → T112 → T122 → T133 → T147 → T155 → T166 → T171 → T182 → T193`

---

## Parallel Opportunities

### Setup

```text
T002, T003, T004, T005, T006, T007, T009, T010, T012, T013, T014
```

### Foundational

```text
T015–T025 (entidades y value objects, archivos distintos)
T030–T040 (puertos, archivos distintos)
T065–T066 (primitivas UI)
```

### US1

```text
T070–T077 (pruebas)
T078–T082 (infraestructura de seguridad y persistencia)
T096–T104 (pantallas de autenticación)
```

### US2

```text
T107–T110 (pruebas)
T119–T121 (UI de permisos)
```

### US3

```text
T123–T127 (pruebas)
T128–T131 (repositorios y MinIO)
T141–T146 (pantallas)
```

### US4

```text
T148–T151 (pruebas)
T161–T165 (pantallas)
```

### US5

```text
T167–T170 (pruebas)
T178–T181 (pantallas)
```

---

## Parallel Example: User Story 1

```bash
# Pruebas en paralelo
Task: "Unit test politica-password.spec.ts"
Task: "Unit test politica-sesion.spec.ts"
Task: "Integration test auth-login.spec.ts"
Task: "E2E test login.spec.ts"

# Implementación en paralelo (archivos distintos)
Task: "argon2-password-hasher.ts"
Task: "jose-token-service.ts"
Task: "usuario.drizzle-repository.ts"
Task: "sesion.drizzle-repository.ts"
```

---

## Implementation Strategy

### MVP First (US1)

1. Phase 1: Setup.
2. Phase 2: Foundational (bloqueante).
3. Phase 3: US1.
4. **STOP and VALIDATE**: ejecutar V-01, V-02, V-03, V-10, V-11, V-12.
5. Demostrar autenticación segura como MVP.

### Incremental Delivery

1. Setup + Foundational → base lista.
2. US1 → validar → demostrar.
3. US2 → validar → demostrar.
4. US3 → validar → demostrar.
5. US4 → validar → demostrar.
6. US5 → validar → demostrar.
7. Polish → validación integral y Gate 4.

### Parallel Team Strategy

1. Todo el equipo completa Setup + Foundational.
2. Luego:
   - Developer A: US1.
   - Developer B: US2 (tras US1 para sesión).
   - Developer C: US4 (infraestructura de auditoría, tras Phase 2).
3. Después de US1 + US2: US3 y US5 en paralelo.
4. Polish al final, con una sola persona responsable de la validación.

---

## Traceability to the Specification

| Phase | Requirements covered |
| :--- | :--- |
| Setup (T001–T014) | Infrastructure for C-001, C-009; tooling for Regla 7 and Gate 4 |
| Foundational (T015–T069) | FR-002, FR-009, FR-010, FR-023, FR-024, FR-031; C-002, C-003, C-004 |
| US1 (T070–T106) | FR-001…FR-008, FR-013; C-001, C-002, C-006, C-007, C-009 |
| US2 (T107–T122) | FR-009…FR-014; C-003, C-005, C-010 |
| US3 (T123–T147) | FR-015…FR-021; SC-003, SC-012 |
| US4 (T148–T166) | FR-022…FR-027; C-004, C-010 |
| US5 (T167–T182) | FR-028…FR-031; SC-011 |
| Polish (T183–T196) | SC-001, SC-004…SC-010, SC-013; Gate 4 |

---

## Notes

- `[P]` implica archivos distintos y ausencia de dependencias incompletas.
- Cada tarea debe dejar el repositorio compilando.
- No se permite `any`, `@ts-ignore` ni `eslint-disable` de `no-explicit-any`.
- No se implementa nada fuera de estas tareas (Regla 1).
- Las pruebas deben fallar antes de implementar.
- No se hace commit sin autorización del Director de Proyecto.
- Cobertura mínima: 80% en `domain/`, 70% global.
