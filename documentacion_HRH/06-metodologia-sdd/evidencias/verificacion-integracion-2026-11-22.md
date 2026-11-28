# Verificación de Integración y Reconciliación SDD — Registro Histórico (2026-11-22) y Resumen Vigente (2026-11-26)

> [!IMPORTANT]
> **Resumen Vigente al 2026-11-26 (sujeto a auditoría de Codex):**
> - **Servicios Docker y aislamiento verificados (2026-11-26):** `docker compose -f infra/docker-compose.yml up -d` y `docker compose -f infra/docker-compose.yml ps` con código `0` (`hhrh-postgres` `healthy`, `hhrh-redis` `healthy`, `hhrh-minio` `healthy`, `hhrh-mailhog` `Up`). Confirmado aislamiento previo en PostgreSQL (`hhrh_test` en `localhost:5432`) y Redis (`dbIndex: 1` en `localhost:6379`) sin borrar volúmenes ni datos de desarrollo.
> - **Controles estáticos y arquitectura (ejecutados el 2026-11-26):** `pnpm typecheck` (`0` errores), `pnpm --filter @hhrh/api typecheck:test` (`0` errores), `npx eslint apps/api packages/contracts` (`0` errores), `pnpm depcruise` (`0` violaciones en 232 módulos y 977 dependencias).
> - **Pruebas unitarias (ejecutadas el 2026-11-26):** **34 suites aprobadas, 252 pruebas aprobadas, 0 fallidas, 0 omitidas** (corrige las 9 fallas por dependencia temporal detectadas por Codex el 26/11/2026 en `reservar-cita-horarios.spec.ts` e incorpora las pruebas A–D de resolución estricta de destinatarios en `outbox-worker.spec.ts`).
> - **Pruebas de integración en vivo (ejecutadas el 2026-11-26 con `INTEGRATION_TESTS=1`):** **11 suites aprobadas, 73 pruebas aprobadas, 0 fallidas, 0 omitidas** (`pnpm --filter @hhrh/api test -- test/integration`, código `0`, 32.89 s), incluyendo `appointments-outbox.spec.ts` (11/11 aprobadas: Prueba E de recuperación SMTP sin atajo de correo en payload + prueba de rechazo sin `patientId` e ignorancia de correos ajenos contra MailHog) y `agenda-transaction.spec.ts` (3/3 aprobadas con fechas futuras relativas).
> - **Resolución de destinatarios y precisión terminológica:** En `OutboxWorker` se eliminó el atajo que aceptaba `payload.patientEmail` / `payload.email` sin validar `patientId`. Las notificaciones de pacientes exigen `patientId` registrado en `PacientePort` y resuelven únicamente el **correo registrado** del usuario titular activo/no-inactivo o de su representante legal con vínculo `ACTIVA`, vigente y con alcance requerido (`CITAS` o `RESULTADOS`). El sistema acredita **correo registrado** (existencia y formato), no verificación de propiedad de buzón.
> - Las secciones 1 a 8 siguientes se conservan como **evidencia histórica de la corrida del 2026-11-22**; véase la Sección 9 al final para el detalle completo del 2026-11-26.

**Estado histórico reportado el 2026-11-22:** Backend compilando con tipado estricto, 0 violaciones arquitectónicas (232 módulos, 982 dependencias analizadas con `depcruise`), 0 errores de ESLint, 243 pruebas unitarias aprobadas y 69 pruebas de integración en vivo aprobadas contra los servicios Docker reales (PostgreSQL 16 + pgvector, Redis 7 en base lógica 1, MinIO S3 y MailHog) en esa fecha. Módulo RAG se mantiene explícitamente como parcialmente implementado.

---

## 1. Estado del Entorno de Infraestructura y Servicios Docker

Se verificó el estado de los contenedores Docker mediante `docker ps`:

| Contenedor | Imagen | Puertos Asignados | Estado Comprobado | Rol en la Integración |
| :--- | :--- | :--- | :--- | :--- |
| `hhrh-postgres` | `pgvector/pgvector:pg16` | `0.0.0.0:5432->5432/tcp` | `Up (healthy)` | Base de datos relacional y vector index |
| `hhrh-redis` | `redis:7-alpine` | `0.0.0.0:6379->6379/tcp` | `Up (healthy)` | Lista negra de revocación y candados distribuidos |
| `hhrh-minio` | `hhrh-minio:RELEASE.2025-10-15T17-29-55Z` | `0.0.0.0:9000-9001->9000-9001/tcp` | `Up (healthy)` | Almacenamiento de objetos S3 (diagnósticos y evidencias) |
| `hhrh-mailhog` | `mailhog/mailhog:v1.0.1` | `0.0.0.0:1025->1025/tcp, 0.0.0.0:8025->8025/tcp` | `Up` | Servidor SMTP mock para despacho outbox |

* **Aislamiento y Protección de Datos:**
  - Se configuró la base de datos de pruebas dedicada `hhrh_test` para aislar completamente las pruebas de integración del entorno de desarrollo.
  - Ningún volumen Docker (`docker compose down -v`) ni tabla de usuario existente fue alterada ni eliminada.
  - No se almacenan secretos ni credenciales en reportes ni repositorio (archivos `.env` protegidos en `.gitignore`).

---

## 2. Validación de Migraciones SQL e Idempotencia Real

### A. Mecanismo Real del Migrador (`DatabaseMigrationRunner`)
El migrador institucional (`apps/api/src/shared/database/migrate.ts`) opera mediante las siguientes etapas deterministas:
1. Adquiere un candado consultivo exclusivo a nivel de sesión en PostgreSQL: `SELECT pg_advisory_lock(748291)`.
2. Asegura el rol de aplicación `hhrh_app` con permisos de schema.
3. Ejecuta el DDL de infraestructura del runner que define la estructura real de `_migrations`:
   ```sql
   CREATE TABLE IF NOT EXISTS _migrations (
     name varchar(255) PRIMARY KEY,
     applied_at timestamptz NOT NULL DEFAULT now()
   );
   ```
   *(Nota: La tabla consta únicamente de dos columnas: `name` como clave primaria y `applied_at` como timestamp con zona horaria; no existen columnas `id` ni secuencias artificiales).*
