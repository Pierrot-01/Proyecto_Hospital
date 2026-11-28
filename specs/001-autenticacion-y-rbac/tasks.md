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

- [X] T001 Create root `package.json` with pnpm workspaces and scripts `dev`, `build`, `test`, `test:e2e`, `lint`, `depcruise`, `openapi:check`.
- [X] T002 [P] Create `pnpm-workspace.yaml` with `apps/*` and `packages/*`, and `.npmrc` with `strict-peer-dependencies=true` and `engine-strict=true`.
- [X] T003 [P] Create `tsconfig.base.json` with `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noUnusedLocals` and `noUnusedParameters`.
- [X] T004 [P] Create `eslint.config.mjs` with `@typescript-eslint/no-explicit-any: error`, `no-floating-promises: error` and `no-misused-promises: error`.
- [X] T005 [P] Create `.prettierrc.json` and `.editorconfig` with 2-space indentation, LF and single quotes for TypeScript.
- [X] T006 [P] Create `.dependency-cruiser.cjs` forbidding `domain/` → `@nestjs/*`, `fastify`, `drizzle-orm`, `ioredis`, `minio` and `presentation/`.
- [X] T007 [P] Create `vitest.workspace.ts` covering `apps/api`, `apps/web` and `packages/contracts`.
- [X] T008 Create `infra/docker-compose.yml` with PostgreSQL 16 + pgvector, Redis 7, MinIO and MailHog, including healthchecks and named volumes.
- [X] T009 [P] Create `infra/postgres/init.sql` enabling `pgcrypto`, `citext` and `vector`, and creating roles `hhrh_app` (DML only) and `hhrh_admin` (migrations).
- [X] T010 [P] Create `infra/minio/policies/evidence-cors.json` allowing `PUT`/`GET` from `http://localhost:5173` and the production origin.
- [X] T011 Create `apps/api` scaffold: `package.json`, `nest-cli.json`, `tsconfig.json`, `tsconfig.build.json`, `.env.example`, `src/main.ts` and `src/app.module.ts` with Fastify adapter.
- [X] T012 [P] Create `apps/web` scaffold: `package.json`, `vite.config.ts`, `tsconfig.json`, `index.html`, `src/main.tsx` and `src/vite-env.d.ts`.
- [X] T013 [P] Create `packages/contracts` scaffold: `package.json`, `tsconfig.json`, `src/index.ts` and `scripts/generate-openapi.ts`.
- [X] T014 [P] Create `.github/workflows/ci.yml` running install, lint, typecheck, unit/integration tests, `depcruise`, `openapi:check` and Playwright.

**Checkpoint**: El monorepo compila vacío y `docker compose up -d` levanta PostgreSQL, Redis, MinIO y MailHog.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Dominio, persistencia, seguridad y UI base que TODAS las historias necesitan.

**CRITICAL**: Ninguna historia puede comenzar hasta completar esta fase.

### Domain entities

- [X] T015 [P] Create `apps/api/src/modules/identity/domain/entities/usuario.ts` with status `ACTIVO | INACTIVO | BLOQUEADO`, `email` nullable, `failedAttempts`, `lockedUntil` and invariant: un usuario `BLOQUEADO` siempre tiene `lockedUntil`.
- [X] T016 [P] Create `apps/api/src/modules/identity/domain/entities/rol.ts` with fixed codes `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION`, `LABORATORIO`, `IMAGENES`, `VALIDADOR`, `MEDICO`, `ADMINISTRADOR`, `AUDITOR`.
- [X] T017 [P] Create `apps/api/src/modules/identity/domain/entities/permiso.ts` with `code` format `recurso:accion:alcance` and `scopeType` `GLOBAL | SELF | REPRESENTED | ASSIGNED | SCOPED`.
- [X] T018 [P] Create `apps/api/src/modules/identity/domain/entities/sesion.ts` with states `ACTIVA | CERRADA | EXPIRADA | REVOCADA`, 15 minutes idle and 8 hours absolute.
- [X] T019 [P] Create `apps/api/src/modules/identity/domain/entities/representacion.ts` with states `PENDIENTE | ACTIVA | RECHAZADA | REVOCADA | VENCIDA` and terminal states `RECHAZADA`, `REVOCADA`, `VENCIDA`.
- [X] T020 [P] Create `apps/api/src/modules/identity/domain/entities/evento-auditoria.ts` requiring `usuarioId` (nullable for anonymous), `occurredAt` in UTC, `ipOrigen`, `action`, `resourceType`, `resourceId`, `result` and `hash`.
- [X] T021 [P] Create `apps/api/src/modules/identity/domain/entities/alcance-auditoria.ts` with `scopeType` `MODULE | PATIENT`, `scopeRef`, `grantedAt` and `revokedAt`.

### Value objects and domain services

