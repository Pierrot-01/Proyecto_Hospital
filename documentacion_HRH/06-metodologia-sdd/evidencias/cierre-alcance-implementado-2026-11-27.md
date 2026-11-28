# Informe de Cierre Documental del Alcance Implementado — Proyecto_HRH

**Fecha:** 27 de noviembre de 2026  
**Institución:** Hospital Regional Docente de Las Mercedes (Chiclayo) — Proyecto HRA (IS-488 Arquitectura de Software · UNSCH)  
**Advertencia obligatoria:** Aprobar todas las compuertas y pruebas locales con servicios Docker de prueba (`hhrh_test`, Redis DB 1, MinIO, MailHog) **NO** declara el sistema listo para producción ni terminado en su totalidad.

---

## A. Alcance Implementado y Verificado Localmente

1. **Identidad, RBAC, Sesiones y Gobierno de Cuentas (`Feature 001`):**
   - Autenticación con cookies `HttpOnly; SameSite=Strict`, CSRF por sesión, `@OptionalAuth()` tolerante a cookies revocadas/expiradas en `GET /auth/csrf`, recuperación/primer acceso con token de un solo uso vía Outbox/MailHog, y protección atómica del último administrador (`IdentityDrizzleUnitOfWork` + `SELECT ... FOR UPDATE`).
   - Gestión administrativa en `/app/admin/users`: creación en `INACTIVO`, edición de `firstName`/`lastName`/`email`/`phone` (`UpdateUserRequest`), activación (rechazo `422` sin correo), desactivación, bloqueo administrativo (`BLOQUEADO`), desbloqueo (`POST /users/:id/unlock`), asignación de roles y revocación efectiva de sesiones (`401` inmediato en Redis DB 1).
   - Representaciones legales (`/app/representations`, migración `0013`): aprobación con constancia documental, rechazo, revocación inmediata en Redis y separación estricta de alcances (`CITAS` vs `RESULTADOS`).
   - Bitácora forense inmutable (`/app/audit`, `ADR-011`, `pg_advisory_xact_lock(748292)` y rol `hhrh_app` append-only).
2. **Reserva de Citas (`Feature 002`) y Programación Médica (`Feature 003`):**
   - Reserva/cancelación transaccional con Outbox y auditoría (`T046`/`T047`), concurrencia real `201`/`409`, datos reales de paciente titular/representado en `AppointmentsController.list` (`404` sin filtración para ajenos).
   - Gestión de especialidades, vinculación de médicos (`CMP`), configuración de turnos semanales, bloqueos/desbloqueos por fuerza mayor (`/app/admin/schedules`), invalidación inmediata de caché Redis `cache:availability:*` e invariancia explícita a la zona horaria institucional `America/Lima` (`hospital-time.ts`, `HorarioMedico`, `ConsultarDisponibilidadUseCase`, `AvailabilityController`) verificada bajo `TZ=UTC` y `TZ=America/Lima`.
3. **Circuito Interno de Diagnósticos (`Features 004, 005 y 006`):**
   - El hospital incorpora únicamente resultados propios (informes externos excluidos y archivados por decisión de Jhony del `2026-11-27`).
   - Carga multipart real (`@fastify/multipart`) de laboratorio e imágenes (`004`), rectificación pre-validación con `expectedVersion`, revisión/aprobación HMAC/rechazo médico conservando motivo previo al médico y ocultándolo al paciente (`005`), y entrega segura MinIO con URL prefirmada, visor Canvas 2:1 y descarga con `AbortController` (`006`).