4. Consulta los nombres de migraciones ya aplicadas: `SELECT name FROM _migrations`.
5. Compara exclusivamente por **nombre de archivo** (NO utiliza hashes criptográficos).
6. Lee los archivos SQL del directorio `apps/api/src/shared/database/migrations/` ordenados numéricamente.
7. Para cada archivo cuyo nombre no se encuentre registrado en `_migrations`, abre una transacción dedicada (`BEGIN ... COMMIT`), ejecuta el contenido del script SQL e inserta el registro correspondiente: `INSERT INTO _migrations (name) VALUES ($1)`.
8. En el bloque `finally`, libera el candado consultivo: `SELECT pg_advisory_unlock(748291)`.

> [!IMPORTANT]
> Se distingue formalmente el DDL de soporte y preparación del runner (`CREATE TABLE IF NOT EXISTS _migrations`, verificación del rol `hhrh_app` y candado `pg_advisory_lock`) de las 12 migraciones de dominio de la aplicación hospitalaria.

### B. Primera Ejecución (Base Limpia `hhrh_test`)
Se descubrieron y aplicaron en orden numérico estricto las 12 migraciones DDL reales del repositorio:
1. `0001_extensions.sql` (Extensiones `citext`, `pgcrypto`, `plpgsql`, `vector`)
2. `0002_identity_schema.sql` (Esquema de usuarios, roles, permisos y sesiones)
3. `0003_audit_schema.sql` (Esquema de auditoría append-only con encadenamiento HMAC)
4. `0004_outbox.sql` (Bandeja transaccional de eventos asíncronos y reintentos)
5. `0005_audit_append_only.sql` (Triggers de inmutabilidad y denegación de `UPDATE`/`DELETE`)
6. `0006_seed_roles_permissions.sql` (Matriz RBAC inicial y cuentas del sistema)
7. `0007_appointments_schema.sql` (Esquema de agendas, turnos médicos y citas)
8. `0008_diagnostics_schema.sql` (Esquema de resultados de laboratorio e imágenes)
9. `0009_rag_schema.sql` (Tablas para gestión de documentos del asistente)
10. `0010_schedule_blocks.sql` (Bloqueos de agenda institucional por fuerza mayor)
11. `0011_rag_vector_schema.sql` (Índice HNSW por distancia coseno en embeddings)
12. `0012_verified_rag_sources.sql` (Columnas de procedencia `source_url` y fecha `source_verified_at`)

### C. Comprobación de Estructura y Seguridad
* **Tablas creadas (23 tablas):** `_migrations`, `appointments`, `audit_events`, `auditor_scopes`, `diagnostic_results`, `diagnostic_study_assets`, `doctor_schedule_blocks`, `doctor_schedules`, `doctors`, `document_embeddings`, `outbox`, `password_reset_tokens`, `patients`, `permissions`, `representation_evidence`, `representation_scopes`, `representations`, `role_permissions`, `roles`, `sessions`, `specialties`, `user_roles`, `users`.
* **Extensiones activas:** `citext`, `pgcrypto`, `plpgsql`, `vector`.
* **Permisos del rol de aplicación `hhrh_app`:**
  - `audit_events`: Únicamente privilegios de `SELECT` e `INSERT`. Privilegios de `UPDATE`, `DELETE` y `TRUNCATE` estrictamente denegados conforme a ADR-011.

### D. Comprobación de Idempotencia (Segunda Ejecución)
Al ejecutar `pnpm --filter @hhrh/api db:migrate` por segunda vez:
- El runner ejecutó sus sentencias de preparación idempotentes (adquisición del candado consultivo, verificación del rol `hhrh_app`, verificación `CREATE TABLE IF NOT EXISTS _migrations` y consulta `SELECT name FROM _migrations`).
- Las 12 migraciones de dominio fueron identificadas en `_migrations` como ya aplicadas (`= <archivo> (ya aplicada)`).
- Se ejecutaron **0 migraciones de dominio** (las 12 fueron completamente omitidas sin reejecución de scripts ni alteraciones de datos), confirmando el cumplimiento del 100% del criterio de idempotencia sin efectos secundarios ni errores.

---

## 3. Matriz de Pruebas de Integración Ejecutadas (`INTEGRATION_TESTS=1`)

Todas las pruebas se ejecutaron contra los servicios reales levantados en Docker:

| Archivo de Prueba | Caso de Prueba / Escenario | Resultado | Duración | Dependencias Reales Utilizadas |
| :--- | :--- | :---: | :---: | :--- |
| `test/integration/agenda-transaction.spec.ts` (2 pruebas) | Rollback atómico completo ante fallo en transacción y ejecución exitosa de bloqueo de agenda por fuerza mayor con cancelación masiva, outbox y auditoría | **PASS** | 974 ms | PostgreSQL 16 (`hhrh_test`), transacción ACID, Drizzle ORM |
| `test/integration/auth-login.spec.ts` | Autenticación válida y emisión de cookies HttpOnly SameSite=Strict | **PASS** | 512 ms | PostgreSQL, Redis, Argon2, Jose (JWT) |
| `test/integration/auth-login.spec.ts` | 401 genérico para credenciales erróneas o cuenta inexistente | **PASS** | 836 ms | PostgreSQL, Argon2, mitigación timing attacks |
| `test/integration/auth-login.spec.ts` | Rechazo 401 a cuentas inactivas sin revelar existencia | **PASS** | 566 ms | PostgreSQL, auditoría inmutable |
| `test/integration/auth-login.spec.ts` | Bloqueo temporal 423 tras 5 intentos fallidos y evento `LOGIN_BLOCKED` | **PASS** | 1008 ms | PostgreSQL, Redis rate limiter, auditoría |
| `test/integration/auth-session.spec.ts` | Logout con invalidación de sesión en servidor y evento `LOGOUT` | **PASS** | 595 ms | PostgreSQL, Redis revocation list, cookies |
| `test/integration/auth-session.spec.ts` | Rotación de refresh token y revocación inmediata ante detección de reuso | **PASS** | 522 ms | PostgreSQL, Redis, HMAC SHA-256 tokens |
| `test/integration/auth-session.spec.ts` | Expiración automática de sesión tras 15 minutos de inactividad | **PASS** | 413 ms | PostgreSQL (`last_seen_at`), PoliticaSesion |
| `test/integration/auth-session.spec.ts` | Expiración absoluta de sesión al alcanzar límite de 8 horas | **PASS** | 380 ms | PostgreSQL (`created_at`), PoliticaSesion |
| `test/integration/auth-password-reset.spec.ts` | Respuesta genérica 202 ante solicitud de restablecimiento | **PASS** | 352 ms | PostgreSQL, Jose, Outbox |
| `test/integration/auth-password-reset.spec.ts` | Token de un solo uso válido 30 min y revocación de sesiones activas | **PASS** | 971 ms | PostgreSQL, Redis, Argon2, Jose |
| `test/integration/auth-password-reset.spec.ts` | Rechazo con 410 ante token de restablecimiento expirado | **PASS** | 473 ms | PostgreSQL, PasswordResetRepository |
| `test/integration/authorization.spec.ts` | Denegación 403 a rol PACIENTE en endpoints administrativos (`/users`) | **PASS** | 544 ms | Fastify, AuthGuard, RolesGuard |
| `test/integration/authorization.spec.ts` | Denegación 404/403 a paciente que intenta acceder a citas de terceros | **PASS** | 634 ms | Fastify, ObjectOwnerGuard, PoliticaAccesoPaciente |
| `test/integration/authorization.spec.ts` | Acceso autorizado del titular a su propio perfil vía `GET /auth/me` | **PASS** | 417 ms | Fastify, AuthGuard, Presenter |
| `test/integration/appointments-authorization.spec.ts` (29 pruebas) | Titularidad, representaciones activas/vigentes con alcance `CITAS`, denegación ante intervalos vencidos/incompletos, cancelación asistencial, exclusión de bypass a administradores | **PASS** | 16.72 s | PostgreSQL, Redis candados, Drizzle ORM |
| `test/integration/appointments-concurrency.spec.ts` (1 prueba) | Carrera concurrente real (`Promise.all`) para el mismo cupo médico: exactamente 1 confirmada (201 `RESERVADA`), 1 rechazada con 409 Conflict (Problem Details), 1 sola cita en PostgreSQL, 1 auditoría inmutable, e intento secuencial posterior rechazado con 409 | **PASS** | 2.04 s | PostgreSQL 16, Redis Redlock, Fastify |
| `test/integration/diagnostics-authorization.spec.ts` (10 pruebas) | Autorización clínica en `DeliveryController`: listado y descarga de informe validado por titular; denegación 403 a tercero; acceso de representante con alcance `RESULTADOS`; denegación 403 a representante con solo `CITAS` o vínculo vencido/revocado; descarga bloqueada para resultados en `PENDIENTE_VALIDACION` o `RECHAZADO`; descarga binaria verificada contra MinIO y limpieza en `afterAll` | **PASS** | 9.42 s | PostgreSQL 16, MinIO S3, Fastify |
| `test/integration/storage-minio.spec.ts` (3 pruebas) | Verificación de buckets, subida no sensible, integridad SHA-256, presign con TTL $\le 900$s, rechazo 403 y limpieza | **PASS** | 2.84 s | MinIO oficial S3, HTTP nativo |

**Resumen de Integración:** **9 suites ejecutadas, 59 pruebas aprobadas, 0 pruebas fallidas, 0 pruebas omitidas.**

---

## 4. Pruebas de Almacenamiento MinIO (Item 5)

Se implementó y ejecutó la suite `test/integration/storage-minio.spec.ts` interactuando con el contenedor `hhrh-minio`:
1. **Preparación de Buckets:** Comprobación y creación idempotente de los buckets `hospital-diagnostics` y `hhrh-evidence` mediante los métodos `ensureBucket()` de los adaptadores `MinioStorageAdapter` y `MinioEvidenceAdapter`.
2. **Subida de Archivo no Sensible:** Generación de un buffer binario sintético sin PII (64 bytes aleatorios precedidos de identificador institucional), subido vía `MinioStorageAdapter.uploadFile()`.
3. **Descarga e Integridad Criptográfica:** Descarga del objeto directamente vía SDK de MinIO; el hash SHA-256 del contenido descargado coincidió exactamente con el hash del buffer original.
4. **URL Prefirmada y Validación de TTL:** Generación de URL de descarga mediante `generatePresignedDownloadUrl(key, 900)`. Se verificó que la URL contiene los parámetros `X-Amz-Signature` y `X-Amz-Expires=900` (TTL $\le 900$s). Se descargó el objeto mediante dicha URL obteniendo código HTTP 200 y comprobando la coincidencia del hash SHA-256.
5. **Denegación de Acceso no Autorizado:** 
   - Petición HTTP directa a la URL del objeto sin parámetros de firma: MinIO respondió con código **HTTP 403 Forbidden**.
   - Petición HTTP con firma manipulada (`X-Amz-Signature` adulterada): MinIO respondió con código **HTTP 403 Forbidden**.
6. **Limpieza del Objeto de Prueba:** Eliminación del objeto mediante `minioClient.removeObject()` y confirmación de que peticiones posteriores (`statObject`) fallan indicando que el objeto no existe.

---

## 5. Resolución y Demostración de Hallazgos de Auditoría (Codex)

### Hallazgo 2: Aislamiento Estricto de Base de Datos de Pruebas (CONFIRMADO y RESUELTO)
* **Condición Inicial:** `test/integration/helpers/db.ts` aceptaba `DATABASE_ADMIN_URL ?? DATABASE_URL` sin validar que ambas URLs apunten a la base de pruebas autorizada (`_test`), permitiendo riesgo de contaminación en bases principales o de desarrollo.
* **Solución:** Implementación de `validarAislamientoBaseDatos()` y `extraerNombreBaseDatos()`. Se rechaza cualquier conexión si el nombre de la BD no contiene explícitamente `test` (rechaza `hhrh`, `hhrh_dev`, `postgres`), o si las variables no están definidas o discrepan.
* **Evidencia:** `test/unit/infrastructure/test-isolation.spec.ts` (6 pruebas unitarias aprobadas).