- [X] T022 [P] Create `apps/api/src/modules/identity/domain/value-objects/documento-identidad.ts` validating `documentType IN ('DNI','CE','PASAPORTE')` and `^[A-Za-z0-9]{6,20}$`.
- [X] T023 [P] Create `apps/api/src/modules/identity/domain/value-objects/correo.ts` normalizing to lowercase and rejecting invalid emails.
- [X] T024 [P] Create `apps/api/src/modules/identity/domain/value-objects/politica-sesion.ts` with `SESSION_IDLE_TTL_SECONDS=900` and `SESSION_ABSOLUTE_TTL_SECONDS=28800`.
- [X] T025 [P] Create `apps/api/src/modules/identity/domain/value-objects/politica-password.ts` enforcing 12–128 characters and rejecting common passwords with local `zxcvbn` (score ≥ 3).
- [X] T026 Create `apps/api/src/modules/identity/domain/services/matriz-permisos.ts` with the 26 permissions and the fixed 9-role matrix from `data-model.md` §3; `ADMINISTRADOR` has no clinical permissions and `AUDITOR` has only `audit:read:scoped`.
- [X] T027 Create `apps/api/src/modules/identity/domain/services/politica-bloqueo.ts` implementing 5 failed attempts in 15 minutes → 15-minute lock, with counter reset on success.
- [X] T028 Create `apps/api/src/modules/identity/domain/services/politica-representacion.ts` enforcing transitions `PENDIENTE→ACTIVA|RECHAZADA`, `ACTIVA→REVOCADA|VENCIDA`, no self-representation and no chained delegation.
- [X] T029 Create `apps/api/src/modules/identity/domain/services/cadena-auditoria.ts` with deterministic canonical serialization and `SHA-256(canonicalEvent || prevHash)`.

### Ports

- [X] T030 [P] Create `apps/api/src/modules/identity/application/ports/usuario.repository.ts` with `findById`, `findByDocument`, `create`, `updateStatus`, `recordFailedAttempt`, `resetFailedAttempts`, `updatePassword`.
- [X] T031 [P] Create `apps/api/src/modules/identity/application/ports/sesion.repository.ts` with `create`, `findActiveById`, `rotate`, `markStatus`, `listActiveByUser`, `revokeAllByUser`.
- [X] T032 [P] Create `apps/api/src/modules/identity/application/ports/representacion.repository.ts` with `create`, `findById`, `findActive`, `updateStatus`, `listVisible`, `expireDue`.
- [X] T033 [P] Create `apps/api/src/modules/identity/application/ports/auditoria.repository.ts` with `append`, `findVisible`, `findById`, `getLastHash`.
- [X] T034 [P] Create `apps/api/src/modules/identity/application/ports/rol.repository.ts` and `apps/api/src/modules/identity/application/ports/auditor-scope.repository.ts`.
- [X] T035 [P] Create `apps/api/src/modules/identity/application/ports/password-hasher.port.ts` with `hash`, `verify` and `needsRehash`.
- [X] T036 [P] Create `apps/api/src/modules/identity/application/ports/token-service.port.ts` with `signAccess`, `verifyAccess`, `generateRefresh` and `hashRefresh`.
- [X] T037 [P] Create `apps/api/src/modules/identity/application/ports/notificador.port.ts` with `enqueuePasswordReset` and `enqueueSecurityAlert`.
- [X] T038 [P] Create `apps/api/src/modules/identity/application/ports/reloj.port.ts` with `now(): Date` for deterministic tests.
- [X] T039 [P] Create `apps/api/src/modules/identity/application/ports/evidence-storage.port.ts` with `presignPut` and `presignGet` limited to 900 seconds.
- [X] T040 [P] Create `apps/api/src/modules/identity/application/ports/revocation-list.port.ts` with `revokeSession`, `revokeRepresentation` and `isRevoked`.

### Persistence and migrations