4. **Limpieza Diferida Segura de Borradores Huérfanos en MinIO (`T032`–`T036`):**
   - Migraciones `0014_storage_cleanup_candidates.sql` y `0015_storage_cleanup_lease_token.sql` (`claim_token`), registro duradero transaccional en `RectificarResultadoDiagnosticoUseCase`, procesador por lotes acotados (`ProcesarLimpiezaBorradoresUseCase` con `FOR UPDATE SKIP LOCKED`, propiedad de lease por `claim_token`, verificación y borrado atómicos bajo `pg_advisory_xact_lock` en `verifyUnreferencedAndRun` sin ventana TOCTOU, validación estricta de `bucket`, `markResolvedByKeys` acotado a `bucket + objectKey` y `status = 'PENDING'` salvo `claim_token` explícito, idempotencia `ALREADY_ABSENT` y backoff exponencial) y diagnóstico de solo lectura para objetos históricos (`DiagnosticarObjetosHistoricosMinioUseCase`, sin borrado automático).
   - Verificado en `apps/api/test/integration/storage-cleanup.spec.ts` (**13/13 escenarios reales** contra `hhrh_test` y MinIO, incluyendo intercalación TOCTOU `9A`/`9B`, propiedad de lease `A → vence → B → A`, rechazo de bucket distinto, aislamiento de `markResolvedByKeys` por bucket y convivencia segura con candidato `PROCESSING` de otro trabajador).

---

## B. Funciones o Verificaciones Todavía Pendientes (Sin Ocultar Tareas `[ ]`)

1. **`Feature 001` — Portada Pública `P00` y Libro de Reclamaciones (`F001-UI-03` a `F001-UI-07`):** Pendiente verificación de fuentes institucionales (trayectoria, fecha de fundación, servicios e imágenes), URL oficial del Libro de Reclamaciones, implementación de portada pública `P00`, integración de maqueta Stitch y pruebas de navegación portada ↔ login en escritorio/móvil.
2. **`Feature 001` — `T106`:** Script/comando puntual `pnpm --filter @hhrh/web test:e2e -- login` (aunque el flujo de login real está cubierto transversalmente por los 3 E2E en Chromium: `first-access.spec.ts`, `diagnostics-workflow.spec.ts` y `admin-audit-representations.spec.ts`).
3. **`Feature 003` — `T026`–`T028` (estructura de componentes):** Toda la funcionalidad está implementada y verificada en Chromium dentro de `apps/web/src/features/schedules/pages/schedules-admin-page.tsx`; permanecen sin separar únicamente los archivos modales Radix individuales (`schedule-form-dialog.tsx`, `block-schedule-dialog.tsx`) si se exigiera esa descomposición exacta.
4. **Integraciones externas fuera de v1 (`RC07`):** Verificador externo de filiación (RENIEC/padrón nominal) derivado a revisión presencial de Admisión; informes de otras instituciones excluidos expresamente por el Director.

---

## C. Despliegue Institucional (Pendiente)

- Infraestructura administrada de producción: PostgreSQL 16 con respaldos automáticos y pruebas de restauración, Redis con persistencia/TLS, MinIO/S3 institucional con políticas de retención/replicación.
- Seguridad de transporte y secretos: HTTPS/TLS con certificados institucionales, gestión y rotación de secretos (`JWT`, `HMAC`, credenciales DB/MinIO/SMTP), cabeceras de seguridad y endurecimiento de red.
- Mensajería real: servidor SMTP institucional (sustituyendo MailHog) con SPF/DKIM/DMARC y monitoreo de eventos `FAILED` en `outbox` y `storage_cleanup_candidates`.

---

## D. Feature 007 — Asistente RAG (Aplazada Expresamente)

Permanece fuera del cierre actual conforme al orden acordado:
- Tareas pendientes en `specs/007-asistente-rag/tasks.md`: `T014`–`T018`, `T020`, `T026`–`T030` y `COR-03` (corpus institucional oficial aprobado, modelo de embeddings semánticos, gateways LLM/embeddings y widget frontend).

---

## Evidencia Exacta del Cierre de Calidad (2026-11-27)

Entorno de pruebas aislado: PostgreSQL `hhrh_test` (`127.0.0.1:5432`), Redis DB `1` (`127.0.0.1:6379`), MinIO (`127.0.0.1:9000`), MailHog (`127.0.0.1:1025`).

