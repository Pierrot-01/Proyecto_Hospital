# Quickstart — `001-autenticacion-y-rbac`

**Propósito**: levantar el entorno local y validar de punta a punta la autenticación, la
autorización por rol y objeto, la representación de pacientes y la auditoría.
**Estado**: guía de Fase 1. Se ejecuta cuando la Compuerta 2 esté firmada y existan `tasks.md`.

---

## 1. Prerrequisitos

| Herramienta | Versión mínima | Verificación |
| :--- | :--- | :--- |
| Node.js | 22 LTS | `node --version` |
| pnpm | 9 | `pnpm --version` |
| Docker Desktop | 4.x | `docker --version` |
| Git | 2.40 | `git --version` |

Opcional: `psql` 16 y `mc` (MinIO Client) para inspección manual.

---

## 2. Estructura del monorepo

```text
apps/api/            # NestJS + Fastify
apps/web/            # React 19 + Vite
packages/contracts/  # Zod + OpenAPI
infra/               # docker-compose, init.sql, minio
```

---

## 3. Variables de entorno

Crear `apps/api/.env` a partir de `apps/api/.env.example`:

```dotenv
NODE_ENV=development
PORT=3000
API_PREFIX=/api/v1

# PostgreSQL
DATABASE_URL=postgresql://hhrh_app:hhrh_dev_password@localhost:5432/hhrh
DATABASE_ADMIN_URL=postgresql://hhrh_admin:hhrh_admin_password@localhost:5432/hhrh

# Redis
REDIS_URL=redis://localhost:6379

# MinIO del entorno compartido (configuración histórica; V-06 usa acreditación presencial)
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_USE_SSL=false
MINIO_ACCESS_KEY=hhrh_minio
MINIO_SECRET_KEY=hhrh_minio_password
MINIO_BUCKET_EVIDENCE=hhrh-evidence
MINIO_PRESIGN_TTL_SECONDS=900

# Sesión
JWT_ACCESS_TTL_SECONDS=900
JWT_REFRESH_TTL_SECONDS=28800
SESSION_IDLE_TTL_SECONDS=900
SESSION_ABSOLUTE_TTL_SECONDS=28800
COOKIE_DOMAIN=localhost
COOKIE_SECURE=false          # true obligatorio en producción
CSRF_SECRET=<32 bytes aleatorios en base64>

# Política de acceso
MAX_FAILED_ATTEMPTS=5
FAILED_ATTEMPTS_WINDOW_MINUTES=15
LOCK_DURATION_MINUTES=15
PASSWORD_RESET_TTL_MINUTES=30

# Correo (Outbox)
SMTP_HOST=localhost
SMTP_PORT=1025
SMTP_FROM=no-reply@hospital-las-mercedes.local
```

> `COOKIE_SECURE=true` y HTTPS son obligatorios en producción (FR-008, C-001). En localhost se
> permite `false` solo para desarrollo.

Crear `apps/web/.env.local`:

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

---

## 4. Infraestructura local

```bash
docker compose -f infra/docker-compose.yml up -d
```

Servicios:

| Servicio | Puerto | Credenciales de desarrollo |
| :--- | :--- | :--- |
| PostgreSQL 16 (+ `pgvector`) | 5432 | `hhrh_app` / `hhrh_dev_password` |
| Redis 7 | 6379 | sin contraseña en local |
| MinIO | 9000 (API), 9001 (consola) | `hhrh_minio` / `hhrh_minio_password` |
| MailHog (SMTP de pruebas) | 1025 (SMTP), 8025 (UI) | — |

Verificar:

```bash
docker compose -f infra/docker-compose.yml ps
curl -s http://localhost:3000/api/v1/health | jq
```

---

## 5. Instalación y migraciones

```bash
pnpm install

# Aplicar esquema y seeds (roles, permisos, matriz fija)
pnpm --filter @hhrh/api db:migrate
pnpm --filter @hhrh/api db:seed

# Verificar la matriz fija
psql "$DATABASE_URL" -c "SELECT role_code, count(*) FROM role_permissions GROUP BY role_code ORDER BY role_code;"
```