- [X] T041 Create `apps/api/src/modules/identity/infrastructure/persistence/schema.ts` with all 14 tables and enums. Must include verbatim: `UNIQUE (document_type, document_number)`, `UNIQUE (email) WHERE email IS NOT NULL`, `UNIQUE (patient_id, representative_user_id) WHERE status = 'ACTIVA'`, `CHECK (size_bytes > 0 AND size_bytes <= 10485760)` and `UNIQUE (auditor_user_id, scope_type, scope_ref) WHERE revoked_at IS NULL`.
- [X] T042 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0001_extensions.sql` enabling `pgcrypto`, `citext` and `vector`.
- [X] T043 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0002_identity_schema.sql` for `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `password_reset_tokens`, `patients`, `representations`, `representation_scopes`, `representation_evidence` and `auditor_scopes`, with all constraints and indexes from `data-model.md`.
- [X] T044 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0003_audit_schema.sql` for `audit_events` with `sequence bigserial UNIQUE`, `prev_hash char(64)`, `hash char(64) UNIQUE` and the four query indexes plus GIN on `metadata`.
- [X] T045 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0004_outbox.sql` for `outbox` with `status IN ('PENDING','PROCESSING','SENT','FAILED')` and the partial index `WHERE status IN ('PENDING','PROCESSING')`.
- [X] T046 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0005_audit_append_only.sql` executing `REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM hhrh_app;` and `GRANT INSERT, SELECT`, plus view `v_audit_visible`.
- [X] T047 Create `apps/api/src/modules/identity/infrastructure/persistence/migrations/0006_seed_roles_permissions.sql` seeding 9 roles, 26 permissions and the fixed `role_permissions` matrix.
- [X] T048 Create `apps/api/src/modules/identity/infrastructure/persistence/seed.ts` idempotent seeder (`ON CONFLICT DO NOTHING`) and `apps/api/src/modules/identity/infrastructure/persistence/bootstrap-admin.ts` reading `BOOTSTRAP_ADMIN_*` env vars.
- [X] T049 Create `apps/api/src/shared/database/drizzle.provider.ts` and `apps/api/src/shared/database/database.module.ts` using `DATABASE_URL` and `DATABASE_ADMIN_URL` only for migrations.

### Shared backend infrastructure

- [X] T050 Create `apps/api/src/shared/config/env.schema.ts` (Zod) and `apps/api/src/shared/config/config.module.ts`; must reject missing `CSRF_SECRET`, `DATABASE_URL` or `JWT_*` values at startup.
- [X] T051 Create `apps/api/src/shared/redis/redis.module.ts` and `apps/api/src/modules/identity/infrastructure/security/revocation-list.redis.ts` with TTL equal to session absolute lifetime.
- [X] T052 Create `apps/api/src/shared/storage/minio.module.ts` and `apps/api/src/modules/identity/infrastructure/storage/minio-evidence.adapter.ts` with 900-second presigned URLs.
- [X] T053 Create `apps/api/src/shared/logging/logger.module.ts` with `nestjs-pino`, `request_id` and redaction of `password`, `passwordHash`, `refreshToken`, `csrfToken` and `authorization`.
- [X] T054 Create `apps/api/src/shared/http/problem-details.filter.ts` emitting RFC 7807 with generic `detail` and stable `code`; must never include stack traces or SQL.
- [X] T055 Create `apps/api/src/shared/http/request-id.middleware.ts` generating/propagating `request_id`.
- [X] T056 Create `apps/api/src/shared/http/security.plugins.ts` registering `@fastify/helmet` (HSTS 1 year, `includeSubDomains`), `@fastify/cookie`, `@fastify/csrf-protection` and `@fastify/rate-limit` with Redis store.
- [X] T057 Create `apps/api/src/modules/identity/presentation/guards/auth.guard.ts` validating `hr_session` JWT, `sessions.status='ACTIVA'`, `absolute_expires_at`, idle timeout and Redis revocation.
- [X] T058 Create `apps/api/src/modules/identity/presentation/guards/roles.guard.ts`, `apps/api/src/modules/identity/presentation/decorators/require-permission.decorator.ts` and `apps/api/src/modules/identity/presentation/decorators/current-user.decorator.ts`; deny by default.
- [X] T059 Create `apps/api/src/modules/identity/presentation/guards/object-owner.guard.ts` resolving access as `SELF`, `REPRESENTED` (active representation + scope) or `ASSIGNED`.
- [X] T060 Create `apps/api/src/modules/identity/infrastructure/persistence/auditoria.drizzle-repository.ts` with append inside a transaction using `SELECT ... FOR UPDATE` on the last sequence and `findVisible` filtered by `auditor_scopes`.
- [X] T061 Create `apps/api/src/modules/identity/infrastructure/audit/audit.service.ts` exposing `append(event)` and `query(filters)`; every call records `usuario_id`, `timestamp` UTC and `ip_origen`.
- [X] T062 Create `apps/api/src/modules/identity/infrastructure/messaging/outbox.repository.ts` and `apps/api/src/modules/identity/infrastructure/messaging/outbox.worker.ts` using `FOR UPDATE SKIP LOCKED`, exponential retries (1 m, 5 m, 15 m, 1 h, 6 h) and `FAILED` after 5 attempts.

### Shared frontend infrastructure

