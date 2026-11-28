# Implementation Plan: Autenticación, Autorización por Roles y Representación de Pacientes

**Funcionalidad**: `001-autenticacion-y-rbac` | **Revisión del plan**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)

**Input**: Feature specification from `/specs/001-autenticacion-y-rbac/spec.md`

**Estado de revisión al 18 de noviembre de 2026:** plan revisado documentalmente, con diferencias pendientes de diseño respecto de los acuerdos del 16 y 17 de noviembre. La ratificación histórica se conserva al final.

### Resultado de la revisión documental del 18 de noviembre

| Acuerdo de la especificación actual | Diferencia encontrada | Resolución requerida en el diseño |
|---|---|---|
| US3 permite activar tras verificar filiación y facultad, y deriva excepciones a Admisión. | El contrato describe que la solicitud nace pendiente y la aprobación requiere una sesión de admisión. V-06 solo prueba esa aprobación manual. | Definir en el contrato el resultado de la verificación automática y cómo se registra su procedencia. Añadir los escenarios de evidencia suficiente, identidad sin filiación, servicio indisponible y derivación. El agente de admisión conserva la aprobación de los casos derivados. |
| El personal inicia sesión con código institucional único. | El contrato de autenticación y el modelo de cuenta deben contrastarse con ese identificador, además del documento de identidad del paciente. El plan aún no describe ese recorrido. | Diseñar el identificador institucional, su unicidad y la resolución de cuenta en el login. Verificar credenciales desconocidas, roles y entrada directa a vistas protegidas. Las cuentas ficticias descritas en el prototipo sirven para la demostración visual. |
| P00 presenta el hospital y da acceso al login y al Libro de Reclamaciones institucional. | La lista de tareas incorpora P00, pero la guía de verificación se centra en autenticación y administración. | Incluir la navegación P00 → P01 → vista autorizada y comprobar las fuentes y el destino institucional del enlace según los criterios de P00. |
| US5 exige crear y activar cuentas desde la aplicación. | El contrato de alta crea una cuenta inactiva y no recibe contraseña. El plan no concreta cómo el trabajador establece u obtiene su primera credencial. | Precisar el recorrido del primer acceso y su relación con activación y recuperación antes de implementar el alta. La entrega de credenciales de pacientes en ventanilla está descrita por separado. |

La revisión distingue estos pendientes de los requisitos ya documentados. El contrato, el modelo de datos y los escenarios deberán reflejar cada resolución antes de dar por cerrado el diseño. Los identificadores existentes de tareas se conservan para mantener la trazabilidad. La asignación de nuevas tareas debe referir al requisito y al escenario que permitirá verificarlas.

## Summary

### Resolución de primer acceso — 2026-11-26

**Reconciliación posterior de representación:** se corrigió la descripción de `POST /representations` en OpenAPI para distinguir activación por titular adulto/filiación suficiente y derivación pendiente a Admisión, conforme a US3/FR-016. No cambia la política implementada ni acredita integración externa. La fila histórica sobre nacimiento siempre pendiente queda resuelta en esa descripción; los restantes escenarios y pruebas conservan su alcance.

**Retención del secreto de correo:** Outbox requiere el token utilizable mientras reintenta. Al confirmar envío o fallo definitivo se elimina `payload.token`; antes de cada lote se purgan tokens terminales históricos o con antigüedad de 30 minutos. Antes del envío se comprueba `expira_en`; un enlace vencido se marca FAILED y se purga sin SMTP. Los errores de este evento se registran sin el mensaje sensible del proveedor. La limpieza depende del worker activo y no implica cifrado de la base, backups o correo recibido.

Jhony ratificó el correo para personal nuevo. Se resuelve únicamente la fila US5 de la revisión histórica: crear cuenta INACTIVA, activar mediante administración con correo registrado, crear token de un solo uso y Outbox en la misma transacción, enviar enlace al origen web configurado (`/reset-password#token=...`), establecer contraseña e iniciar sesión. Se reutiliza recuperación; no se incorpora credencial temporal presencial ni `must_change_password`. El token no viaja en query string. El origen se configura mediante `WEB_PUBLIC_ORIGIN`, HTTPS en producción. Las demás diferencias de diseño siguen abiertas.

Implementar el módulo de **Identidad y Acceso** del Hospital Regional Docente de Las Mercedes:
autenticación con sesión segura en cookie `HttpOnly`, control de acceso por rol y por objeto,
representación autorizada de pacientes mediante relación directa en PostgreSQL, auditoría inmutable
append-only protegida por SQL y gobierno de cuentas y roles.