Resultado esperado: 9 roles con la matriz de `data-model.md` §3.

---

## 6. Ejecución

```bash
# API (Fastify en http://localhost:3000)
pnpm --filter @hhrh/api dev

# Web (Vite en http://localhost:5173)
pnpm --filter @hhrh/web dev
```

---

## 7. Pruebas

```bash
pnpm test                 # Vitest: dominio, aplicación e integración
pnpm test:e2e             # Playwright + axe
pnpm lint                 # ESLint (no-explicit-any)
pnpm depcruise            # Límites de Clean Architecture
pnpm --filter @hhrh/contracts openapi:check
```

Cobertura mínima: **80% en `domain/`** (Compuerta 4).

---

## 8. Escenarios de validación

### V-01. Inicio de sesión exitoso

1. Crear un usuario activo con rol `PACIENTE` (ver V-07).
2. `POST /api/v1/auth/login` con documento y contraseña correctos.
3. **Esperado**: `200`, cookie `hr_session` con `HttpOnly; SameSite=Strict`, `roles` y
   `permissions` en la respuesta.
4. **Verificar en DevTools**: `localStorage` y `sessionStorage` vacíos.

### V-02. Credenciales inválidas y bloqueo

1. Intentar login con contraseña incorrecta 5 veces en menos de 15 minutos.
2. **Esperado**: `401` genérico en los 5 intentos, luego `423` con `AUTH_ACCOUNT_LOCKED`.
3. En `audit_events`: 5 eventos `LOGIN_FAILED` y 1 `LOGIN_BLOCKED` con `ip_origin`.
4. Esperar 15 minutos o ejecutar `POST /users/{id}/unlock` como administrador.

### V-03. Expiración de sesión

1. Autenticarse y dejar pasar 15 minutos sin actividad.
2. **Esperado**: la siguiente solicitud devuelve `401` con `AUTH_SESSION_EXPIRED`.
3. En `sessions`, la fila pasa a `EXPIRADA`.

### V-04. Control de acceso por rol

1. Autenticarse como `LABORATORIO`.
2. `POST /api/v1/users` (crear cuenta).
3. **Esperado**: `403` con `FORBIDDEN_SCOPE` y evento `ACCESS_DENIED` en auditoría.

### V-05. Autorización por objeto

1. Autenticarse como `PACIENTE` A.
2. Solicitar datos clínicos del `PACIENTE` B (endpoint de la feature 003/004).
3. **Esperado**: `404` genérico (no `403`), sin revelar la existencia del recurso, y evento
   `ACCESS_DENIED` con `resource_id` de B.

### V-06. Representación autorizada

1. Preparar dos casos con el simulador académico y alcance `CITAS`. Con filiación y facultad confirmadas, esperar activación automática y registro del origen de la verificación. Con identidad coincidente pero evidencia insuficiente, esperar estado pendiente y acceso denegado. Repetir con el verificador indisponible. Continuar los pasos de revisión manual con una solicitud pendiente.
2. Como agente de admisión, intentar aprobar sin constancia o con una referencia en blanco. Esperar rechazo de validación y comprobar que continúa pendiente.
3. Enviar `POST /representations/{id}/approve` con fechas válidas y `verificationReference` (ejemplo ficticio: «Constancia de tutela revisada en ventanilla»). Usar la sesión del agente y el token CSRF.
4. Comprobar estado activo, agente verificador tomado de la sesión, vigencia, alcance y auditoría. Intentar aprobar con una cuenta sin permiso y verificar que el intento no modifica el vínculo.
5. En el recorrido integrado, comprobar acceso a citas del paciente y denegación a resultados. Revocar y comprobar que la siguiente solicitud de acceso por representación se deniega.
6. Con otra solicitud, rechazarla desde admisión y verificar que no concede acceso. El recorrido completo se realiza sin subir ni descargar archivos de acreditación.

### V-07. Administración de cuentas