- [X] T063 Create `apps/web/src/shared/styles/tokens.css` with institutional blue/green palette, typography scale, spacing, focus ring (`:focus-visible`) and reduced-motion media query; no external UI framework.
- [X] T064 Create `apps/web/src/app/providers.tsx`, `apps/web/src/app/router.tsx`, `apps/web/src/shared/lib/query-client.ts` and `apps/web/src/shared/lib/http-client.ts`; `fetch` must use `credentials: 'include'`, `X-CSRF-Token`, `AbortSignal` and RFC 7807 parsing.
- [X] T065 [P] Create form primitives `apps/web/src/shared/ui/button.tsx`, `input.tsx`, `field.tsx` and `dialog.tsx` using Radix UI Primitives + Motion, with keyboard and ARIA support.
- [X] T066 [P] Create data primitives `apps/web/src/shared/ui/toast.tsx`, `table.tsx`, `pagination.tsx`, `skeleton.tsx` and `empty-state.tsx`.
- [X] T067 Create `packages/contracts/src/index.ts` re-exporting `common.schemas.ts`, `auth.schemas.ts`, `users.schemas.ts`, `representations.schemas.ts` and `audit.schemas.ts`; copy the approved schemas from `specs/001-autenticacion-y-rbac/contracts/auth.schemas.ts` without adding `any`.
- [X] T068 Create `packages/contracts/scripts/generate-openapi.ts` using `@asteasolutions/zod-to-openapi`, and scripts `openapi:generate`, `openapi:check` and `openapi:lint` in `packages/contracts/package.json`.
- [X] T069 Create `apps/web/src/shared/ui/forbidden-page.tsx`, `apps/web/src/shared/ui/not-found-page.tsx` and `apps/web/src/shared/ui/error-boundary.tsx`.

**Checkpoint**: Dominio puro compila sin dependencias prohibidas; migraciones corren; API responde `/health`; UI base renderiza con tokens.

---

## Phase 3: User Story 1 — Inicio y cierre de sesión seguro (Priority: P1) MVP

**Goal**: Autenticar con cookies seguras, expirar sesiones, bloquear cuentas y recuperar contraseña.
**Independent Test**: Crear una cuenta activa, iniciar/cerrar sesión, verificar expiración, bloqueo y recuperación; comprobar que `localStorage` y `sessionStorage` están vacíos.

### Tests for User Story 1

> Escribir primero y verificar que fallan.

- [X] T070 [P] [US1] Unit test `apps/api/test/unit/domain/politica-password.spec.ts`: 11 chars rejected, 12 accepted, common password rejected, 129 rejected.
- [X] T071 [P] [US1] Unit test `apps/api/test/unit/domain/politica-sesion.spec.ts`: idle expiry at 15 min and absolute expiry at 8 h.
- [X] T072 [P] [US1] Unit test `apps/api/test/unit/domain/politica-bloqueo.spec.ts`: 4 failures do not lock, 5 failures lock 15 min, success resets counter.
- [X] T073 [P] [US1] Integration test `apps/api/test/integration/auth-login.spec.ts`: success, generic 401, disabled account 401, 5 failures → 423, audit `LOGIN_SUCCESS`/`LOGIN_FAILED`/`LOGIN_BLOCKED`.
- [X] T074 [P] [US1] Integration test `apps/api/test/integration/auth-session.spec.ts`: logout invalidates server session, refresh rotation, reuse detection revokes session, idle and absolute expiry.
- [X] T075 [P] [US1] Integration test `apps/api/test/integration/auth-password-reset.spec.ts`: generic 202 for existing and non-existing accounts, single-use token, 30-minute expiry, all sessions revoked.
- [X] T076 [P] [US1] Contract test `packages/contracts/src/__tests__/auth.schemas.spec.ts` validating login, forgot, reset and change-password payloads against `auth.schemas.ts`.
- [X] T077 [P] [US1] E2E test `apps/web/e2e/login.spec.ts`: login by keyboard, session cookie present, `localStorage`/`sessionStorage` empty and zero `axe` violations.

### Implementation for User Story 1