El enfoque técnico respeta la Constitución v1.1.0: dominio en TypeScript puro, contratos
OpenAPI 3.0 + Zod compartidos, NestJS con Fastify, PostgreSQL 16 + Drizzle, Redis 7 para
bloqueos y rate limiting, y Transactional Outbox para correos de recuperación y alertas.

## Technical Context

### Cambios del 15 de noviembre y criterios de verificación

| Recorrido aprobado | Diseño previsto | Cómo verificarlo |
|---|---|---|
| **US5 · Alta y gestión de cuentas (FR-028–FR-030)** | La precarga habilita el primer acceso administrativo. Desde la pantalla de usuarios, el administrador consulta, crea, activa, bloquea o desactiva cuentas, asigna o retira roles de la matriz fija y revoca sesiones. La API exige permiso administrativo, valida la unicidad de documento y correo cuando corresponda y audita el cambio. El rol administrativo por sí solo carece de acceso clínico. | Desde la web, crear y activar una cuenta, iniciar sesión con ella, cambiar su rol y comprobar el permiso en la siguiente solicitud. Verificar rechazo de duplicados, denegación a un paciente que invoque la API administrativa, revocación de sesiones y protección del último administrador activo incluso ante cambios simultáneos. |
| **US3 · Representación de dependientes (FR-015–FR-021)** | Usar el adulto de la sesión y el menor de la solicitud. Simular la verificación de filiación y facultad, auditar la decisión y activar solo con evidencia suficiente. Los casos no resueltos y las tutelas que requieren evidencia quedan pendientes de Admisión. | Comprobar activación dentro del alcance autorizado, coincidencia de identidad insuficiente, indisponibilidad sin acceso y revisión manual. Mantener controles de vigencia, revocación, duplicados y autorrepresentación. |

**Correspondencia con los artefactos de diseño.** Los contratos y esquemas Zod en `contracts/auth.schemas.ts` respaldan la vinculación directa de dependientes y alcances (`CITAS`, `RESULTADOS`). El [modelo de datos](data-model.md) preserva la relación de representación con trazabilidad del usuario que la otorgó. El caso de uso en `GestionarRepresentacionUseCase` y las pruebas unitarias en `gestionar-representacion.spec.ts` validan activación inmediata, vigencia, prevención de auto-representación y revocación atómica. La entrega segura de los archivos PDF corresponde a la Feature 006.

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.

**Primary Dependencies**:
- Backend: NestJS (Fastify adapter), `@fastify/cookie`, `@fastify/helmet`, `@fastify/csrf-protection`,
  `@fastify/rate-limit`, `nestjs-zod`, `drizzle-orm`, `drizzle-kit`, `argon2`, `jose`, `ioredis`,
  `minio`, `nodemailer`, `nestjs-pino`, `@nestjs/terminus`.
- Frontend: React 19, Vite, React Router, Radix UI Primitives, Motion, TanStack Query v5, Zod,
  React Hook Form.
- Contratos: Zod y `@asteasolutions/zod-to-openapi` (generación del OpenAPI 3.0 desde los esquemas).
- Monorepo: pnpm workspaces.

**Storage**: PostgreSQL 16 para datos relacionales, constancias y auditoría append-only protegida por SQL; Redis 7 para rate limiting, bloqueo de cuenta y revocación de sesiones. MinIO queda reservado para archivos clínicos en las funcionalidades 004 a 006.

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
prohibido `any`; dominio sin decoradores; auditoría append-only protegida por SQL; sesión de 15 min de inactividad y
8 h absolutas; retención de auditoría ≥ 5 años; prohibido `localStorage`/`sessionStorage` para
tokens; correos fuera de la transacción principal (Outbox).

**Scale/Scope**: 9 roles, 5 historias de usuario, 31 requisitos funcionales, 30 operaciones HTTP,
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
| **Regla 6. Binarios fuera de la BD** | No aplica a esta feature (no se manipulan binarios; la representación es relacional en PostgreSQL. MinIO entra en Features 004/005 para informes y rayos X). | PASS |
| **Regla 7. End-to-End Type Safety** | Zod + OpenAPI 3.0 compartidos; `no-explicit-any: error`; `z.infer` en frontend y backend. | PASS |
| **Regla 8. Sin fugas de memoria** | TanStack Query con `AbortSignal`, reintentos exponenciales y estados *skeleton* en todas las consultas. | PASS |
| **Regla 9. Privacidad Ley N° 29733** | Cookies `HttpOnly; SameSite=Strict; Secure`; prohibido `localStorage`/`sessionStorage`; HTTPS/HSTS; auditoría con `usuario_id`, `timestamp` UTC e `ip_origen`. | PASS |
| **Regla 10. Resiliencia con Outbox** | Los correos de recuperación y alertas se persisten en `outbox` y se envían con un worker; una falla SMTP no bloquea el login ni la recuperación. | PASS |
| **Compuerta 1. Clarify** | 2 preguntas resueltas e integradas; 0 marcadores `[NEEDS CLARIFICATION]`. | PASS |
| **Compuerta 2. Plan Review** | Ratificado por Jhony Alberto Sulca Mendoza el 15 de noviembre de 2026. Representación directa activa sin intermediación manual (RC04) y administración de cuentas. | PASS |
| **Compuerta 3. Task Atomicity** | Se generará `tasks.md` con rutas exactas después de la firma. | PENDIENTE |
| **Compuerta 4. Test & Verify** | Ejecutar pruebas de integración y de navegador de los recorridos anteriores y registrar cobertura y accesibilidad. | PENDIENTE |