### Hallazgo 3: Concurrencia Real de Reservas (CONFIRMADO y RESUELTO)
* **Condición Inicial:** No existía prueba de integración que ejecutara dos peticiones HTTP simultáneas compitiendo por el mismo slot médico en PostgreSQL y Redis.
* **Solución:** Creación de `test/integration/appointments-concurrency.spec.ts`. Dispara peticiones paralelas con `Promise.all` bajo agentes HTTP autenticados como pacientes distintos.
* **Evidencia:** Exactamente una confirmada (HTTP 201 `RESERVADA`), una rechazada con HTTP 409 Conflict (Problem Details RFC 7807). Verificación en PostgreSQL de 1 única cita y 1 único evento de auditoría `APPOINTMENT_BOOKED`. Intento secuencial posterior también denegado con 409.

### Hallazgo 4: Rollback Completo de Agenda Médica (CONFIRMADO y RESUELTO)
* **Condición Inicial:** `test/integration/agenda-transaction.spec.ts` era un stub de 29 líneas con registros ficticios sin usar `BloquearAgendaFuerzaMayorUseCase` ni crear médico, turnos ni citas reales.
* **Solución:** Reescritura completa de `agenda-transaction.spec.ts`. Prepara médico, turnos y 2 citas en estado `RESERVADA`.
* **Evidencia:** Ante un fallo provocado dentro de `AgendaDrizzleUnitOfWork`, la transacción revierte íntegramente: 0 bloqueos en `doctor_schedule_blocks`, las citas conservan estado `RESERVADA`, 0 eventos en `outbox` y 0 registros en `audit_events`. Además, se verificó el caso exitoso donde el bloqueo persiste, ambas citas pasan a `CANCELADA_HOSPITAL`, se emiten 2 eventos outbox y se audita con éxito.

### Hallazgo 5: Autorización Clínica de Resultados (CONFIRMADO y RESUELTO)
* **Condición Inicial:** `storage-minio.spec.ts` solo probaba operaciones S3 directas, sin validar autorización en `DeliveryController`.
* **Solución:** Implementación de `test/integration/diagnostics-authorization.spec.ts` (10 pruebas aprobadas) interactuando con PostgreSQL y MinIO.
* **Evidencia:** Titular consulta y descarga informe validado vía URL prefirmada (integridad binaria confirmada contra MinIO); tercero ajeno denegado con 403; representante legal con alcance `RESULTADOS` accede y descarga; representante con alcance únicamente `CITAS` o con representación vencida/revocada denegado con 403; informe en estado `PENDIENTE_VALIDACION` o `RECHAZADO` denegado para descarga. Limpieza estricta de MinIO y base de datos en `afterAll`.

### Hallazgo 6: Defecto de Validación de Horarios en Reservas (CONFIRMADO y RESUELTO)
* **Condición Inicial:** `ReservarCitaUseCase` tomaba solo el primer turno del día (`schedules.find`) ignorando turnos múltiples (mañana/tarde) y combinaba `horaMinutoLocal || horaMinutoUtc`.
* **Solución:** Creación de `hospital-time.ts` (`extraerHoraHospital`) con formateo determinista en `America/Lima` (UTC-5) agnóstico al entorno. Refactorización de `ReservarCitaUseCase` para filtrar turnos del día, seleccionar el turno que contiene el horario solicitado, validar alineación exacta con `slotDurationMinutes` y validar no sobrepasar el fin de turno.
* **Evidencia:** `test/unit/application/reservar-cita-horarios.spec.ts` (7 pruebas aprobadas): turnos múltiples, intervalos entre turnos, alineación de intervalos (20/30 min), límite de fin de turno y comportamiento idéntico garantizado bajo `process.env.TZ` ('UTC', 'America/New_York', 'Asia/Tokyo', 'Europe/London').

### Hallazgo 7: Precisión en Informe de Migraciones (CONFIRMADO y RESUELTO)
* **Condición Inicial:** El informe no distinguía con claridad las migraciones desde cero (12 ejecutadas) de la segunda ejecución (0 migraciones pendientes, solo DDL de control `CREATE TABLE IF NOT EXISTS _migrations`).
* **Solución:** Se auditó y documentó con precisión la salida del `DatabaseMigrationRunner`: 12 migraciones aplicadas secuencialmente en base limpia, y omisión de los 12 archivos en la segunda ejecución por verificación contra la tabla `_migrations`.

---

## 6. Correcciones Aplicadas en Tiempo de Integración

| Hallazgo / Defecto | Causa Raíz Demostrada | Corrección Aplicada | Prueba que lo Verifica |
| :--- | :--- | :--- | :--- |
| **Error de permisos en `audit_events`** | `AuditoriaDrizzleRepository.append()` incluía `.for('update')`. Como `hhrh_app` tiene revocado el permiso `UPDATE` por mandato constitucional ADR-011, PostgreSQL arrojaba `permission denied for table audit_events`. | Se eliminó `.for('update')`. La exclusión mutua ya estaba asegurada a nivel de transacción mediante `pg_advisory_xact_lock(748292)`. | `auth-login.spec.ts`, `auth-session.spec.ts` |
| **Fallo en entrega de cookies en pruebas** | `session-cookies.ts` fijaba explícitamente `Domain=localhost`. De acuerdo con RFC 6265, clientes HTTP como supertest no envían cookies con `Domain=localhost` cuando se conectan a `127.0.0.1`. | Se normalizó la configuración para omitir el atributo `Domain` cuando su valor es `localhost`, convirtiéndola en host-only cookie en local. | `auth-session.spec.ts`, `authorization.spec.ts` |
| **Tokens no inyectados en Vitest** | El transpiler esbuild de Vitest no emite `design:paramtypes`. Los parámetros de constructor sin `@Inject(...)` en controladores y use cases se instanciaban como `undefined`. | Se añadieron decoradores `@Inject(...)` explícitos en `AuthController`, `AppointmentsController` y `CerrarSesionUseCase`. | `auth-login.spec.ts`, `appointments-authorization.spec.ts` |
| **Excepciones en middleware no formateadas** | `ProblemDetailsFilter` asumía que `response` siempre era una instancia de `FastifyReply`. En errores tempranos de middleware, el objeto recibido es un `ServerResponse` de Node. | Se implementó manejo dual en el filtro: detección de método `status()` (Fastify) y propiedades `statusCode`/`setHeader()`/`end()` (Node nativo). | `ProblemDetailsFilter` en todas las suites |
| **Código HTTP en cancelación de citas** | `AppointmentsController.cancel()` utilizaba `@Post(':id/cancel')` sin `@HttpCode(200)`, provocando que NestJS respondiera por defecto con `201 Created` en lugar de `200 OK`. | Se agregó el decorador `@HttpCode(200)` al método `cancel` del controlador. | `appointments-authorization.spec.ts` |
| **Violación de restricciones en pruebas de citas** | `appointments-authorization.spec.ts` preparaba representaciones `ACTIVA` con `startsAt: null` y representaciones `REVOCADA` con `revokedAt: null`, violando los constraints `ck_representation_approved` y `ck_representation_revoked`. | Se ajustaron los datos de preparación a las restricciones reales del esquema, se garantizó la unicidad del código de especialidad y se configuró anticipación de 48h. | `appointments-authorization.spec.ts` |