- [X] T078 [US1] Implement `apps/api/src/modules/identity/infrastructure/security/argon2-password-hasher.ts` with Argon2id (`memoryCost=65536`, `timeCost=3`, `parallelism=1`).
- [X] T079 [US1] Implement `apps/api/src/modules/identity/infrastructure/security/jose-token-service.ts` with access TTL 900 s, refresh TTL 28800 s, `jti`, `session_id` and `roles`.
- [X] T080 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/usuario.drizzle-repository.ts`.
- [X] T081 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/sesion.drizzle-repository.ts` including `rotate` and `revokeAllByUser`.
- [X] T082 [US1] Implement `apps/api/src/modules/identity/infrastructure/persistence/password-reset.drizzle-repository.ts` with unique partial index on active token.
- [X] T083 [US1] Implement `apps/api/src/modules/identity/application/use-cases/autenticar-usuario.usecase.ts`: lock check, Argon2id verify, rotate session identifier, audit result, generic error.
- [X] T084 [US1] Implement `apps/api/src/modules/identity/application/use-cases/cerrar-sesion.usecase.ts` setting `sessions.status='CERRADA'` and adding `session_id` to Redis revocation.
- [X] T085 [US1] Implement `apps/api/src/modules/identity/application/use-cases/renovar-sesion.usecase.ts` with refresh rotation and `SESSION_REUSE_DETECTED` on hash mismatch.
- [X] T086 [US1] Implement `apps/api/src/modules/identity/application/use-cases/recuperar-password.usecase.ts`: 32-byte token, SHA-256 at rest, 30-minute TTL, generic response and `outbox` enqueue.
- [X] T087 [US1] Implement `apps/api/src/modules/identity/application/use-cases/restablecer-password.usecase.ts`: single use, `410` when used/expired, revoke all sessions.
- [X] T088 [US1] Implement `apps/api/src/modules/identity/application/use-cases/cambiar-password.usecase.ts` revoking every session except the current one.
- [X] T089 [US1] Implement `apps/api/src/modules/identity/presentation/cookies/session-cookies.ts` with `HttpOnly; SameSite=Strict; Secure; Path=/`, `hr_session` 900 s and `hr_refresh` 28800 s on `/api/v1/auth`.
- [X] T090 [US1] Implement `apps/api/src/modules/identity/presentation/controllers/auth.controller.ts` for `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh`, `GET /auth/me`, `GET /auth/csrf`, `POST /auth/password/forgot`, `POST /auth/password/reset` and `POST /auth/password/change`.
- [X] T091 [US1] Implement `apps/api/src/modules/identity/presentation/controllers/sessions.controller.ts` for `GET /auth/sessions` and `DELETE /auth/sessions/{sessionId}`.
- [X] T092 [US1] Implement `apps/api/src/modules/identity/presentation/presenters/me.presenter.ts` resolving permissions from `matriz-permisos.ts` and never returning hashes.
- [X] T093 [US1] Wire CSRF issuance and validation in `apps/api/src/shared/http/security.plugins.ts` using constant-time comparison.
- [X] T094 [US1] Wire rate limiting per IP and per account in `apps/api/src/modules/identity/presentation/controllers/auth.controller.ts` (5 attempts/15 min per account).
- [X] T095 [US1] Wire audit events `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, `LOGOUT`, `SESSION_EXPIRED`, `SESSION_REVOKED`, `SESSION_REUSE_DETECTED`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET_COMPLETED` and `PASSWORD_CHANGED` through `audit.service.ts`.
- [X] T096 [US1] Implement `apps/web/src/features/auth/api/auth.api.ts` using contract types and `http-client.ts`.
- [X] T097 [US1] Implement `apps/web/src/features/auth/hooks/use-csrf.ts` fetching `GET /auth/csrf` and keeping the token only in memory.
- [X] T098 [US1] Implement `apps/web/src/features/auth/hooks/use-session.ts` with TanStack Query, `AbortSignal` and no persistence.
- [X] T099 [US1] Implement `apps/web/src/features/auth/hooks/use-login.ts` and `apps/web/src/features/auth/hooks/use-logout.ts`.
- [X] T100 [US1] Implement `apps/web/src/features/auth/pages/login-page.tsx` and `apps/web/src/features/auth/components/login-form.tsx` with semantic HTML, error summary and focus management.
- [X] T101 [US1] Implement `apps/web/src/features/auth/pages/forgot-password-page.tsx` with generic success message.
- [X] T102 [US1] Implement `apps/web/src/features/auth/pages/reset-password-page.tsx` reading the token from the URL fragment and clearing it after use.
- [X] T103 [US1] Implement `apps/web/src/features/auth/pages/change-password-page.tsx` warning that other sessions will be closed.
- [X] T104 [US1] Implement `apps/web/src/features/auth/pages/sessions-page.tsx` listing IP, user agent, last activity and current session, with revoke action.
- [X] T105 [US1] Implement `apps/web/src/features/auth/components/protected-route.tsx` redirecting unauthenticated users and handling `AUTH_SESSION_EXPIRED`.
- [ ] T106 [US1] Run `pnpm --filter @hhrh/api test -- auth` and `pnpm --filter @hhrh/web test:e2e -- login`; fix failures until green.
  **Nota de cierre parcial.** Las pruebas de integración de autenticación con Docker quedan registradas como deuda técnica. T106 permanece abierta hasta ejecutar esas pruebas y la prueba de login de extremo a extremo y registrar sus resultados.

**Checkpoint**: US1 funciona sola: solo usuarios autorizados entran, las sesiones expiran y se revocan, y no hay tokens en almacenamiento web.

---

## Phase 4: User Story 2 — Control de acceso por rol y por recurso (Priority: P1)

**Goal**: Denegar por defecto, validar los 9 roles fijos y asegurar que ningún paciente acceda a datos ajenos.

### Tasks: User Story 2

