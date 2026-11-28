# Diseño SDD y Guía Operativa: Limpieza Diferida Segura de Borradores Huérfanos en MinIO

**Fecha:** 27 de noviembre de 2026  
**Features relacionadas:** `004` (Carga/Rectificación), `005` (Validación Médica), `006` (Entrega MinIO)  
**Principios constitucionales aplicables:** Principio I (integridad clínica/documental), Regla 6 (integridad de archivos vigentes y publicados), Regla 10 (persistencia duradera y reintentos sin infraestructura innecesaria).

---

## 1. Problema y Alcance

Cuando `RectificarResultadoDiagnosticoUseCase` confirma una nueva versión en PostgreSQL, los borradores sustituidos (PDF anterior y/o imágenes anteriores) se intentan eliminar en MinIO en la etapa post-commit. Si ocurre un fallo transitorio de lectura, red o MinIO tras el commit, la nueva versión **debe conservarse íntegra** y el borrador sustituido quedaba sin eliminar en MinIO.

Esta solución reutiliza exclusivamente **PostgreSQL** y **MinIO** ya existentes (sin colas externas ni servicios adicionales).

---

## 2. Modelo de Datos (`0014_storage_cleanup_candidates.sql` + `0015_storage_cleanup_lease_token.sql`)

Tabla `storage_cleanup_candidates`:
- `id` (`uuid PK`), `bucket` (`varchar(100)`), `object_key` (`varchar(255)`), `result_id` (`uuid`, FK `ON DELETE SET NULL`).
- `origin`: `'RECTIFY_POST_COMMIT' | 'UPLOAD_COMPENSATION_FAILED' | 'MANUAL_CANDIDATE'`.
- `status`: `'PENDING' | 'PROCESSING' | 'DELETED' | 'ALREADY_ABSENT' | 'SKIPPED_REFERENCED' | 'FAILED'`.
- `attempts`, `max_attempts` (por defecto `10`), `next_attempt_at`, `locked_until` (arrendamiento de 5 min), `claim_token` (`uuid`, propietario único de cada reclamación), `last_error`, `created_at`, `updated_at`, `processed_at`.
- Índice único parcial `uq_storage_cleanup_active_key` sobre `(bucket, object_key) WHERE status IN ('PENDING', 'PROCESSING')`.
- Índices de verificación rápida sobre `diagnostic_results(report_file_key)` y `diagnostic_study_assets(file_key)`, e índice `ix_storage_cleanup_claim_token` sobre `(id, claim_token)`.

---

## 3. Invariantes de Seguridad y Concurrencia

1. **Registro duradero transaccional:** Al confirmar una rectificación dentro de `DiagnosticsDrizzleUnitOfWork`, las claves sustituidas se registran como `PENDING` en la misma transacción PostgreSQL (excluyendo siempre las claves nuevas `uploadedByThisOp`). Si el proceso cae o falla el borrado inmediato post-commit, el pendiente sobrevive en PostgreSQL.
2. **Sin borrado indiscriminado:** El procesador jamás recorre el bucket para borrar por antigüedad; solo procesa candidatos registrados en `storage_cleanup_candidates` en lotes acotados (`limit`, por defecto `20`, máximo `100`).
3. **Propiedad exclusiva de lease (`claim_token`) y serialización entre procesadores concurrentes:** El reclamo de lotes usa `SELECT ... FOR UPDATE SKIP LOCKED`, asigna un `claim_token = gen_random_uuid()` nuevo en cada reclamación y actualiza `locked_until`. Toda transición posterior (`markCompleted`, `markFailedOrReschedule`, `markRejectedBucket`) se condiciona estrictamente a `WHERE id = $id AND status = 'PROCESSING' AND claim_token = $claim_token`. Adicionalmente, `markResolvedByKeys` (invocada en la limpieza inmediata post-commit de rectificación) exige `bucket + object_key` y actualiza únicamente filas `PENDING` (sin tocar jamás filas `PROCESSING` de otro trabajador salvo que se entregue explícitamente su `claim_token`), dejando que el propietario resuelva el objeto ya borrado como `ALREADY_ABSENT`. Si un procesador A se retrasa, vence su lease y un procesador B reclama el candidato con otro `claim_token`, A nunca puede sobrescribir el estado perteneciente a B.
4. **Protección atómica entre comprobación y borrado (sin ventana TOCTOU):** `verifyUnreferencedAndRun` mantiene abierta una sola transacción PostgreSQL que adquiere `pg_advisory_xact_lock` sobre `bucket:object_key` y sobre `result_id` (el mismo candado que `DiagnosticsDrizzleUnitOfWork`), revalida la propiedad vigente del lease (`claim_token` + `locked_until > now()`), comprueba que `object_key` no esté referenciado en `diagnostic_results.report_file_key` ni `diagnostic_study_assets.file_key`, y **solo mientras retiene dichos candados** ejecuta `deleteFileIfPresent(objectKey, bucket)` y confirma el estado final (`DELETED` / `ALREADY_ABSENT`). Si aparece referencia, marca `SKIPPED_REFERENCED` sin tocar MinIO; si falla PostgreSQL, conserva el objeto y reprograma.
5. **Validación estricta de bucket:** Tanto el procesador como `MinioStorageAdapter.deleteFileIfPresent(key, expectedBucket)` validan explícitamente que `candidate.bucket === configuredBucket`. Candidatos de otro bucket se rechazan marcando `FAILED` (condicionado a `claim_token`) sin borrar ningún objeto ni marcarlo como `DELETED`/`ALREADY_ABSENT`.
6. **Idempotencia en MinIO:** Si el objeto ya no existe (`NotFound` / `NoSuchKey`), se registra `ALREADY_ABSENT` sin error. Si MinIO falla (`502`/timeout), se conserva el objeto y se reprograma `PENDING` con backoff exponencial hasta `max_attempts` (`FAILED`).
7. **Diagnóstico de objetos históricos (solo lectura):** `DiagnosticarObjetosHistoricosMinioUseCase` lista un prefijo acotado en MinIO y clasifica cada objeto en `REFERENCED`, `TRACKED_CANDIDATE` o `HISTORICAL_UNTRACKED` **sin borrar automáticamente** objetos históricos no registrados.

---

## 4. Guía Operativa y Recuperación ante Fallos

- **Ejecución normal:** En entornos no-test (`NODE_ENV !== 'test'`), `ProcesarLimpiezaBorradoresUseCase` procesa lotes acotados periódicamente y libera cualquier lease expirado (`locked_until <= now()`).
- **Recuperación tras caída o reinicio:** Al reiniciar la API, los candidatos `PENDING` o con `locked_until` vencido se reclaman automáticamente sin pérdida de estado.
- **Inspección de candidatos fallidos (`FAILED`):**
  ```sql
  SELECT id, bucket, object_key, result_id, origin, attempts, last_error, updated_at
  FROM storage_cleanup_candidates
  WHERE status = 'FAILED'
  ORDER BY updated_at DESC;
  ```
- **Reencolado manual seguro tras restaurar MinIO:**
  ```sql
  UPDATE storage_cleanup_candidates
  SET status = 'PENDING', attempts = 0, next_attempt_at = now(), locked_until = NULL, updated_at = now()
  WHERE status = 'FAILED' AND id = '<uuid>';
  ```
- **Objetos históricos (`HISTORICAL_UNTRACKED`):** Ejecutar `DiagnosticarObjetosHistoricosMinioUseCase.ejecutar({ prefix, maxObjects })`, validar manualmente que no pertenecen a copias de respaldo ni expedientes externos al alcance y solo registrar candidatos puntuales tras aprobación operativa.