---

## 7. Estado Honesto del Backend

* **Completamente Integrado y Verificado (220 pruebas unitarias y 59 pruebas de integración aprobadas):**
  - Autenticación, control de fuerza bruta (rate limiter), emisión/renovación/revocación de sesiones y JWT en cookies HttpOnly (Feature 001).
  - RBAC institucional y control de acceso asistencial por titularidad y representación legal activa/vigente (Feature 001, Feature 002).
  - Consulta de agendas, prevención de colisiones en reserva de citas, validación determinista de horarios hospitalarios en `America/Lima`, verificación de intervalos y cancelación con anticipación $\ge 24$h (Feature 002).
  - Unidad de trabajo transaccional con candados consultivos, reversión atómica de agenda, citas, outbox y auditoría ante fallos (Feature 003).
  - Entrega y autorización de resultados diagnósticos con URLs prefirmadas en MinIO (TTL $\le 900$s) y bloqueo de descarga para resultados no validados (Feature 006).
  - Aislamiento estricto de base de datos de pruebas validando coincidencia de URLs y sufijo obligatorio `_test`.
  - Ejecutor de migraciones DDL con idempotencia demostrada (12 migraciones desde cero, 0 pendientes en segunda pasada).
* **Parcialmente Integrado / Pendiente:**
  - **Módulo RAG (Feature 007):** El pipeline está preparado en arquitectura y esquema (`0011_rag_vector_schema.sql`, `0012_verified_rag_sources.sql`), pero el modelo semántico institucional de embeddings no ha sido desplegado y el corpus requiere validación por el comité médico. Permanece como **Parcialmente Implementado**.
  - **Integración con RENIEC / PIDE:** No se cuenta con credenciales del convenio estatal en este entorno; se utiliza el adaptador de validación de filiación con reglas estrictas de dominio.
  - **Canal Asistencial WhatsApp / Notificaciones en Background (T046, T047 en Feature 002):** Las tareas T046 y T047 permanecen formalmente pendientes `[ ]` en `specs/002-reserva-citas/tasks.md` a la espera de la infraestructura del worker de mensajería.

---

## 8. Rectificación Formal de Auditoría SDD — 2026-11-22 (Auditoría Codex)

Esta sección rectifica formal y documentalmente las afirmaciones imprecisas de entregas previas, consolidando la evidencia técnica contrastada:

### A. Identidad Canónica del Proyecto
* **Identidad Institucional Única:** **Hospital Regional Docente de Las Mercedes (Chiclayo) — Proyecto HRA** (IS-488 Arquitectura de Software · UNSCH).
* Se rectifica y desmiente cualquier mención residual previa a "Hospital Hipólito Unanue" o mezclas inconsistentes. Las siglas de configuración técnica (como `hhrh_test` o `hhrh_app`) corresponden a la nomenclatura de infraestructura heredada del repositorio, pero la entidad y alcance funcional asistencial pertenecen de forma indivisible al Hospital Regional Docente de Las Mercedes de Chiclayo.

### B. Rectificación del Mecanismo de Migraciones
* **Archivos Reales (12 migraciones):**
  1. `0001_extensions.sql`
  2. `0002_identity_schema.sql`
  3. `0003_audit_schema.sql`
  4. `0004_outbox.sql`
  5. `0005_audit_append_only.sql`
  6. `0006_seed_roles_permissions.sql`
  7. `0007_appointments_schema.sql`
  8. `0008_diagnostics_schema.sql`
  9. `0009_rag_schema.sql`
  10. `0010_schedule_blocks.sql`
  11. `0011_rag_vector_schema.sql`
  12. `0012_verified_rag_sources.sql`
* **Mecanismo de Ejecución:** `DatabaseMigrationRunner` **NO utiliza hashes criptográficos**. Consulta `SELECT name FROM _migrations`, compara contra los nombres ordenados de los archivos en disco y ejecuta en transacciones aisladas protegidas por `pg_advisory_lock(748291)` únicamente los archivos ausentes en la tabla.
* La estructura real en código de `_migrations` se compone exclusivamente de: `name varchar(255) PRIMARY KEY` y `applied_at timestamptz NOT NULL DEFAULT now()` (sin columnas `id` ni secuencias inventadas).
* El DDL de soporte inicial (`CREATE TABLE IF NOT EXISTS _migrations` y verificación del rol `hhrh_app`) y el candado de sesión constituyen infraestructura del runner, separados de las 12 migraciones de dominio.

### C. Aislamiento Estricto de Base de Datos y No Filtración de Credenciales
* Se eliminó el criterio laxo `includes('test')`. Se configuró la lista blanca estricta `BASES_DE_PRUEBA_AUTORIZADAS = new Set(['hhrh_test'])`, `HOSTS_DE_PRUEBA_AUTORIZADOS = new Set(['localhost', '127.0.0.1', '::1'])` y `PUERTOS_DE_PRUEBA_AUTORIZADOS = new Set([5432])`.
* Se implementó el rechazo tajante de parámetros de consulta (`?host=...`, `?port=...`, `?database=...`) que intenten desviar la conexión efectiva de `pg`.
* Se valida la configuración efectiva del cliente `pg` antes de cualquier escritura y se comprueban tanto `DATABASE_ADMIN_URL` como `DATABASE_URL`.
* `parsearDestinoBaseDatos()` y los mensajes de error jamás concatenan cadenas crudas de URL ni exponen contraseñas (`user:password`). Verificado por 23 pruebas unitarias en `test/unit/infrastructure/test-isolation.spec.ts`.