- [x] T107 [P] [US2] Crear prueba unitaria de la matriz fija que valide los permisos correspondientes a cada uno de los 9 roles en `apps/api/test/unit/domain/matriz-permisos.spec.ts`.
- [x] T108 [P] [US2] Crear prueba unitaria de la política de acceso que valide si el usuario es el paciente titular o su apoderado en `apps/api/test/unit/domain/politica-acceso-paciente.spec.ts`.
- [x] T109 [P] [US2] Crear prueba de integración verificando que un paciente reciba 404 genérico al intentar consultar datos de otro paciente en `apps/api/test/integration/authorization.spec.ts`.
- [x] T110 [US2] Implementar consulta de roles y estado del usuario en `apps/api/src/modules/identity/infrastructure/persistence/rol.drizzle-repository.ts`.
- [x] T111 [US2] Implementar caso de uso que evalúe si el usuario tiene autorización para operar sobre el recurso en `apps/api/src/modules/identity/application/use-cases/autorizar-acceso.usecase.ts`.
- [x] T112 [US2] Completar RolesGuard en NestJS para denegar peticiones si el usuario no tiene el rol requerido en `apps/api/src/modules/identity/presentation/guards/roles.guard.ts`.
- [x] T113 [US2] Completar ObjectOwnerGuard en NestJS para filtrar consultas clínicas por titularidad en SQL en `apps/api/src/modules/identity/presentation/guards/object-owner.guard.ts`.
- [x] T114 [US2] Implementar hook usePermissions y componente RequirePermission en React para ocultar y proteger vistas según el rol en `apps/web/src/features/auth/hooks/use-permissions.ts`.
- [x] T115 [US2] Ejecutar pruebas de autorización asegurando que la suite pase en verde mediante `pnpm --filter @hhrh/api test -- authorization`.

**Checkpoint**: US1 y US2 completas; ningún usuario sin rol autorizado o sin titularidad accede a recursos protegidos.

---

## Phase 5: User Story 3 — Representación autorizada de pacientes (Priority: P2)

**Goal**: Registrar, verificar y revocar vínculos de representación en PostgreSQL sin intermediación innecesaria de almacenamiento externo.
**Independent Test**: Crear paciente y representante, vincular y verificar acceso clínico compartido, revocar y comprobar denegación inmediata.

- [x] T116 [US3] Crear entidad y repositorio Drizzle para vínculos de representación de pacientes en `apps/api/src/modules/identity/infrastructure/persistence/representacion.drizzle-repository.ts`.
- [x] T117 [US3] Implementar caso de uso para otorgar y revocar representación autorizada verificando vigencia y prohibiendo delegación en cadena en `apps/api/src/modules/identity/application/use-cases/gestionar-representacion.usecase.ts`.
- [x] T118 [US3] Crear endpoints REST para consultar, registrar y revocar representaciones en `apps/api/src/modules/identity/presentation/controllers/representations.controller.ts`.
- [x] T119 [US3] Diseñar componente accesible en React con diseño nativo para consultar y gestionar representados en `apps/web/src/features/representations/pages/representations-page.tsx`.
- [x] T120 [US3] Ejecutar pruebas unitarias y de integración para validar alta, revocación y bloqueo de delegación en cadena mediante `pnpm --filter @hhrh/api test -- representation`.

**Checkpoint**: US3 completa; representación activa y revocación inmediata operativas sobre PostgreSQL.

---

## Phase 6: User Story 4 — Auditoría inmutable de accesos clínicos (Priority: P2)

**Goal**: Registrar eventos clínicos y de seguridad de forma inmutable append-only en PostgreSQL y permitir su consulta filtrada a auditores autorizados.
**Independent Test**: Ejecutar acciones sensibles, consultar con cuenta de auditor y verificar que SQL rechaza modificaciones o eliminaciones.

- [x] T121 [US4] Completar servicio y repositorio de auditoría inmutable append-only en PostgreSQL sin permitir modificaciones ni borrados en `apps/api/src/modules/identity/infrastructure/audit/audit.service.ts`.
- [x] T122 [US4] Implementar caso de uso y controlador con filtros paginados de eventos de auditoría exclusivo para el rol Auditor en `apps/api/src/modules/identity/presentation/controllers/audit.controller.ts`.
- [x] T123 [US4] Diseñar vista de consulta de auditoría con filtros por fecha, usuario y acción en React en `apps/web/src/features/audit/pages/audit-events-page.tsx`.
- [x] T124 [US4] Ejecutar pruebas de auditoría garantizando inserción append-only y consulta paginada mediante `pnpm --filter @hhrh/api test -- audit`.

**Checkpoint**: US4 completa; auditoría inmutable en PostgreSQL verificada sin posibilidad de alteración o borrado.

---

## Phase 7: User Story 5 — Inicialización y gobierno de cuentas y roles (Priority: P3)