**Primer acceso del personal (canal aprobado el 2026-11-26):** tras crear la cuenta INACTIVA con correo, activarla mediante `PATCH /users/{id}`. Comprobar que el correo lleva al origen `WEB_PUBLIC_ORIGIN`, ruta `/reset-password`, con token exclusivamente en fragmento. Abrir el enlace, establecer contraseña, iniciar sesión y comprobar los permisos asignados. Sin correo, la activación devuelve 422; comprobar también caducidad, uso único y reintento SMTP. La prueba de API no sustituye la comprobación de este recorrido en navegador.

1. Autenticarse como `ADMINISTRADOR`.
2. `POST /users` con documento nuevo → `201`, estado `INACTIVO`.
3. Repetir con el mismo documento → `409` con `CONFLICT_DUPLICATE` (mensaje genérico).
4. `PUT /users/{id}/roles` asignando `ADMINISTRADOR` al único administrador existente y quitándole
   el rol → `409` con `CONFLICT_LAST_ADMIN`.

### V-08. Auditoría inmutable

1. Ejecutar V-01 a V-07.
2. `GET /api/v1/audit/events` como `AUDITOR` con alcance `MODULE=AUTH`.
3. **Esperado**: eventos con `actorUserId`, `occurredAt` en UTC, `ipOrigin`, `result` y `hash`.
4. Intentar `UPDATE`/`DELETE` sobre `audit_events` con el rol `hhrh_app`.
5. **Esperado**: `ERROR: permission denied`.
6. Verificar la cadena:

```bash
pnpm --filter @hhrh/api audit:verify-chain
```

**Esperado**: `chain valid` o el primer `sequence` inconsistente.

### V-09. Auditor fuera de alcance

1. Autenticarse como `AUDITOR` con alcance `MODULE=CITAS`.
2. `GET /audit/events?resourceType=REPRESENTATION`.
3. **Esperado**: lista vacía (no `403`), y evento `AUDIT_QUERY` registrado.

### V-10. Recuperación de contraseña

1. `POST /auth/password/forgot` con un documento existente y con uno inexistente.
2. **Esperado**: `202` genérico en ambos casos, con tiempo de respuesta comparable.
3. Revisar MailHog (`http://localhost:8025`): solo el existente recibe correo.
4. Usar el token una vez → `204`; reutilizarlo → `410`.
5. **Esperado**: todas las sesiones previas del usuario quedan `REVOCADAS`.

### V-11. CSRF

1. Autenticarse y omitir `X-CSRF-Token` en un `POST`.
2. **Esperado**: `403` con `AUTH_CSRF_INVALID`; no se ejecuta la acción.

### V-12. Accesibilidad

1. Ejecutar `pnpm test:e2e`.
2. **Esperado**: 0 violaciones `axe` en login, recuperación y administración; flujo completo
   operable solo con teclado; foco visible y atrapado en modales.

### V-13. Contratos

```bash
pnpm --filter @hhrh/contracts openapi:check
pnpm --filter @hhrh/contracts openapi:lint
```

**Esperado**: el YAML publicado coincide con la copia canónica y supera el lint. Verificar además con Zod que una constancia en blanco falla y una referencia válida se acepta.

---

## 9. Solución de problemas

| Síntoma | Causa probable | Acción |
| :--- | :--- | :--- |
| `401` inmediato tras login | `COOKIE_SECURE=true` en HTTP local | Poner `false` en desarrollo. |
| `403 AUTH_CSRF_INVALID` | Falta `X-CSRF-Token` o la cookie `hr_csrf` | Llamar `GET /auth/csrf` y reenviar. |
| Correos no llegan | Worker de Outbox detenido | Revisar logs de `outbox.worker` y MailHog. |
| `permission denied for table audit_events` al migrar | Rol sin privilegios | Ejecutar migraciones con `DATABASE_ADMIN_URL`. |
| La aprobación sigue pendiente | Constancia vacía o sesión sin permiso | Revisar la referencia y la identidad del agente de admisión. |
| `openapi:check` falla | YAML editado a mano | Regenerar la copia publicada desde el YAML canónico. |

---

## 10. Criterio de salida

La feature se considera validada cuando V-01 a V-13 pasan, la cadena de auditoría es válida, no
hay `any` en el código, la cobertura de `domain/` es ≥ 80% y `axe` reporta cero violaciones en las
pantallas de la feature.