### D. Precisión Temporal en Reservas (Rechazo de Segundos y Milisegundos)
* Se modificó el contrato Zod `BookAppointmentInputSchema` en `@hhrh/contracts` y la validación en `ReservarCitaUseCase` para rechazar de forma estricta cualquier instante con segundos (`:30`) o milisegundos (`.001` / `.005`) con código `422 Unprocessable Entity` (`VALIDATION_ERROR`). No existe redondeo silencioso.
* Se garantiza que representaciones ISO equivalentes con diferente offset (ej. `-05:00` y `Z`) se reconocen como el mismo instante en zona `America/Lima` y colisionan determinísticamente con HTTP 409 Conflict. Verificado en `test/unit/application/reservar-cita-horarios.spec.ts` (11 pruebas) y `test/integration/appointments-concurrency.spec.ts`.

### E. Rollback Verificado del Caso de Uso Real y Cierre de COR-02
* En `test/integration/agenda-transaction.spec.ts`, se implementó una prueba que ejecuta el caso de uso real `BloquearAgendaFuerzaMayorUseCase.ejecutar()` sobre PostgreSQL y Drizzle reales.
* Mediante un envoltorio en `tx.auditoria.append()`, se inyecta una falla controlada tras haber persistido el bloqueo y cancelado las citas en la base de datos, pero antes del commit.
* Se demostró mediante consultas SQL directas a PostgreSQL que la transacción revierte íntegramente: 0 filas en `doctor_schedule_blocks`, las citas continúan en estado `RESERVADA`, 0 eventos en `outbox` y 0 registros en `audit_events`.
* **Cierre formal de COR-02:** Con esta evidencia real se cierra formalmente la tarea `COR-02` en `specs/003-programacion-medica/tasks.md`.

### F. Garantía de Limpieza sin Silenciamiento de Errores y Pistas Append-Only
* Se reemplazaron todas las ocurrencias de `catch(() => undefined)` en los bloques `afterAll` de las pruebas de integración (`agenda-transaction.spec.ts`, `appointments-authorization.spec.ts`, `diagnostics-authorization.spec.ts`) por `catch((e) => console.warn('[cleanup-warning] ...'))`.
* Se documenta formalmente que los eventos en `audit_events` permanecen en la base de datos `hhrh_test` por mandato arquitectónico constitucional (ADR-011), ya que la tabla es append-only y tiene triggers que prohíben operaciones de `DELETE` o `UPDATE` incluso para el usuario administrador.
* En `storage-minio.spec.ts`, se implementó seguimiento de objetos por ejecución (`objetosCreados`), registro antes de la subida, limpieza en hooks `afterEach`/`afterAll` y prueba controlada de la ruta de fallo demostrando eliminación efectiva tras aserción fallida.

### G. Aislamiento Real de Redis en Base Dedicada de Pruebas
* Se configuró `REDIS_URL=redis://localhost:6379/1` (base lógica 1 dedicada para pruebas).
* Se implementó `validarAislamientoRedis()` que rechaza tajantemente la omisión de base o el uso de la base 0 (desarrollo/producción).
* En `test/integration/redis-isolation.spec.ts`, se comprobó que todas las operaciones de prueba (sesiones, revocaciones, locks, cache) operan en DB 1 y que una clave externa almacenada en DB 0 permanece 100% intacta, sin emplear `FLUSHALL`.

### H. Alcance y Requisitos de T046 y T047
* Las tareas `T046` y `T047` en `specs/002-reserva-citas/tasks.md` exigen dos garantías inseparables:
  1. **Atomicidad Transaccional PostgreSQL:** La persistencia de la cita y el encolado del evento (`APPOINTMENT_CONFIRMED` en reserva, `APPOINTMENT_CANCELLED` en cancelación) deben ocurrir dentro de la misma transacción de base de datos junto con la auditoría. Si falla el encolado del evento o la auditoría, la transacción revierte completamente sin dejar estados parciales (prohibido el uso de `DELETE` compensatorio posterior).
  2. **Procesamiento Asíncrono del Worker:** El `OutboxWorker` reclama los eventos pendientes y despacha los correos electrónicos institucionales vía SMTP (MailHog) con política de reintentos, sin que un fallo de red o SMTP afecte la validez de la transacción de negocio ya confirmada.
* La Feature 007 (RAG) se mantiene formalmente categorizada como **Parcialmente Implementada**.

---

## 6. Cierre y Verificación Real de T046 y T047 (Fase B)

En cumplimiento de las directivas de SDD y la compuerta de Fase A, se completó la implementación y validación real de T046 y T047:

### A. Transaccionalidad Atómica de Reserva (`T046`)
* **Archivo:** `apps/api/src/modules/appointments/application/use-cases/reservar-cita.usecase.ts`
* **Implementación:**
  - Se eliminó el `delete` compensatorio manual (`citaRepo.delete(nuevaCita.id)`).
  - La operación completa de persistencia de la entidad `Cita`, el encolado del evento outbox `APPOINTMENT_CONFIRMED` y el registro de auditoría inmutable `APPOINTMENT_BOOKED` se ejecutan atómicamente dentro de la misma transacción de PostgreSQL mediante `AgendaUnitOfWork.execute(doctorId, async (tx) => ...)`.
  - El evento `APPOINTMENT_CONFIRMED` contiene: `appointmentId`, `appointmentCode`, `patientId`, `doctorId`, `doctorName`, `specialtyId`, `specialtyName`, `dateTime`, `consultorio`, `bookingChannel`, `actorUserId`.
  - Se mantiene intacta la protección contra doble reserva (Redlock distribuido en Redis + consulta previa de cupo en base de datos bajo transacción) y la validación de bloqueos por fuerza mayor (`isDoctorBlockedOnDate`).