Los indicadores de principios y reglas describen el diseño previsto. El cierre técnico requiere revisar los artefactos afectados por US3 y US5.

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
│   │   │       │   │   └── audit.service.ts
│   │   │       │   └── messaging/
│   │   │       │       ├── outbox.repository.ts
│   │   │       │       └── outbox.worker.ts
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

**Output**: [`research.md`](research.md)

Decisiones principales:

1. **Sesión**: JWT de acceso de 15 minutos + refresh token rotativo de 8 horas, ambos en cookies
   `HttpOnly; SameSite=Strict; Secure`; registro de sesión en PostgreSQL y lista de revocación en
   Redis. Sin tokens en `localStorage`/`sessionStorage`.
2. **Hash de contraseñas**: Argon2id con parámetros OWASP; política de 12 caracteres y rechazo de
   contraseñas comunes con `zxcvbn` local.
3. **RBAC y Control de Acceso por Objeto (9 Roles)**:
   - Matriz inmutable Rol–Permiso en el dominio (`matriz-permisos.ts`) cubriendo los 9 roles hospitalarios: `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION`, `LABORATORIO`, `IMAGENES`, `VALIDADOR`, `MEDICO`, `ADMINISTRADOR` y `AUDITOR`.
   - Backend: `RolesGuard` verifica el permiso de la operación. Para titularidad se resuelve la ficha del paciente vinculada a la cuenta. Para representación se valida el vínculo con ese paciente, su vigencia y el alcance de la operación.
   - Frontend: Hook `usePermissions` y componente `<RequirePermission>` en React para ocultar/proteger elementos de interfaz según el perfil.
   - Seguridad: El rol `ADMINISTRADOR` no tiene permisos para acceder a historias clínicas ni resultados médicos (Ley N° 29733).
4. **Auditoría**: tabla append-only inmutable en PostgreSQL, blindada contra `UPDATE` y `DELETE`
   mediante permisos a nivel SQL, con consultas paginadas y filtradas para el auditor.
5. **Representación de pacientes**: relación directa en PostgreSQL (tabla `representaciones` con
   `titular_id`, `representante_id`, `vigencia` y `estado`), con bloqueo de delegación en cadena.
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
- [`data-model.md`](data-model.md)
- [`contracts/auth-api.openapi.yaml`](contracts/auth-api.openapi.yaml)
- [`contracts/auth.schemas.ts`](contracts/auth.schemas.ts)
- [`contracts/README.md`](contracts/README.md)
- [`quickstart.md`](quickstart.md)

### Comprobaciones de diseño registradas el 7 de noviembre

| Verificación | Resultado |
| :--- | :--- |
| El modelo de datos de la Feature 001 no almacena binarios (MinIO reservado para análisis clínicos en 004/005) | PASS |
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

## Registro histórico de ratificación de la compuerta 2

La revisión del 18 de noviembre identificó diferencias posteriores entre la especificación, los contratos y la guía de verificación. El registro siguiente documenta la ratificación consignada previamente.

- **Director del Proyecto:** Jhony Alberto Sulca Mendoza
- **Fecha de Ratificación:** 15 de noviembre de 2026
- **Dictamen:** APROBADO (PASS)
- **Alcance ratificado:**
  1. **US3 (Representación de dependientes):** El alcance actualizado requiere verificar tanto la activación automática con evidencia suficiente como la derivación a Admisión. La cobertura previa de representación no acredita estos nuevos escenarios.
  2. **US5 (Administración de cuentas y roles):** Gobierno de cuentas institucionales para los 9 roles oficiales, con restricción no negociable de que el rol `ADMINISTRADOR` no tiene acceso a datos clínicos.
  3. **Seguridad y Auditoría:** Cookies `HttpOnly; SameSite=Strict; Secure`, hash Argon2id y auditoría append-only SHA-256.
