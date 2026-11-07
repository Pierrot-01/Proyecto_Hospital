# Implementation Plan: Autenticación, Autorización por Roles y Representación de Pacientes

**Branch**: `001-autenticacion-y-rbac` | **Date**: 2026-11-07 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/001-autenticacion-y-rbac/spec.md`

**Note**: Este plan se genera con `/speckit.plan`. La implementación no comienza hasta que la
Compuerta 2 esté firmada por Antigravity.

## Summary

Implementar el módulo de **Identidad y Acceso** del Hospital Regional Docente de Las Mercedes:
autenticación con sesión segura en cookie `HttpOnly`, control de acceso por rol y por objeto,
representación autorizada de pacientes con evidencia en MinIO, auditoría inmutable con cadena de
hash y administración de cuentas, roles y permisos.

El enfoque técnico respeta la Constitución v1.1.0: dominio en TypeScript puro, contratos
OpenAPI 3.0 + Zod compartidos, NestJS con Fastify, PostgreSQL 16 + Drizzle, Redis 7 para
bloqueos y rate limiting, MinIO para evidencia documental y Transactional Outbox para correos de
recuperación y alertas.

## Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.

**Primary Dependencies**:
- Backend: NestJS (Fastify adapter), `@fastify/cookie`, `@fastify/helmet`, `@fastify/csrf-protection`,
  `@fastify/rate-limit`, `nestjs-zod`, `drizzle-orm`, `drizzle-kit`, `argon2`, `jose`, `ioredis`,
  `minio`, `nodemailer`, `nestjs-pino`, `@nestjs/terminus`.
- Frontend: React 19, Vite, React Router, Radix UI Primitives, Motion, TanStack Query v5, Zod,
  React Hook Form.
- Contratos: Zod y `@asteasolutions/zod-to-openapi` (generación del OpenAPI 3.0 desde los esquemas).
- Monorepo: pnpm workspaces.

**Storage**: PostgreSQL 16 + `pgvector` (datos relacionales y auditoría); Redis 7 (rate limiting,
bloqueo de cuenta y lista de revocación de sesiones); MinIO S3 (evidencia documental de
representación, PDF/imagen, con URLs prefirmadas de 15 minutos).

**Testing**: Vitest para dominio, aplicación e integración; Supertest/`light-my-request` para API;
Playwright + `axe-core` para E2E y accesibilidad WCAG 2.2 AA; `dependency-cruiser` para límites de
capas; ESLint con `@typescript-eslint/no-explicit-any`.

**Target Platform**: Aplicación web accesible desde navegadores modernos; contenedores Linux en
producción; desarrollo local en Windows con Docker Desktop.

**Project Type**: Monorepo web (backend + frontend + paquete de contratos compartidos).

**Performance Goals**: p95 ≤ 300 ms en endpoints de autenticación y autorización bajo carga de
200 usuarios concurrentes; soporte objetivo de 1,000 usuarios concurrentes sin degradación
significativa (alineado con EQ-02).

**Constraints**: WCAG 2.2 AA; HTTPS estricto + HSTS; cookies `HttpOnly; SameSite=Strict; Secure`;
prohibido `any`; dominio sin decoradores; auditoría append-only; sesión de 15 min de inactividad y
8 h absolutas; retención de auditoría ≥ 5 años; prohibido `localStorage`/`sessionStorage` para
tokens; binarios solo en MinIO; correos fuera de la transacción principal (Outbox).

**Scale/Scope**: 9 roles, 5 historias de usuario, 31 requisitos funcionales, 32 operaciones HTTP,
1 hospital, ~100 eventos de auditoría por usuario/día como orden de magnitud.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Principio / Regla | Cómo lo cumple este plan | Estado |
| :--- | :--- | :--- |
| **I. Integridad clínica y privacidad** | La autenticación y la autorización por objeto protegen el acceso a datos clínicos; toda operación sensible se audita. | PASS |
| **II. Dominio sagrado (TS puro)** | `apps/api/src/modules/identity/domain/` contiene entidades, value objects, puertos y políticas sin importar NestJS, Fastify ni Drizzle. `dependency-cruiser` bloquea imports prohibidos. | PASS |
| **III. Contract-First y type safety** | `packages/contracts` define esquemas Zod y el OpenAPI 3.0 antes de implementar; backend y frontend consumen los mismos tipos. Prohibido `any`. | PASS |
| **IV. Diseño de autor y accesibilidad** | Pantallas de login, recuperación y administración con tokens CSS institucionales, Radix UI headless y Motion; pruebas Playwright + axe. | PASS |
| **V. Integridad transaccional** | Rotación de refresh token, revocación de sesiones y bloqueo de cuenta usan transacciones y operaciones atómicas en PostgreSQL/Redis. No hay cupos en esta feature. | PASS |
| **Regla 1. Cero vibe coding** | Este plan deriva del `spec.md` aprobado; `tasks.md` se generará después y ninguna tarea se ejecutará sin estar listada. | PASS |
| **Regla 2. Cero plantillas genéricas** | UI construida con tokens CSS propios + Radix UI + Motion; sin Bootstrap, Material UI ni Tailwind UI. | PASS |
| **Regla 3. Dominio TS puro** | Ver Principio II. | PASS |
| **Regla 4. Cero doble reserva** | No aplica a esta feature (no hay cupos). No se introduce lógica de reservas. | N/A |
| **Regla 5. WCAG 2.2 AA** | Formularios con HTML semántico, foco atrapado en modales, navegación por teclado y pruebas de accesibilidad. | PASS |
| **Regla 6. Binarios fuera de la BD** | La evidencia de representación (PDF/imagen) se almacena en MinIO; la BD solo guarda `object_key`, MIME y hash. URLs prefirmadas de 15 min. | PASS |
| **Regla 7. End-to-End Type Safety** | Zod + OpenAPI 3.0 compartidos; `no-explicit-any: error`; `z.infer` en frontend y backend. | PASS |
| **Regla 8. Sin fugas de memoria** | TanStack Query con `AbortSignal`, reintentos exponenciales y estados *skeleton* en todas las consultas. | PASS |
| **Regla 9. Privacidad Ley N° 29733** | Cookies `HttpOnly; SameSite=Strict; Secure`; prohibido `localStorage`/`sessionStorage`; HTTPS/HSTS; auditoría con `usuario_id`, `timestamp` UTC e `ip_origen`. | PASS |
| **Regla 10. Resiliencia con Outbox** | Los correos de recuperación y alertas se persisten en `outbox` y se envían con un worker; una falla SMTP no bloquea el login ni la recuperación. | PASS |
| **Compuerta 1. Clarify** | 2 preguntas resueltas e integradas; 0 marcadores `[NEEDS CLARIFICATION]`. | PASS |
| **Compuerta 2. Plan Review** | Aprobado explícitamente por Antigravity (2026-11-07). | **PASS** |
| **Compuerta 3. Task Atomicity** | Se generará `tasks.md` con rutas exactas después de la firma. | PENDIENTE |
| **Compuerta 4. Test & Verify** | Vitest + Playwright + axe; cobertura mínima 80% en `domain/`; pruebas de teclado. | PASS |

**Resultado**: no hay violaciones que justificar. `Complexity Tracking` queda vacío.

## Project Structure

### Documentation (this feature)

```text
specs/001-autenticacion-y-rbac/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── auth-api.openapi.yaml
│   ├── auth.schemas.ts
│   └── README.md
└── tasks.md              # Generado por /speckit.tasks (no por este comando)
```

### Source Code (repository root)

```text
apps/
├── api/                                  # NestJS + Fastify
│   ├── src/
│   │   ├── modules/
│   │   │   └── identity/
│   │   │       ├── domain/               # TypeScript puro, sin decoradores
│   │   │       │   ├── entities/
│   │   │       │   │   ├── usuario.ts
│   │   │       │   │   ├── rol.ts
│   │   │       │   │   ├── permiso.ts
│   │   │       │   │   ├── sesion.ts
│   │   │       │   │   └── representacion.ts
│   │   │       │   ├── value-objects/
│   │   │       │   │   ├── documento-identidad.ts
│   │   │       │   │   ├── correo.ts
│   │   │       │   │   └── politica-sesion.ts
│   │   │       │   ├── repositories/     # Puertos
│   │   │       │   │   ├── usuario.repository.ts
│   │   │       │   │   ├── sesion.repository.ts
│   │   │       │   │   ├── representacion.repository.ts
│   │   │       │   │   └── auditoria.repository.ts
│   │   │       │   └── services/
│   │   │       │       ├── matriz-permisos.ts
│   │   │       │       └── politica-bloqueo.ts
│   │   │       ├── application/
│   │   │       │   ├── use-cases/
│   │   │       │   │   ├── autenticar-usuario.usecase.ts
│   │   │       │   │   ├── cerrar-sesion.usecase.ts
│   │   │       │   │   ├── renovar-sesion.usecase.ts
│   │   │       │   │   ├── recuperar-password.usecase.ts
│   │   │       │   │   ├── restablecer-password.usecase.ts
│   │   │       │   │   ├── autorizar-acceso.usecase.ts
│   │   │       │   │   ├── solicitar-representacion.usecase.ts
│   │   │       │   │   ├── aprobar-representacion.usecase.ts
│   │   │       │   │   ├── revocar-representacion.usecase.ts
│   │   │       │   │   ├── consultar-auditoria.usecase.ts
│   │   │       │   │   └── administrar-cuentas.usecase.ts
│   │   │       │   └── ports/
│   │   │       │       ├── password-hasher.port.ts
│   │   │       │       ├── token-service.port.ts
│   │   │       │       ├── notificador.port.ts
│   │   │       │       └── reloj.port.ts
│   │   │       ├── infrastructure/
│   │   │       │   ├── persistence/
│   │   │       │   │   ├── schema.ts
│   │   │       │   │   ├── usuario.drizzle-repository.ts
│   │   │       │   │   ├── sesion.drizzle-repository.ts
│   │   │       │   │   ├── representacion.drizzle-repository.ts
│   │   │       │   │   └── auditoria.drizzle-repository.ts
│   │   │       │   ├── security/
│   │   │       │   │   ├── argon2-password-hasher.ts
│   │   │       │   │   └── jose-token-service.ts
│   │   │       │   ├── audit/
│   │   │       │   │   └── hash-chain-auditoria.ts
│   │   │       │   ├── messaging/
│   │   │       │   │   ├── outbox.repository.ts
│   │   │       │   │   └── outbox.worker.ts
│   │   │       │   └── storage/
│   │   │       │       └── minio-evidence.adapter.ts
│   │   │       └── presentation/
│   │   │           ├── controllers/
│   │   │           │   ├── auth.controller.ts
│   │   │           │   ├── users.controller.ts
│   │   │           │   ├── representations.controller.ts
│   │   │           │   └── audit.controller.ts
│   │   │           ├── guards/
│   │   │           │   ├── auth.guard.ts
│   │   │           │   ├── roles.guard.ts
│   │   │           │   └── object-owner.guard.ts
│   │   │           └── filters/
│   │   │               └── http-exception.filter.ts
│   │   ├── shared/
│   │   └── main.ts
│   └── test/
│       ├── unit/
│       ├── integration/
│       └── e2e/
├── web/                                  # React 19 + Vite
│   ├── src/
│   │   ├── app/
│   │   │   ├── router.tsx
│   │   │   └── providers.tsx
│   │   ├── features/
│   │   │   ├── auth/
│   │   │   │   ├── pages/
│   │   │   │   ├── components/
│   │   │   │   ├── hooks/
│   │   │   │   └── api/
│   │   │   ├── users/
│   │   │   ├── representations/
│   │   │   └── audit/
│   │   └── shared/
│   │       ├── ui/
│   │       ├── styles/tokens.css
│   │       └── lib/
│   │           ├── http-client.ts
│   │           └── query-client.ts
│   └── e2e/
packages/
├── contracts/                            # Zod + OpenAPI 3.0 compartidos
│   ├── src/
│   │   ├── common.schemas.ts
│   │   ├── auth.schemas.ts
│   │   ├── users.schemas.ts
│   │   ├── representations.schemas.ts
│   │   ├── audit.schemas.ts
│   │   └── index.ts
│   └── openapi/auth-api.openapi.yaml
└── config/
    ├── eslint/
    └── tsconfig/