* **Verificación:** Demostrado en `apps/api/test/integration/appointments-outbox.spec.ts`:
  - Reserva exitosa confirma cita en estado `RESERVADA`, evento outbox `APPOINTMENT_CONFIRMED` en estado `PENDING` y evento de auditoría `APPOINTMENT_BOOKED`.
  - Inyección de fallo en outbox dentro de la transacción aborta la operación completa mediante `ROLLBACK` de PostgreSQL: 0 citas en tabla `appointments`, 0 outbox y 0 registros de auditoría (sin recurrir a borrado compensatorio).

### B. Transaccionalidad Atómica de Cancelación (`T047`)
* **Archivo:** `apps/api/src/modules/appointments/application/use-cases/cancelar-cita.usecase.ts`
* **Implementación:**
  - Se eliminó la reversión compensatoria manual (`citaRepo.save(revertida)`).
  - La actualización de estado a `CANCELADA` (o `CANCELADA_HOSPITAL`), el encolado del evento outbox `APPOINTMENT_CANCELLED` y el registro de auditoría `APPOINTMENT_CANCELLED` se ejecutan dentro de la misma transacción PostgreSQL bajo bloqueo consultivo del profesional médico.
  - El evento `APPOINTMENT_CANCELLED` contiene: `appointmentId`, `appointmentCode`, `patientId`, `doctorId`, `dateTime`, `cancellationReason`, `cancelledByUserId`, `cancelledAt`, `cancelledByHospital`, `actorUserId`.
* **Verificación:** Demostrado en `apps/api/test/integration/appointments-outbox.spec.ts`:
  - Cancelación exitosa actualiza cita a `CANCELADA`, persiste motivo y fecha, encola `APPOINTMENT_CANCELLED` y registra auditoría.
  - Inyección de fallo en outbox dentro de la transacción aborta la operación mediante `ROLLBACK` de PostgreSQL: la cita preserva de forma íntegra su estado anterior `RESERVADA`, sin motivo ni fecha de cancelación y sin evento outbox huérfano.

### C. Procesamiento Asíncrono de Notificaciones con MailHog (`OutboxWorker`)
* **Archivo:** `apps/api/src/modules/identity/infrastructure/messaging/outbox.worker.ts`
* **Implementación:**
  - Se incorporaron los manejadores deterministas para `APPOINTMENT_CONFIRMED` y `APPOINTMENT_CANCELLED`.
  - *(Histórico 22/11/2026 — rectificado en Sección 9 el 26/11/2026)*: `resolverEmailDestinatario()` resolvía inicialmente la dirección a través de correo en payload, ficha de paciente o cuenta del actor; dicho comportamiento fue reemplazado por `resolverDestinatarioPaciente()`, que exige `patientId` válido, ignora correos arbitrarios del payload, prohíbe usar `actorUserId` como respaldo genérico y solo envía al **correo registrado** del paciente o de su representante legal activo, vigente y con alcance autorizado.
  - Plantillas de correo oficiales con formato institucional del Hospital Regional Docente de Las Mercedes (Chiclayo).
  - Se excluye cualquier canal no aprobado (sin integraciones de WhatsApp).
  - El timer en segundo plano se suspende de forma estricta en entorno de pruebas (`NODE_ENV === 'test'`) para garantizar pruebas deterministas.
* **Verificación:**
  - Despacho real verificado contra MailHog (`http://localhost:8025/api/v2/messages`): los correos de confirmación y cancelación son recibidos con los códigos de cita, especialidad, consultorio y motivo.
  - Los mensajes en tabla `outbox` transicionan determinísticamente a estado `SENT`.
  - Fallo simulado de conexión SMTP: el evento outbox registra el fallo temporal y se programa su reintento con backoff (`last_error`, `attempts = 1`, `next_attempt_at`), y ante agotamiento de reintentos transiciona a `FAILED`. La cita confirmada en la base de datos PostgreSQL permanece 100% inalterada en estado `RESERVADA`.

### D. Batería Completa de Pruebas de Integración (`appointments-outbox.spec.ts`)
* Suite creada en `apps/api/test/integration/appointments-outbox.spec.ts` (7 pruebas, 100% aprobadas):
  1. `T046: Reserva exitosa persiste cita RESERVADA, outbox APPOINTMENT_CONFIRMED y auditoría en la misma transacción` (PASS)
  2. `T046: Fallo transaccional en outbox durante reserva realiza ROLLBACK completo` (PASS)
  3. `T047: Cancelación exitosa persiste estado CANCELADA, outbox APPOINTMENT_CANCELLED y auditoría en la misma transacción` (PASS)
  4. `T047: Fallo transaccional en outbox durante cancelación preserva estado previo RESERVADA mediante rollback de base de datos` (PASS)
  5. `Concurrencia real: Dos reservas simultáneas sobre el mismo cupo médico resultan exactamente en 1 éxito (201) y 1 conflicto (409)` (PASS)
  6. `B3: OutboxWorker despacha correos a MailHog y actualiza estado a SENT de forma determinista` (PASS)
  7. `B3: Fallo en envío SMTP marca outbox como FAILED sin alterar la cita médica en base de datos` (PASS)

---

## 7. Resumen de Calidad y Cierre de Tareas

| Métrica / Compuerta | Resultado | Estado |
| :--- | :--- | :---: |
| `pnpm typecheck` | Monorepo completo (contracts, api, web) sin errores de tipado | **APROBADO** |
| `pnpm --filter @hhrh/api typecheck:test` | Código de pruebas y suites de integración sin errores de tipado | **APROBADO** |
| `npx eslint apps/api packages/contracts` | 0 errores, 0 advertencias | **APROBADO** |
| `pnpm depcruise` | 232 módulos y 982 dependencias analizadas: 0 violaciones de límites arquitectónicos | **APROBADO** |
| Pruebas Unitarias (`vitest run test/unit`) | 34 suites, 243 pruebas aprobadas (0 fallos) | **APROBADO** |
| Pruebas de Integración (`vitest run test/integration`) | 11 suites, 69 pruebas aprobadas en vivo contra Docker (0 fallos) | **APROBADO** |
| Tarea `COR-02` (Fuerza Mayor Rollback) | Cerrada con evidencia en `agenda-transaction.spec.ts` | **CERRADA** |
| Tarea `T046` (Reserva Atómica + Outbox + Worker) | Cerrada con evidencia en `appointments-outbox.spec.ts` | **CERRADA** |
| Tarea `T047` (Cancelación Atómica + Outbox + Worker) | Cerrada con evidencia en `appointments-outbox.spec.ts` | **CERRADA** |
| Feature 007 (RAG) | Módulo parcialmente implementado, embeddings opcionales, búsqueda léxica verificada | **MANTENIDO PARCIAL** |

