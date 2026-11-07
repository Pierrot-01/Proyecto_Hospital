# Data Model: Autenticación, Autorización por Roles y Representación de Pacientes

**Feature**: `001-autenticacion-y-rbac`
**Date**: 2026-11-07
**Motor**: PostgreSQL 16 (`timestamptz`, `citext`, `inet`, `jsonb`)
**Estado**: Diseño de Fase 1 — sujeto a la firma de la Compuerta 2

> Convención: las tablas usan `snake_case` en inglés para mantener consistencia con Drizzle y con
> los nombres definidos en `research.md`. Las entidades del dominio (`Usuario`, `Sesion`,
> `Representacion`, `EventoAuditoria`) se mapean explícitamente en los repositorios de
> infraestructura. Ningún binario se almacena en la base de datos: solo `object_key`, `mime_type`,
> `sha256` y `size_bytes`.

---

## 1. Diagrama de relaciones

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : tiene
    ROLES ||--o{ USER_ROLES : asignado
    ROLES ||--o{ ROLE_PERMISSIONS : contiene
    PERMISSIONS ||--o{ ROLE_PERMISSIONS : incluido
    USERS ||--o{ SESSIONS : abre
    USERS ||--o{ PASSWORD_RESET_TOKENS : solicita
    USERS ||--o| PATIENTS : posee
    PATIENTS ||--o{ REPRESENTATIONS : recibe
    USERS ||--o{ REPRESENTATIONS : representa
    REPRESENTATIONS ||--o{ REPRESENTATION_SCOPES : delimita
    REPRESENTATIONS ||--o{ REPRESENTATION_EVIDENCE : respalda
    USERS ||--o{ AUDIT_EVENTS : ejecuta
    USERS ||--o{ AUDITOR_SCOPES : recibe
    OUTBOX }o--|| USERS : referencia
```

---

## 2. Tablas

### 2.1 `users` — Usuario

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK, `gen_random_uuid()` | Identificador interno. |
| `document_type` | `varchar(12)` | NOT NULL, CHECK en (`DNI`, `CE`, `PASAPORTE`) | Tipo de documento. |
| `document_number` | `varchar(20)` | NOT NULL, CHECK `^[A-Za-z0-9]{6,20}$` | Número de documento. |
| `first_name` | `varchar(120)` | NOT NULL | Nombres. |
| `last_name` | `varchar(120)` | NOT NULL | Apellidos. |
| `email` | `citext` | NULL | Correo para recuperación y notificaciones. |
| `phone` | `varchar(20)` | NULL | Teléfono de contacto. |
| `password_hash` | `text` | NOT NULL | Argon2id. Nunca se expone. |
| `status` | `user_status` | NOT NULL, DEFAULT `INACTIVO` | `ACTIVO`, `INACTIVO`, `BLOQUEADO`. |
| `failed_attempts` | `smallint` | NOT NULL, DEFAULT 0, CHECK `>= 0` | Fallos consecutivos. |
| `last_failed_at` | `timestamptz` | NULL | Último fallo. |
| `locked_until` | `timestamptz` | NULL | Fin del bloqueo temporal. |
| `password_changed_at` | `timestamptz` | NULL | Último cambio de contraseña. |
| `last_login_at` | `timestamptz` | NULL | Último acceso exitoso. |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Alta. |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Última modificación. |
| `version` | `integer` | NOT NULL, DEFAULT 1 | Bloqueo optimista. |

**Restricciones**

- `uq_users_document`: `UNIQUE (document_type, document_number)`.
- `uq_users_email`: índice único parcial `UNIQUE (email) WHERE email IS NOT NULL`.
- `ck_users_email_format`: `email IS NULL OR email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'`.
- `ck_users_locked`: `status <> 'BLOQUEADO' OR locked_until IS NOT NULL`.
- `ck_users_password_len`: `length(password_hash) >= 60`.

**Índices**

- `ix_users_status` sobre `(status)`.
- `ix_users_locked_until` parcial `WHERE locked_until IS NOT NULL`.
- `ix_users_email` (cubierto por el único parcial).

**Transiciones de estado**

```text
INACTIVO --(activar, admin)--> ACTIVO
ACTIVO   --(deshabilitar, admin)--> INACTIVO
ACTIVO   --(5 fallos en 15 min | bloquear, admin)--> BLOQUEADO
BLOQUEADO --(fin de locked_until | desbloquear, admin)--> ACTIVO
```

Toda transición invalida las sesiones activas del usuario (`sessions.status = 'REVOCADA'`) y
genera un evento `ACCOUNT_STATUS_CHANGED`.

---

### 2.2 `roles` — Rol

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `code` | `varchar(32)` | PK |
| `name` | `varchar(80)` | NOT NULL, UNIQUE |
| `description` | `varchar(240)` | NOT NULL |
| `is_system` | `boolean` | NOT NULL, DEFAULT `true` |

**Catálogo fijo (seed)**: `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION`, `LABORATORIO`,
`IMAGENES`, `VALIDADOR`, `MEDICO`, `ADMINISTRADOR`, `AUDITOR`.

`is_system = true` para todos; la aplicación no permite crear, renombrar ni eliminar roles.

---

### 2.3 `permissions` — Permiso

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `code` | `varchar(64)` | PK, formato `recurso:accion:alcance` |
| `resource` | `varchar(40)` | NOT NULL |
| `action` | `varchar(40)` | NOT NULL |
| `scope_type` | `permission_scope` | NOT NULL: `GLOBAL`, `SELF`, `REPRESENTED`, `ASSIGNED`, `SCOPED` |
| `description` | `varchar(240)` | NOT NULL |

**Índice**: `ix_permissions_resource_action` sobre `(resource, action)`.

---

### 2.4 `role_permissions` — Matriz fija Rol–Permiso

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `role_code` | `varchar(32)` | FK `roles(code)` ON DELETE RESTRICT |
| `permission_code` | `varchar(64)` | FK `permissions(code)` ON DELETE RESTRICT |
| PK compuesta | `(role_code, permission_code)` | |

**Regla**: la matriz se siembra por migración y es de solo lectura para la aplicación. El rol de
base de datos de la API tiene `SELECT` únicamente sobre `roles`, `permissions` y
`role_permissions`.

---

### 2.5 `user_roles` — Asignación Usuario–Rol

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `user_id` | `uuid` | FK `users(id)` ON DELETE CASCADE |
| `role_code` | `varchar(32)` | FK `roles(code)` ON DELETE RESTRICT |
| `assigned_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL |
| `assigned_at` | `timestamptz` | NOT NULL, DEFAULT `now()` |
| PK compuesta | `(user_id, role_code)` | |

**Regla del último administrador**: una transacción con `SELECT ... FOR UPDATE` sobre las filas
`ADMINISTRADOR` impide que quede cero administradores activos (FR-029). Se implementa en el caso
de uso `AdministrarCuentasUseCase`, no como trigger.

---

### 2.6 `sessions` — Sesión

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador de sesión (`session_id` del JWT). |
| `user_id` | `uuid` | FK `users(id)` ON DELETE CASCADE, NOT NULL | Titular. |
| `refresh_token_hash` | `char(64)` | NOT NULL, UNIQUE | SHA-256 del refresh token. |
| `csrf_secret_hash` | `char(64)` | NOT NULL | SHA-256 del secreto CSRF. |
| `ip_origin` | `inet` | NOT NULL | IP observada al autenticar. |
| `user_agent` | `varchar(400)` | NULL | Agente de usuario. |
| `status` | `session_status` | NOT NULL, DEFAULT `ACTIVA` | `ACTIVA`, `CERRADA`, `EXPIRADA`, `REVOCADA`. |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Inicio. |
| `last_seen_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Última actividad. |
| `absolute_expires_at` | `timestamptz` | NOT NULL | `created_at + 8 h`. |
| `revoked_at` | `timestamptz` | NULL | Fin por revocación. |
| `revoked_reason` | `varchar(120)` | NULL | `LOGOUT`, `PASSWORD_CHANGE`, `ADMIN`, `ACCOUNT_DISABLED`, `REUSE_DETECTED`. |

**Restricciones**

- `ck_sessions_expiry`: `absolute_expires_at > created_at`.
- `ck_sessions_revoked`: `status <> 'REVOCADA' OR revoked_at IS NOT NULL`.

**Índices**

- `ix_sessions_user_status` sobre `(user_id, status)`.
- `ix_sessions_expiry` sobre `(absolute_expires_at)` parcial `WHERE status = 'ACTIVA'`.

**Transiciones**

```text
ACTIVA --(logout)--> CERRADA
ACTIVA --(15 min de inactividad | 8 h absolutas)--> EXPIRADA
ACTIVA --(cambio de contraseña | deshabilitar cuenta | admin | reuso de refresh)--> REVOCADA
```

**Regla de rotación**: cada `POST /auth/refresh` reemplaza `refresh_token_hash` y `csrf_secret_hash`
en la misma transacción. Si llega un refresh token cuyo hash ya no coincide con una sesión
`ACTIVA`, se revoca la sesión y se audita `SESSION_REUSE_DETECTED`.

---

### 2.7 `password_reset_tokens` — Recuperación de contraseña

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `id` | `uuid` | PK |
| `user_id` | `uuid` | FK `users(id)` ON DELETE CASCADE, NOT NULL |
| `token_hash` | `char(64)` | NOT NULL, UNIQUE |
| `requested_ip` | `inet` | NULL |
| `expires_at` | `timestamptz` | NOT NULL |
| `used_at` | `timestamptz` | NULL |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` |

**Restricciones**

- `ck_reset_expiry`: `expires_at <= created_at + interval '30 minutes'`.
- Un solo token vigente por usuario: índice único parcial
  `UNIQUE (user_id) WHERE used_at IS NULL`.

---

### 2.8 `patients` — Paciente

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador clínico. |
| `user_id` | `uuid` | FK `users(id)` ON DELETE SET NULL, UNIQUE, NULL | Cuenta asociada (puede no tenerla en v1). |
| `document_type` | `varchar(12)` | NOT NULL | Igual catálogo que `users`. |
| `document_number` | `varchar(20)` | NOT NULL | Documento del paciente. |
| `first_name` | `varchar(120)` | NOT NULL | Nombres. |
| `last_name` | `varchar(120)` | NOT NULL | Apellidos. |
| `birth_date` | `date` | NOT NULL | Fecha de nacimiento. |
| `legal_guardian_user_id` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Responsable legal cuando aplica. |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Alta. |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Modificación. |

**Restricciones**

- `uq_patients_document`: `UNIQUE (document_type, document_number)`.
- `ck_patients_guardian`: `legal_guardian_user_id IS NULL OR legal_guardian_user_id <> user_id`.

**Índice**: `ix_patients_user_id` sobre `(user_id)`.

---

### 2.9 `representations` — Representación autorizada

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador. |
| `patient_id` | `uuid` | FK `patients(id)` ON DELETE RESTRICT, NOT NULL | Representado. |
| `representative_user_id` | `uuid` | FK `users(id)` ON DELETE RESTRICT, NOT NULL | Representante. |
| `status` | `representation_status` | NOT NULL, DEFAULT `PENDIENTE` | Ver transiciones. |
| `starts_at` | `timestamptz` | NULL | Inicio de vigencia (al aprobar). |
| `ends_at` | `timestamptz` | NULL | Fin de vigencia. |
| `requested_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Solicitante. |
| `granted_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Agente que aprobó. |
| `revoked_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Quien revocó. |
| `revoked_at` | `timestamptz` | NULL | Momento de revocación. |
| `rejection_reason` | `varchar(240)` | NULL | Motivo del rechazo. |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Alta. |
| `updated_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Modificación. |

**Restricciones**

- `ck_representation_window`: `ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at`.
- `ck_representation_approved`: `status <> 'ACTIVA' OR (starts_at IS NOT NULL AND granted_by IS NOT NULL)`.
- `ck_representation_revoked`: `status <> 'REVOCADA' OR revoked_at IS NOT NULL`.
- `ck_representation_rejected`: `status <> 'RECHAZADA' OR rejection_reason IS NOT NULL`.
- `uq_representation_active`: índice único parcial
  `UNIQUE (patient_id, representative_user_id) WHERE status = 'ACTIVA'`.
- No autodelegación: `representative_user_id <> (SELECT user_id FROM patients WHERE id = patient_id)`
  se valida en el caso de uso (no como CHECK, porque cruza tablas).
- No delegación en cadena: el solicitante debe ser el paciente, su responsable legal o un agente de
  admisión; un representante no puede solicitar una representación (FR-019).

**Índices**

- `ix_representations_representative` sobre `(representative_user_id, status)`.
- `ix_representations_patient` sobre `(patient_id, status)`.
- `ix_representations_expiry` sobre `(ends_at)` parcial `WHERE status = 'ACTIVA'`.

**Transiciones**

```text
PENDIENTE --(aprobar, agente de admisión)--> ACTIVA
PENDIENTE --(rechazar, agente de admisión)--> RECHAZADA
ACTIVA    --(revocar, paciente | responsable legal | admin)--> REVOCADA
ACTIVA    --(ends_at alcanzado, job diario)--> VENCIDA
```

Estados terminales: `RECHAZADA`, `REVOCADA`, `VENCIDA`. Ninguna transición reactiva una
representación terminal: se debe crear una nueva solicitud.

**Propagación de revocación**: al pasar a `REVOCADA`, se escribe `representation:{id}` en la lista
de revocación de Redis con TTL igual al máximo de vida de sesión. Los guards consultan Redis en
cada request; el límite de propagación es 60 segundos (SC-003).

---

### 2.10 `representation_scopes` — Alcance otorgado

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `representation_id` | `uuid` | FK `representations(id)` ON DELETE CASCADE |
| `scope_code` | `representation_scope` | NOT NULL: `CITAS`, `RESULTADOS`, `DATOS_PERSONALES` |
| PK compuesta | `(representation_id, scope_code)` | |

El representante solo puede ejecutar acciones cuyo permiso tenga `scope_type = 'REPRESENTED'` y
cuyo recurso esté cubierto por los `scope_code` activos.

---

### 2.11 `representation_evidence` — Evidencia documental

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador. |
| `representation_id` | `uuid` | FK `representations(id)` ON DELETE CASCADE, NOT NULL | Representación. |
| `object_key` | `text` | NOT NULL, UNIQUE | Ruta en MinIO (`representations/{id}/{uuid}.pdf`). |
| `mime_type` | `varchar(100)` | NOT NULL, CHECK en (`application/pdf`, `image/jpeg`, `image/png`) | Tipo. |
| `sha256` | `char(64)` | NOT NULL | Integridad. |
| `size_bytes` | `bigint` | NOT NULL, CHECK `> 0 AND <= 10485760` | Máximo 10 MiB. |
| `uploaded_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Quien subió. |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Alta. |

**Regla**: el binario vive en MinIO. La API solo emite URLs prefirmadas de 15 minutos y audita
cada emisión como `EVIDENCE_ACCESS`.

---

### 2.12 `audit_events` — Evento de auditoría (append-only)

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador del evento. |
| `sequence` | `bigserial` | NOT NULL, UNIQUE | Orden total de la cadena. |
| `event_type` | `varchar(64)` | NOT NULL | Catálogo cerrado (ver abajo). |
| `actor_user_id` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Usuario responsable (nulo si es anónimo). |
| `actor_roles` | `text[]` | NOT NULL, DEFAULT `'{}'` | Roles vigentes al momento. |
| `action` | `varchar(80)` | NOT NULL | Acción ejecutada. |
| `resource_type` | `varchar(40)` | NOT NULL | `SESSION`, `USER`, `REPRESENTATION`, `AUDIT`, `EVIDENCE`, `REPORT`. |
| `resource_id` | `varchar(64)` | NULL | Identificador del recurso. |
| `result` | `audit_result` | NOT NULL | `SUCCESS`, `DENIED`, `ERROR`. |
| `ip_origin` | `inet` | NOT NULL | IP observada. |
| `user_agent` | `varchar(400)` | NULL | Agente de usuario. |
| `occurred_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | UTC. |
| `metadata` | `jsonb` | NOT NULL, DEFAULT `'{}'` | Datos adicionales sin información clínica. |
| `prev_hash` | `char(64)` | NULL | Hash del evento anterior de la cadena. |
| `hash` | `char(64)` | NOT NULL, UNIQUE | `SHA-256(canonical_event || prev_hash)`. |

**Catálogo de `event_type`**

`LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGIN_BLOCKED`, `LOGOUT`, `SESSION_EXPIRED`,
`SESSION_REVOKED`, `SESSION_REUSE_DETECTED`, `PASSWORD_RESET_REQUESTED`,
`PASSWORD_RESET_COMPLETED`, `PASSWORD_CHANGED`, `ACCESS_DENIED`, `CLINICAL_DATA_ACCESS`,
`ACCOUNT_CREATED`, `ACCOUNT_STATUS_CHANGED`, `ROLE_ASSIGNED`, `ROLE_REVOKED`,
`REPRESENTATION_REQUESTED`, `REPRESENTATION_APPROVED`, `REPRESENTATION_REJECTED`,
`REPRESENTATION_REVOKED`, `REPRESENTATION_EXPIRED`, `EVIDENCE_ACCESS`, `AUDIT_QUERY`,
`AUDIT_SCOPE_GRANTED`, `AUDIT_SCOPE_REVOKED`, `REPORT_STATUS_CHANGED`.

**Inmutabilidad**

```sql
REVOKE UPDATE, DELETE, TRUNCATE ON audit_events FROM app_role;
GRANT INSERT, SELECT ON audit_events TO app_role;
GRANT USAGE, SELECT ON SEQUENCE audit_events_sequence_seq TO app_role;
```

- Sin `UPDATE` ni `DELETE` para el rol de aplicación (FR-024, C-004).
- La cadena de hash detecta alteraciones hechas por un superusuario.
- La verificación periódica recalcula `hash` desde `sequence = 1` y reporta el primer desvío.

**Índices**

- `ix_audit_actor_time` sobre `(actor_user_id, occurred_at DESC)`.
- `ix_audit_resource_time` sobre `(resource_type, resource_id, occurred_at DESC)`.
- `ix_audit_type_time` sobre `(event_type, occurred_at DESC)`.
- `ix_audit_occurred` sobre `(occurred_at DESC)`.
- `ix_audit_metadata` GIN sobre `metadata`.

**Regla de retención**: mínimo 5 años (R-015). La purga, si se habilita por política legal, se hace
por partición y nunca por `DELETE` desde la API.

---

### 2.13 `auditor_scopes` — Alcance del auditor

| Columna | Tipo | Restricciones | Descripción |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | PK | Identificador. |
| `auditor_user_id` | `uuid` | FK `users(id)` ON DELETE CASCADE, NOT NULL | Auditor. |
| `scope_type` | `auditor_scope_type` | NOT NULL | `MODULE` o `PATIENT`. |
| `scope_ref` | `varchar(64)` | NOT NULL | Código de módulo o `patient_id`. |
| `granted_by` | `uuid` | FK `users(id)` ON DELETE SET NULL, NULL | Administrador que otorgó. |
| `granted_at` | `timestamptz` | NOT NULL, DEFAULT `now()` | Otorgamiento. |
| `revoked_at` | `timestamptz` | NULL | Revocación. |

**Restricciones**

- `uq_auditor_scope_active`: índice único parcial
  `UNIQUE (auditor_user_id, scope_type, scope_ref) WHERE revoked_at IS NULL`.
- `ck_auditor_scope_ref`: si `scope_type = 'PATIENT'`, `scope_ref` debe ser un UUID válido.

**Regla**: un auditor sin alcances activos no puede consultar ningún evento (FR-025, C-010).

---

### 2.14 `outbox` — Transactional Outbox

| Columna | Tipo | Restricciones |
| :--- | :--- | :--- |
| `id` | `uuid` | PK |
| `event_type` | `varchar(64)` | NOT NULL (`PASSWORD_RESET_EMAIL`, `SECURITY_ALERT_EMAIL`) |
| `payload` | `jsonb` | NOT NULL |
| `status` | `outbox_status` | NOT NULL, DEFAULT `PENDING` (`PENDING`, `PROCESSING`, `SENT`, `FAILED`) |
| `attempts` | `smallint` | NOT NULL, DEFAULT 0 |
| `next_attempt_at` | `timestamptz` | NOT NULL, DEFAULT `now()` |
| `created_at` | `timestamptz` | NOT NULL, DEFAULT `now()` |
| `processed_at` | `timestamptz` | NULL |
| `last_error` | `text` | NULL |

**Índice**: `ix_outbox_pending` sobre `(next_attempt_at)` parcial `WHERE status IN ('PENDING','PROCESSING')`.

**Regla**: el worker usa `SELECT ... FOR UPDATE SKIP LOCKED`, reintentos exponenciales
(1 min, 5 min, 15 min, 1 h, 6 h) y marca `FAILED` tras 5 intentos. Una falla de SMTP no revierte la
transacción de negocio (Regla 10).

---

## 3. Matriz fija Rol–Permiso (seed)

### 3.1 Permisos

| Código | Recurso | Acción | Alcance |
| :--- | :--- | :--- | :--- |
| `session:create` | session | create | GLOBAL |
| `session:read:self` | session | read | SELF |
| `session:revoke:self` | session | revoke | SELF |
| `session:revoke:any` | session | revoke | GLOBAL |
| `password:change:self` | password | change | SELF |
| `patient:read:self` | patient | read | SELF |
| `patient:read:represented` | patient | read | REPRESENTED |
| `patient:read:assigned` | patient | read | ASSIGNED |
| `patient:manage` | patient | manage | GLOBAL |
| `appointment:read:self` | appointment | read | SELF |
| `appointment:read:represented` | appointment | read | REPRESENTED |
| `appointment:manage` | appointment | manage | GLOBAL |
| `lab_result:write` | lab_result | write | ASSIGNED |
| `imaging_study:write` | imaging_study | write | ASSIGNED |
| `report:read:assigned` | report | read | ASSIGNED |
| `report:read:self` | report | read | SELF |
| `report:read:represented` | report | read | REPRESENTED |
| `report:validate` | report | validate | ASSIGNED |
| `report:sign` | report | sign | ASSIGNED |
| `user:manage` | user | manage | GLOBAL |
| `role:assign` | role | assign | GLOBAL |
| `representation:request:self` | representation | request | SELF |
| `representation:approve` | representation | approve | GLOBAL |
| `representation:revoke:self` | representation | revoke | SELF |
| `audit:read:scoped` | audit | read | SCOPED |
| `audit:scope:manage` | audit_scope | manage | GLOBAL |

### 3.2 Matriz

| Rol | Permisos |
| :--- | :--- |
| `PACIENTE` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:self`, `appointment:read:self`, `report:read:self`, `representation:request:self`, `representation:revoke:self` |
| `REPRESENTANTE` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:represented`, `appointment:read:represented`, `report:read:represented` |
| `AGENTE_ADMISION` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:manage`, `appointment:manage`, `representation:approve` |
| `LABORATORIO` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:assigned`, `lab_result:write` |
| `IMAGENES` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:assigned`, `imaging_study:write` |
| `VALIDADOR` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:assigned`, `report:read:assigned`, `report:validate` |
| `MEDICO` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `patient:read:assigned`, `report:read:assigned`, `report:validate`, `report:sign` |
| `ADMINISTRADOR` | `session:create`, `session:read:self`, `session:revoke:self`, `session:revoke:any`, `password:change:self`, `user:manage`, `role:assign`, `audit:scope:manage` |
| `AUDITOR` | `session:create`, `session:read:self`, `session:revoke:self`, `password:change:self`, `audit:read:scoped` |

**Notas de diseño**

- `ADMINISTRADOR` **no** recibe permisos clínicos: la separación de funciones impide que administre
  cuentas y lea resultados a la vez.
- `AUDITOR` **no** recibe `patient:read:*`: solo consulta metadatos de auditoría dentro de su
  alcance, nunca el contenido clínico.
- `REPRESENTANTE` no recibe `representation:request:self`: no hay delegación en cadena (FR-019).
- `AGENTE_ADMISION` no puede aprobar representaciones de las que sea representante; se valida en el
  caso de uso.

---

## 4. Vistas y consultas de soporte

### 4.1 `v_audit_visible`

Vista que filtra `audit_events` según los alcances activos del auditor. La API nunca consulta
`audit_events` directamente para un auditor; usa esta vista con `auditor_user_id = $1`.

```sql
CREATE VIEW v_audit_visible AS
SELECT e.*
FROM audit_events e
WHERE EXISTS (
  SELECT 1 FROM auditor_scopes s
  WHERE s.auditor_user_id = current_setting('app.auditor_user_id')::uuid
    AND s.revoked_at IS NULL
    AND (
      (s.scope_type = 'MODULE' AND e.resource_type = s.scope_ref)
      OR (s.scope_type = 'PATIENT' AND e.metadata->>'patient_id' = s.scope_ref)
    )
);
```

### 4.2 `v_active_representation`

```sql
CREATE VIEW v_active_representation AS
SELECT r.*
FROM representations r
WHERE r.status = 'ACTIVA'
  AND (r.starts_at IS NULL OR r.starts_at <= now())
  AND (r.ends_at IS NULL OR r.ends_at > now());
```

---

## 5. Reglas de integridad transversales

1. **Todo timestamp se persiste en UTC** (`timestamptz`). La interfaz convierte a America/Lima.
2. **Ningún binario en la BD**: solo `object_key`, `mime_type`, `sha256`, `size_bytes`.
3. **Auditoría append-only**: `REVOKE UPDATE, DELETE, TRUNCATE` para el rol de aplicación.
4. **Sesiones y representaciones revocadas** se publican en Redis con TTL; la BD es la fuente de
   verdad.
5. **Bloqueo optimista** en `users` mediante `version`; conflicto devuelve `409`.
6. **Unicidad de cuenta** por documento y por correo (parcial).
7. **Último administrador** protegido por transacción, no por trigger.
8. **`pgvector`** queda habilitado en la instancia, pero esta feature no crea embeddings; se usará
   en `007-asistente-rag`.
9. **Borrado**: no se eliminan usuarios ni representaciones; se cambia de estado. Las sesiones
   expiradas se archivan a los 30 días.
10. **Datos personales mínimos** (FR-031): solo documento, nombres, correo, teléfono, estado y
    metadatos de auditoría.