infra/
├── docker-compose.yml                    # PostgreSQL 16 + Redis 7 + MinIO
├── postgres/init.sql
└── minio/
```

**Structure Decision**: monorepo con `apps/api` (NestJS + Fastify, Clean Architecture por módulo),
`apps/web` (React 19 + Vite) y `packages/contracts` (Zod + OpenAPI). El dominio de identidad vive
en `apps/api/src/modules/identity/domain/` y no importa frameworks ni ORM. La infraestructura
(`infra/`) levanta PostgreSQL, Redis y MinIO para desarrollo y pruebas.

## Phase 0: Outline & Research

**Output**: [`research.md`](./research.md)

Decisiones principales:

1. **Sesión**: JWT de acceso de 15 minutos + refresh token rotativo de 8 horas, ambos en cookies
   `HttpOnly; SameSite=Strict; Secure`; registro de sesión en PostgreSQL y lista de revocación en
   Redis. Sin tokens en `localStorage`/`sessionStorage`.
2. **Hash de contraseñas**: Argon2id con parámetros OWASP; política de 12 caracteres y rechazo de
   contraseñas comunes con `zxcvbn` local.
3. **RBAC**: matriz fija Rol–Permiso en el dominio; guard de roles + autorización por objeto;
   administrador solo asigna/retira roles.
4. **Auditoría**: tabla append-only con cadena de hash SHA-256 (`prev_hash`/`hash`), rol de BD sin
   `UPDATE`/`DELETE`, consultas filtradas por alcance del auditor.
5. **Evidencia de representación**: MinIO con URLs prefirmadas de 15 minutos; la BD guarda
   `object_key`, MIME y hash.
6. **Rate limiting y bloqueo**: `@fastify/rate-limit` con Redis + contador de intentos y
   `locked_until` en PostgreSQL.
7. **CSRF**: `SameSite=Strict` + token *double-submit* en solicitudes que cambian estado.
8. **Contratos**: Zod como fuente ejecutable; OpenAPI 3.0 generado y versionado; `nestjs-zod` en
   backend y `z.infer` en frontend.
9. **Outbox**: tabla `outbox` + worker con reintentos exponenciales para recuperación de
   contraseña y alertas de seguridad.
10. **Pruebas**: Vitest, Supertest, Playwright + axe; cobertura mínima 80% en dominio.

## Phase 1: Design & Contracts

**Outputs**:
- [`data-model.md`](./data-model.md)
- [`contracts/auth-api.openapi.yaml`](./contracts/auth-api.openapi.yaml)
- [`contracts/auth.schemas.ts`](./contracts/auth.schemas.ts)
- [`contracts/README.md`](./contracts/README.md)
- [`quickstart.md`](./quickstart.md)

### Post-Design Constitution Check

| Verificación | Resultado |
| :--- | :--- |
| El modelo de datos no almacena binarios (solo `object_key`, MIME y hash) | PASS |
| Los contratos usan Zod y OpenAPI 3.0, sin `any` | PASS |
| El dominio de identidad no depende de NestJS, Fastify ni Drizzle | PASS |
| La auditoría es append-only y registra usuario, UTC e IP | PASS |
| Las pantallas previstas usan tokens CSS + Radix UI + Motion | PASS |
| La recuperación de contraseña usa Outbox y no bloquea el login | PASS |
| No se introducen dependencias prohibidas por la Constitución | PASS |

## Complexity Tracking

> Sin violaciones constitucionales que justificar.

| Violation | Why Needed | Simpler Alternative Rejected Because |
| :--- | :--- | :--- |
| — | — | — |

## Aprobación de la Compuerta 2

**Aprobado por Antigravity:** 2026-11-07

> Compuerta 2 formalmente superada. OpenCode queda autorizado para ejecutar `/speckit.tasks` y desglosar las tareas atómicas con rutas exactas.
