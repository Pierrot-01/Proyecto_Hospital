# Contratos — `001-autenticacion-y-rbac`

**Fuente de verdad ejecutable**: `auth.schemas.ts` (Zod).
**Contrato publicado**: `auth-api.openapi.yaml` (OpenAPI 3.0.3, copia canónica de diseño).
**Estado**: Fase 1 — pendiente de la firma de la Compuerta 2.

---

## 1. Archivos

| Archivo | Rol | Consumidor |
| :--- | :--- | :--- |
| `auth.schemas.ts` | Esquemas Zod y tipos derivados con `z.infer`. | Backend (`nestjs-zod`) y frontend (`z.infer`). |
| `auth-api.openapi.yaml` | Documento OpenAPI 3.0.3 con 30 operaciones. | Documentación, pruebas de contrato y clientes futuros. |
| `README.md` | Convenciones y reglas de evolución. | Equipo. |

En la implementación, estos archivos se trasladan a `packages/contracts/src/` y
`packages/contracts/openapi/`. Este directorio conserva la copia de diseño de la feature.

---

## 2. Reglas del contrato

### 2.1 Sesión

- La credencial viaja **solo** en la cookie `hr_session`:
  `HttpOnly; SameSite=Strict; Secure; Path=/; Max-Age=900`.
- El refresh token viaja en `hr_refresh`:
  `HttpOnly; SameSite=Strict; Secure; Path=/api/v1/auth; Max-Age=28800`.
- **Prohibido** `localStorage` y `sessionStorage` para tokens o datos clínicos (Regla 9).
- El `session_id` del JWT debe coincidir con `sessions.id` y con la lista de revocación de Redis.
- En cada `POST /auth/refresh` se rotan el refresh token y el secreto CSRF.

### 2.2 CSRF

- `GET /auth/csrf` emite el token *double-submit*.
- Toda operación `POST`, `PUT`, `PATCH` o `DELETE` exige `X-CSRF-Token`.
- El token se compara en tiempo constante contra `sessions.csrf_secret_hash`.
- `SameSite=Strict` es la primera línea de defensa; el token es defensa en profundidad.

### 2.3 Errores

Formato `application/problem+json` (RFC 7807):

```json
{
  "type": "https://api.hospital-las-mercedes.local/errors/unauthorized",
  "title": "No autorizado",
  "status": 401,
  "code": "AUTH_INVALID_CREDENTIALS",
  "detail": "Credenciales inválidas.",
  "instance": "/api/v1/auth/login",
  "requestId": "0f3c9a1e-6a1f-4f2e-9f0a-6f3f8f2b7c11"
}
```

Reglas:

- `detail` es genérico: nunca confirma si una cuenta, un paciente o un recurso existe (C-005).
- `code` es estable y sirve para que el frontend traduzca el mensaje.
- `errors[]` solo se usa en fallos de validación de campos, nunca para filtrar datos internos.
- No se devuelven trazas, SQL ni nombres de tablas.

Códigos previstos: `AUTH_INVALID_CREDENTIALS`, `AUTH_ACCOUNT_LOCKED`, `AUTH_ACCOUNT_DISABLED`,
`AUTH_SESSION_EXPIRED`, `AUTH_CSRF_INVALID`, `AUTH_RATE_LIMITED`, `FORBIDDEN_SCOPE`,
`NOT_FOUND_GENERIC`, `CONFLICT_DUPLICATE`, `CONFLICT_LAST_ADMIN`, `REPRESENTATION_INVALID_STATE`,
`VALIDATION_ERROR`, `INTERNAL_ERROR`.

### 2.4 Paginación

- `page` (1-based) y `pageSize` (1–100, por defecto 20).
- Respuesta: `{ items, page, pageSize, total }`.
- Las consultas de auditoría exigen un rango acotado: si no se envía `from`/`to`, se aplica un
  máximo de 30 días hacia atrás.

### 2.5 Fechas e IP

- Todas las fechas son ISO 8601 con zona (`2026-11-07T18:30:00Z`). Se persisten en UTC.
- `ipOrigin` es la IP observada por el sistema; solo se confía en proxies configurados.

---

## 3. Trazabilidad con la especificación

| Contrato | Requisitos |
| :--- | :--- |
| `POST /auth/login`, `POST /auth/logout`, `POST /auth/refresh` | FR-001…FR-008, C-002, C-007 |
| `GET /auth/csrf` | C-008 |
| `GET/PATCH /users`, `PUT /users/{id}/roles` | FR-028…FR-030 |
| `POST /users/{id}/sessions/revoke` | FR-004, FR-030 |
| `GET/POST /representations`, `approve`, `reject`, `revoke` | FR-015…FR-021 |
| Constancia presencial en `approve` y auditoría del agente | FR-016, FR-021, R-006, R-020 |
| `GET /audit/events`, `GET /audit/events/{id}` | FR-022…FR-027, C-010 |
| `GET/POST/DELETE /audit/scopes` | FR-025, R-018 |
| `GET /health` | Operación |

---

## 4. Generación y verificación

```bash
# Publicar la copia del YAML canónico
pnpm --filter @hhrh/contracts openapi:generate

# Comparar las dos copias del YAML
pnpm --filter @hhrh/contracts openapi:check

# Validar el YAML contra OpenAPI 3.0.3
pnpm --filter @hhrh/contracts openapi:lint
```

En CI, `openapi:check` compara las copias del YAML. La versión de diseño 2.0.0 sustituye las rutas de archivos por una constancia de aprobación. El API conserva su prefijo existente. Los eventos y adjuntos históricos mantienen su significado. La implantación debe coordinar el cambio del formulario con el endpoint de aprobación antes de activar el recorrido.

---

## 5. Evolución y versionado

- **Cambio compatible**: agregar campos opcionales o nuevos endpoints → sube `info.version` en el
  segmento *minor*.
- **Cambio incompatible**: quitar campos, cambiar tipos o semántica → nueva versión mayor y
  periodo de convivencia documentado.
- Todo cambio de contrato exige actualizar `spec.md` si altera comportamiento observable y volver
  a pasar la Compuerta 1.
- Los contratos nunca incluyen datos reales de pacientes en ejemplos.

---

## 6. Prohibiciones explícitas

- No usar `any` ni `as any` en los esquemas ni en los tipos derivados.
- No aceptar tokens en encabezados `Authorization` para la sesión web (solo cookie).
- No aceptar credenciales por *query string*.
- No devolver `password_hash`, `refresh_token_hash`, `csrf_secret_hash` ni `object_key` sin
  autorización.
- No exponer la existencia de un recurso en respuestas `403`/`404`.
- No documentar endpoints de autorregistro público: están fuera de alcance en v1.