**Goal**: Permitir al Administrador crear, activar, suspender y gobernar cuentas y roles predefinidos, protegiendo al último administrador activo e invalidando sesiones ante suspensión (FR-028 a FR-030).
**Independent Test**: Crear cuenta con rol permitido, intentar retirar rol al último administrador activo (denegación), suspender cuenta y verificar revocación inmediata de sesiones en BD y Redis.

- [x] T125 [US5] Implementar `CrearUsuarioUseCase` con validación de no duplicidad de documento/correo y asignación de roles iniciales en `apps/api/src/modules/identity/application/use-cases/crear-usuario.usecase.ts`.
- [x] T126 [US5] Implementar `AsignarRolesUseCase` con protección estricta del último administrador activo (`countActiveAdmins <= 1`) en `apps/api/src/modules/identity/application/use-cases/asignar-roles.usecase.ts`.
- [x] T127 [US5] Implementar `ActualizarUsuarioUseCase` e invalidación inmediata de sesiones en BD y Redis ante suspensión en `apps/api/src/modules/identity/application/use-cases/actualizar-usuario.usecase.ts`.
- [x] T128 [US5] Implementar `UsersController` con endpoints REST `/users`, asignación de roles y revocación de sesiones en `apps/api/src/modules/identity/presentation/controllers/users.controller.ts`.
- [x] T129 [US5] Crear y ejecutar pruebas unitarias completas de gobierno de cuentas en `apps/api/test/unit/application/gestion-usuarios-us5.spec.ts`.

---

## Phase 8: Cierre y Verificación Integral (Gate 4)

**Goal**: Verificar calidad, tipado estricto, cobertura y límites arquitectónicos de la Feature 001.
**Independent Test**: Compilación global, cobertura de pruebas y análisis de dependencias sin violaciones.

- [x] T130 Validar la suite completa de pruebas, verificación de tipos y arquitectura de dependencias sin violaciones ejecutando `pnpm test && pnpm typecheck && pnpm depcruise`.
- [x] T131 [P] Corregir registro y exportación de AUDITORIA_SERVICE y AuditService en IdentityModule preservando singleton y compatibilidad de consumidores (Hallazgo A03).

**Checkpoint**: Feature 001 terminada con éxito y lista para transición a Feature 002 (Reserva de Citas).

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sin dependencias; completado [X].
- **Foundational (Phase 2)**: completado [X].
- **US1 (Phase 3)**: completado [X] (Checkpoint T106 pendiente de validación con Docker activo).
- **US2 (Phase 4 - T107 a T115)**: depende de US1; autoriza por roles y titularidad de recursos.
- **US3 (Phase 5 - T116 a T120)**: depende de US2; extiende la autorización a representantes legales.
- **US4 (Phase 6 - T121 a T124)**: depende de US1 y US2; consulta eventos inmutables de auditoría.
- **Cierre (Phase 7 - T125)**: depende de todas las historias implementadas.

### Critical Path

`T106 → T107 → T110 → T112 → T113 → T115 → T116 → T117 → T118 → T120 → T121 → T122 → T124 → T125`

---

## Traceability to the Specification

| Phase | Requirements covered | Tasks |
| :--- | :--- | :--- |
| Setup (Phase 1) | C-001, C-009; tooling for Regla 7 and Gate 4 | T001–T014 |
| Foundational (Phase 2) | FR-002, FR-009, FR-010, FR-023, FR-024, FR-031; C-002, C-003, C-004 | T015–T069 |
| US1 (Phase 3) | FR-001…FR-008, FR-013; C-001, C-002, C-006, C-007, C-009 | T070–T106 |
| US2 (Phase 4) | FR-009…FR-014; C-003, C-005, C-010 | T107–T115 |
| US3 (Phase 5) | FR-015…FR-021; SC-003, SC-012 | T116–T120 |
| US4 (Phase 6) | FR-022…FR-027; C-004, C-010 | T121–T124 |
| Cierre (Phase 7) | SC-001, SC-004…SC-010, SC-013; Gate 4 | T125 |

---

## Ajuste del prototipo frontend acordado el 17 de noviembre de 2026

- [x] F001-UI-01 Implementar cuentas ficticias con código institucional y contraseña de prueba, entrada directa a su área, identidad visible, error de credenciales y cierre de sesión, conforme a la aclaración de spec.md.
- [x] F001-UI-02 Comprobar los cinco accesos, rechazo de credenciales incorrectas y regreso al login al recargar una vista del personal.

## Portada institucional acordada el 17 de noviembre de 2026