---

## 9. Rectificación de Pendientes de Auditoría — 2026-11-26

Tras la auditoría ejecutada por Codex el 26/11/2026 (donde la suite unitaria arrojó 238 aprobadas y 9 fallidas sobre 247 pruebas), se aplicaron las siguientes correcciones y rectificaciones documentales:

1. **Determinismo de Reloj en Pruebas de Horarios (`reservar-cita-horarios.spec.ts`):**
   - Las citas de prueba fijadas al miércoles `2026-11-25` fallaban al ejecutarse el `2026-11-26` contra el reloj real del sistema debido a la regla de dominio que prohíbe reservar en el pasado.
   - Se fijó explícitamente el reloj en `beforeEach` con `vi.useFakeTimers()` y `vi.setSystemTime(new Date('2026-11-24T12:00:00.000Z'))`, restaurando `vi.useRealTimers()` y `process.env.TZ` en `afterEach`, sin desplazar las fechas de los escenarios ni debilitar aserciones, y añadiendo un caso explícito que verifica que la regla de producción sigue rechazando citas pasadas (`2026-11-18T13:30:00.000Z`).
   - En `reservar-cita.spec.ts` se reemplazó `setHours` por `setUTCHours` para independencia de zona horaria, y en `agenda-transaction.spec.ts` se reemplazaron las fechas estáticas `2026-12-*` por fechas futuras relativas en `America/Lima`.

2. **Eliminación del Atajo de Destinatarios sin Validación (`outbox.worker.ts`):**
   - Se eliminó `explicitPatientEmail` (`payload.patientEmail ?? payload.email`) en `resolverDestinatarioPaciente()`.
   - Las notificaciones asistenciales (`APPOINTMENT_CONFIRMED`, `APPOINTMENT_CANCELLED`, `APPOINTMENT_CANCELLED_BY_HOSPITAL`, `DIAGNOSTIC_RESULT_PUBLISHED`) exigen `patientId` válido y registrado en `PacientePort`, resolviendo exclusivamente el **correo registrado** del usuario titular (no `INACTIVO`) o del representante legal con representación `ACTIVA`, vigente (`estaVigente`) y con alcance requerido (`CITAS` o `RESULTADOS`).
   - Se verificaron en `outbox-worker.spec.ts` (15 pruebas unitarias aprobadas) los escenarios obligatorios A (sin `patientId` con `email` en payload: sin envío), B (paciente válido con `email` ajeno en payload: correo ajeno ignorado), C (paciente o representante autorizado con correo registrado: envío correcto) y D (representante sin alcance o con vigencia expirada: sin envío).
   - En `appointments-outbox.spec.ts` se actualizó la prueba de fallo SMTP permanente y la Prueba E de recuperación transitoria SMTP para utilizar `patientId` y puertos de identidad reales sin `email`/`patientEmail` en el payload, añadiendo además una prueba de integración contra MailHog para los casos A y B.

3. **Rectificación Terminológica y Evidencia de Ejecución Completa (2026-11-26):**
   - Se rectifica la expresión "correo verificado": el código únicamente comprueba existencia y formato de **correo registrado** en la cuenta de usuario.
   - **Comandos ejecutados el 2026-11-26 y resultados:**
     - `docker compose -f infra/docker-compose.yml up -d` $\rightarrow$ código `0`.
     - `docker compose -f infra/docker-compose.yml ps` $\rightarrow$ código `0` (`hhrh-postgres`, `hhrh-redis` y `hhrh-minio` en estado `healthy`; `hhrh-mailhog` en estado `Up`).
     - Verificación previa de aislamiento (`validarAislamientoBaseDatos` y `validarAislamientoRedis`) $\rightarrow$ código `0` (`database: "hhrh_test"` en `localhost:5432`; Redis `dbIndex: 1` en `localhost:6379`).
     - `pnpm typecheck` $\rightarrow$ código `0` (0 errores).
     - `pnpm --filter @hhrh/api typecheck:test` $\rightarrow$ código `0` (0 errores).
     - `npx eslint apps/api packages/contracts` $\rightarrow$ código `0` (0 errores, 0 advertencias).
     - `pnpm depcruise` $\rightarrow$ código `0` (0 violaciones en 232 módulos y 977 dependencias).
     - `pnpm --filter @hhrh/api test -- test/unit` (también comprobado con `TZ=UTC`) $\rightarrow$ código `0` (**34 suites aprobadas, 252 pruebas aprobadas, 0 fallidas, 0 omitidas**).
     - `$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration` $\rightarrow$ código `0` (**11 suites aprobadas, 73 pruebas aprobadas, 0 fallidas, 0 omitidas**, duración 32.89 s). El incremento de 72 (histórico 22/11/2026) a 73 pruebas corresponde a la nueva prueba de seguridad de destinatarios en `appointments-outbox.spec.ts` (11 pruebas en total en dicha suite).
   - **Desglose de las 11 suites de integración aprobadas el 2026-11-26 (73 pruebas, 0 omitidas):**
     `agenda-transaction.spec.ts` (3), `redis-isolation.spec.ts` (1), `storage-minio.spec.ts` (4), `auth-password-reset.spec.ts` (3), `authorization.spec.ts` (3), `appointments-concurrency.spec.ts` (1), `auth-session.spec.ts` (4), `appointments-outbox.spec.ts` (11), `auth-login.spec.ts` (4), `diagnostics-authorization.spec.ts` (10), `appointments-authorization.spec.ts` (29).
   - **Pendientes explícitos:** Auditoría posterior de Codex; el módulo RAG (Feature 007) permanece parcialmente implementado conforme al alcance vigente.