| Compuerta / Comando exacto | Código | Suites | Aprobadas | Fallidas | Omitidas | Detalle |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| `pnpm build` | `0` | — | — | — | — | `contracts`, `api` y `web` (`225` módulos) |
| `pnpm typecheck` | `0` | — | — | — | — | 0 errores en los 3 workspaces |
| `pnpm --filter @hhrh/api typecheck:test` | `0` | — | — | — | — | 0 errores en `tsconfig.test.json` |
| `pnpm lint` | `0` | — | — | — | — | **0 errores, 0 advertencias** |
| `pnpm depcruise` | `0` | — | — | — | — | **0 violaciones** (`246` módulos, `1091` deps) |
| `pnpm openapi:check` y `pnpm --filter @hhrh/contracts openapi:lint` | `0` | — | — | — | — | OpenAPI 3.0.3 sincronizado y válido |
| `pnpm --filter @hhrh/contracts test` | `0` | `2` | `10` | `0` | `0` | Esquemas Zod |
| `TZ=UTC pnpm test:coverage` | `0` | `36` | `272` | `0` | `0` | Cobertura `v8` (`all: true`): **87.76% Stmts, 86.02% Branch, 81.46% Funcs, 87.76% Lines** (umbrales `80/70/80/80`) |
| `TZ=America/Lima` (unitarias citas/programación) | `0` | `7` | `39` | `0` | `0` | Invariancia temporal `America/Lima` vs `UTC` |
| `$env:INTEGRATION_TESTS='1'; $env:IDENTITY_BROWSER_TESTS='1'; $env:DIAGNOSTICS_BROWSER_TESTS='1'; $env:ADMIN_BROWSER_TESTS='1'; pnpm --filter @hhrh/api test -- test/integration` | `0` | `16` | `106` | `0` | `0` | Corrida integral previa al refuerzo TOCTOU/lease/bucket + **3 E2E reales en Chromium** (`first-access.spec.ts`, `diagnostics-workflow.spec.ts`, `admin-audit-representations.spec.ts`) |
| `pnpm --filter @hhrh/api exec vitest run ...` (unitarias diagnósticos y migraciones) | `0` | `7` | `73` | `0` | `0` | Post-refuerzo `0015`/TOCTOU/lease/bucket (incluye `database-migration-runner` 15 migraciones) |
| `$env:INTEGRATION_TESTS='1'; pnpm --filter @hhrh/api test -- test/integration/storage-cleanup.spec.ts test/integration/diagnostics-workflow.spec.ts test/integration/diagnostics-authorization.spec.ts test/integration/storage-minio.spec.ts` | `0` | `4` | `45` | `0` | `0` | Post-corrección `markResolvedByKeys` / `0015` / TOCTOU / lease / bucket (`storage-cleanup` **13/13**, `diagnostics-workflow` **18/18**, `diagnostics-authorization` **10/10**, `storage-minio` **4/4**) |

**Nota:** Tras las correcciones de limpieza MinIO (`0015_storage_cleanup_lease_token.sql` y `markResolvedByKeys` acotado por `bucket` + `claim_token`/`PENDING`), se ejecutaron `typecheck`, `typecheck:test`, `lint`, `depcruise`, `7` suites unitarias de diagnósticos/migraciones (**73/73**) y las `4` suites de integración real afectadas (**45/45**); la corrida integral previa había alcanzado **388 aprobadas (`0` fallidas, `0` omitidas)**.

---

## Instrucciones Operativas de Limpieza Diferida y Recuperación

Referencia completa en [diseno-limpieza-diferida-minio-2026-11-27.md](../decisiones/diseno-limpieza-diferida-minio-2026-11-27.md):
1. **Operación normal:** `ProcesarLimpiezaBorradoresUseCase` procesa lotes acotados (`limit <= 100`) con `FOR UPDATE SKIP LOCKED` y arrendamiento `locked_until` de 5 minutos (desactivado en `NODE_ENV=test`).
2. **Recuperación tras caída o indisponibilidad de MinIO/PostgreSQL:** Al reiniciar el servicio o expirar `locked_until`, los candidatos `PENDING`/`PROCESSING` vencidos se retoman automáticamente. Los candidatos en `FAILED` (tras `max_attempts = 10`) se inspeccionan vía SQL sobre `storage_cleanup_candidates` y se reencolan manualmente tras verificar conectividad sin borrar nunca archivos referenciados.
3. **Objetos históricos previos a `0014`:** Ejecutar `DiagnosticarObjetosHistoricosMinioUseCase.ejecutar({ prefix, maxObjects })` (solo lectura) para obtener el reporte `HISTORICAL_UNTRACKED` y validar manualmente antes de registrar cualquier candidato puntual.