- [ ] F001-UI-03 Verificar y registrar las fuentes institucionales de trayectoria, fecha de fundación, servicios e imágenes para la portada P00.
- [ ] F001-UI-04 Implementar la portada pública P00 con presentación, trayectoria y servicios verificados, acceso a P01 y regreso desde el login, según su ficha en el catálogo.
- [ ] F001-UI-05 Comprobar el recorrido portada → login → área autorizada y la navegación de presentación en escritorio y móvil.
- [ ] F001-UI-06 Verificar y documentar la URL del Libro de Reclamaciones oficial del hospital, incorporar el enlace público al pie de P00 y comprobar su destino y accesibilidad en escritorio, móvil y teclado.
- [ ] F001-UI-07 Integrar la maqueta de Stitch en el prototipo React, conectar portada y login y comprobar sus animaciones, movimiento reducido y presentación móvil según la ficha P00, manteniendo identificados los contenidos y enlaces pendientes.

## Notes

- Cada tarea pendiente está redactada estrictamente en exactamente 1 frase ejecutable y directa.
- Cada tarea debe dejar el repositorio compilando.
- No se permite `any`, `@ts-ignore` ni `eslint-disable` de `no-explicit-any`.
- No se implementa nada fuera de estas tareas (Regla 1).
- Las pruebas deben fallar antes de implementar.
- No se hace commit sin autorización explícita del Director de Proyecto.
- Cobertura mínima: 80% en `domain/`, 70% global.


## Correcciones de auditoría — 2026-11-20

- [X] COR-01: Rechazar vigencia incompleta/inválida en representacion.ts y exigir intervalo explícito al activar; añadir regresiones de permisos y actualizar trazabilidad.

## Correcciones de identidad — 2026-11-26 (verificación independiente focalizada realizada)

### Decisión del Director — primer acceso por correo (2026-11-26)

- [X] COR-ID-E2E: Verificar en Chromium el correo real, establecer contraseña, iniciar sesión por teclado, cookies y ausencia de secretos persistidos, contra API y base de pruebas. Ejecución con `IDENTITY_BROWSER_TESTS=1`, 1 E2E aprobado dentro del caso B; véase §8 del informe.
- [X] COR-ID-OUTBOX: Eliminar tokens de recuperación del Outbox tras envío o fallo definitivo, purgar caducados y evitar su registro en errores; verificar conservación durante reintentos válidos. Eliminación SENT/FAILED, limpieza en claimBatch a los 30 minutos y rechazo de caducados antes de SMTP; requiere worker operativo, no acredita cifrado en reposo.
- [X] COR-ID-CONTRACT: Alinear la descripción de creación de representación con US3/FR-016 (titular adulto o filiación suficiente activa; derivación a Admisión pendiente), sin conceder permisos nuevos. OpenAPI canónico/ejecutable sincronizados; reglas de dominio sin cambios.

Jhony aprobó expresamente el correo para el primer acceso del personal. No modifica el procedimiento de pacientes en ventanilla. La aprobación resuelve la elección de canal; las verificaciones restantes se conservan.

- [X] COR-ID-B-LINK: Enviar desde Outbox un enlace a `/reset-password#token=...` sobre el origen web configurado, sin contraseña en el correo; verificar su destino y documentar el resultado (US5.5, alternativa A ratificada). Integración de identidad: 4/4 aprobadas; el caso B valida correo real en MailHog, ruta, origen, fragmento, caducidad y uso único. Comprobación completa en navegador pendiente.

Correcciones de implementación; no modifican requisitos ni contratos. Evidencia: `documentacion_HRH/06-metodologia-sdd/verificacion-identidad-001-2026-11-26.md`.

Codex completó la revisión documental y ejecutó 261 pruebas unitarias y los 4 casos de integración de identidad, todos aprobados (véase §6 del informe). Posteriormente Jhony ratificó correo y se corrigió/verificó el enlace (§7). A/C/D se aceptan en el alcance probado. No se cierra la Feature 001 ni se vuelven a acreditar aquí las 95 integraciones globales reportadas por el implementador.

- [X] COR-ID-A: Proteger atómicamente al último administrador activo (FR-029, `data-model.md` §2.5) con `IdentityUnitOfWork`, `SELECT … FOR UPDATE` y auditoría en la misma transacción; verificado con concurrencia real en `identity-governance-and-representations.spec.ts` (§1.1, §1.2).
- [X] COR-ID-B: Acceso inicial backend de cuentas creadas por administración: alta `INACTIVO`, activación con correo y token de un solo uso por Outbox. Canal ratificado por Jhony el 2026-11-26; enlace corregido y verificado en COR-ID-B-LINK. No incluye cierre de frontend, infraestructura institucional ni protección/retención del payload Outbox pendiente de auditoría.
- [X] COR-ID-C: Persistir y auditar `verification_reference`, origen, `rejected_by` y transiciones de representación (migración `0013`); Admisión solo activa mediante aprobación con constancia (verificado §3).
- [X] COR-ID-D: Retirar atribuciones ficticias a RENIEC/actas en `ValidadorFiliacionAdapter` y bloquear permisos basados en simulaciones en producción (verificado unitario e integración §3).
