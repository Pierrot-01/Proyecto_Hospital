# Verificación Integral y Corrección Ordenada — Features 004, 005 y 006 (2026-11-26)

**Proyecto:** Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados — Hospital Regional Docente de Las Mercedes (`Proyecto_HRH`)  
**Fecha de verificación vigente:** 2026-11-26  
**Alcance:** Flujo integrado de backend entre **004 (Carga de resultados)**, **005 (Validación médica)** y **006 (Entrega segura en MinIO)** contra servicios reales (`PostgreSQL 16/pgvector`, `Redis 7`, `MinIO`, `MailHog`), incluyendo contratos OpenAPI 3.0.3 / Zod, streaming `@fastify/multipart`, transaccionalidad obligatoria y control de conflictos concurrentes.  
**Estado de la entrega:** Pendiente de auditoría independiente de Codex. No declara cerrado el backend completo ni todo el sistema.

---

## 1. Roles, Estados y Política de Versiones / Concurrencia

### 1.1 Roles Autorizados y Exclusiones RBAC
Conforme a `.specify/memory/constitution.md` (Principio II), `0006_seed_roles_permissions.sql` y `specs/004..006/spec.md`:
- `LABORATORIO`: Carga (`POST /api/v1/diagnostics/laboratory/results`) y rectifica borradores (`PUT /api/v1/diagnostics/laboratory/results/:id/file`) exclusivamente en `multipart/form-data` sobre estudios `LABORATORIO`.
- `IMAGENES`: Carga (`POST /api/v1/diagnostics/imaging/studies`) y rectifica borradores (`PUT /api/v1/diagnostics/imaging/studies/:id/file`) exclusivamente en `multipart/form-data` sobre estudios `IMAGENES` (informe PDF + hasta 3 imágenes JPEG/PNG).
- `VALIDADOR` / `MEDICO`: Consulta bandeja pendiente (`GET /api/v1/diagnostics/validation/pending`), previsualiza informes/placas (`GET /api/v1/diagnostics/validation/:id/preview`, TTL 300 s) y aprueba o rechaza estudios (`POST /api/v1/diagnostics/validation/:id/validate`). Exige profesional activo en `doctors` con colegiatura `CMP` válida (`422` si carece de ella).
- `PACIENTE` / `REPRESENTANTE`: Lista (`GET /api/v1/diagnostics/results/patient/:patientId`) y descarga (`GET /api/v1/diagnostics/results/:id/download`, `GET /api/v1/diagnostics/results/:id/assets/:assetId/download`, TTL 900 s) únicamente sobre estudios `VALIDADO` del titular (`patients.user_id === actor.id` no nulo) o representado con vínculo `ACTIVA` vigente y alcance `RESULTADOS`.
- `ADMINISTRADOR`, `AGENTE_ADMISION`, `AUDITOR`: Excluidos terminantemente del acceso asistencial a informes e imágenes diagnósticas (`403 Forbidden`).

### 1.2 Discrepancia de Transporte y Decisión Aplicada (Paso 1)
- **Hallazgo:** `specs/004-carga-resultados-laboratorio/spec.md` (§4.2), `plan.md` (§1.2, §2, §3 Regla VII, §7 Fase 4, ratificado el `2026-11-15`) y `tasks.md` (`T022`) exigen explícitamente carga por streaming mediante `@fastify/multipart` (`multipart/form-data`). El código previo recibía JSON con `fileBase64` / `reportBase64` sin existir ADR ni decisión aprobada que exceptuara `multipart/form-data`.
- **Consumidores analizados:** `apps/web` aún no implementa los clientes ni vistas de las features 004–006 (`T027–T030` pendientes); los únicos consumidores eran las suites `diagnostics-controllers.spec.ts` y `diagnostics-workflow.spec.ts`.
- **Resolución aplicada:**
  1. Se instaló y registró `@fastify/multipart` (`8.3.1`, `throwFileSizeLimit: false`, tope `10 MiB` por archivo) manteniendo `bodyLimit = 1 MiB` para cargas JSON generales.
  2. Se implementó `diagnostics-multipart.parser.ts` consumiendo streams multipart con cálculo de `SHA-256` en vuelo, validación de magic bytes (`%PDF`, JPEG, PNG), coherencia MIME, límite de 3 imágenes y drenaje limpio ante excesos (`413` / `415` / `422`). Solicitudes no multipart reciben `415 Unsupported Media Type`.
  3. Se formalizó el contrato OpenAPI 3.0.3 canónico en `specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml` (sincronizado en `packages/contracts/openapi/diagnostics-api.openapi.yaml` y validado con `openapi:generate`, `openapi:check` y `openapi:lint`) junto con todos los esquemas Zod compartidos en `packages/contracts/src/diagnostics/diagnostics.schemas.ts`.
  4. **Nota sobre rutas REST:** Los endpoints implementados y documentados bajo contrato OpenAPI siguen el espacio de nombres modular `/api/v1/diagnostics/{laboratory|imaging|validation|results}/*` (frente a los nombres preliminares `/lab/results` o `/:id/approve` esbozados en tablas iniciales de `plan.md`). Dado que no existe consumidor externo previo y todos los controladores, pruebas y el contrato OpenAPI 3.0.3 están unificados bajo `/api/v1/diagnostics/*`, se deja constancia expresa de esta nomenclatura canónica.

### 1.3 Garantía Transaccional Obligatoria (`DiagnosticsUnitOfWork` — Paso 2)
- En los cinco casos de uso que escriben estado (`CargarResultadoLaboratorioUseCase`, `CargarEstudioImagenesUseCase`, `RectificarResultadoDiagnosticoUseCase`, `AprobarResultadoUseCase` y `RechazarResultadoUseCase`), `DiagnosticsUnitOfWork` (`DIAGNOSTICS_UNIT_OF_WORK`) es una **dependencia obligatoria** sin `@Optional()`, sin rutas alternativas sobre repositorios sueltos, sin `Outbox` simulados (`Promise.resolve()`) y sin condicionales `NODE_ENV === 'test'`.
- Si falta `DIAGNOSTICS_UNIT_OF_WORK`, el contenedor de NestJS falla en tiempo de inicialización antes de ejecutar cualquier carga o consulta de escritura (verificado en prueba de integración `5.D`).

### 1.4 Política de Versiones, Claves S3 por Operación y Consistencia MinIO/PostgreSQL (Paso 3)
- **No existe transacción distribuida ACID entre MinIO y PostgreSQL.** La consistencia se garantiza combinando:
  1. **Claves S3 únicas por operación (`operationId = randomUUID()`):** Cada carga o rectificación escribe en `lab/{patientId}/{resultId}/{operationId}-report.pdf` o `imaging/{patientId}/{resultId}/{operationId}-{report.pdf|asset-N.ext}`. Ninguna operación reutiliza claves derivadas únicamente de `resultId + nextVersion`, eliminando sobrescrituras en MinIO y borrados cruzados.
  2. **Control optimista de versión (`expectedVersion`) + serialización transaccional:** Todo contrato de rectificación exige `expectedVersion` entero $\ge 1$ (y `ValidateReportSchema` lo soporta opcionalmente). Dentro de `DiagnosticsDrizzleUnitOfWork` (`pg_advisory_xact_lock(hashtextextended(resultId, 0))` + `748292`), el caso de uso relee el registro actual en PostgreSQL, verifica `estado !== 'VALIDADO'` y `actual.version === expectedVersion`, incrementa `version` y ejecuta `UPDATE ... WHERE status <> 'VALIDADO' AND version = expectedVersion`, respondiendo `409 Conflict` ante cualquier cambio concurrente o informe ya validado.
  3. **Separación estricta entre compensación pre-commit y limpieza post-commit:** El bloque `try/catch` compensatorio en `RectificarResultadoDiagnosticoUseCase.ejecutar()` abarca **exclusivamente** la subida de los objetos nuevos (`uploadedByThisOp`) y `this.unitOfWork.execute(...)`. En cuanto PostgreSQL confirma el commit, la ejecución abandona definitivamente ese `try/catch`; por estructura léxica y de tiempo de ejecución, ningún error posterior al commit puede activar compensación sobre `uploadedByThisOp`.
  4. **Limpieza post-commit aislada y tolerante a fallos (`limpiarBorradoresSustituidosPostCommit`):** Se ejecuta fuera del `try/catch` pre-commit, excluye siempre `uploadedByThisOp` y las claves vigentes en `diagnostic_results` / `diagnostic_study_assets`, y encapsula tanto las consultas auxiliares (`findById`, `findAssetsByResultId`) como cada `storage.deleteFile(oldKey)` para registrar `[cleanup-warning]` mediante `Logger.warn` sin invalidar el resultado confirmado ni tocar jamás los archivos nuevos vigentes.
- **Aclaración metodológica sobre ejecución de pruebas:** La opción `fileParallelism: false` en `apps/api/vitest.config.ts` cuando `INTEGRATION_TESTS=1` se utiliza exclusivamente para evitar que los arneses de `OutboxWorker` de distintos archivos reclamen mensajes ajenos en la tabla compartida `outbox`; **no constituye ni se presenta como prueba de concurrencia**. La seguridad concurrente se demuestra mediante solicitudes paralelas (`Promise.all`) sincronizadas con barreras deterministas dentro de `diagnostics-workflow.spec.ts` (§5.A, §5.B, §5.C1 y §5.C2).

---

## 2. Historial y Matriz de Hallazgos Corregidos (2026-11-26)

### 2.1 Entrega Inicial E2E (2026-11-26 — Sesión 2, 257 unitarias / 82 integración / 6 contratos)
Se resolvieron: (1) ausencia de `@Inject(...)` en controladores diagnósticos; (2) violación de FK `doctors(id)` en `RechazarResultadoUseCase`; (3) desbordamiento `VARCHAR(64)` en `audit_events.resource_id` al descargar imágenes clave; (4) introducción inicial de `DiagnosticsDrizzleUnitOfWork`; (5) verificación `statObject` (`404`/`502`) en `MinioStorageAdapter`; y (6) exclusión RBAC de `AUDITOR` y `AGENTE_ADMISION` junto con ocultamiento de `RECHAZADO` al paciente.

### 2.2 Corrección Ordenada de Tres Pendientes Críticos (2026-11-26 — Sesión 3, 259 unitarias / 87 integración / 10 contratos)

| # | Hallazgo | Causa Raíz | Corrección Aplicada | Archivos Principales | Prueba que lo Acredita |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | Discrepancia de transporte (`JSON/Base64` vs `@fastify/multipart`) y ausencia de contratos OpenAPI para rectificación/preview | Los controladores leían `fileBase64`/`reportBase64` en JSON sin excepción SDD aprobada y faltaba especificación OpenAPI 3.0.3 para 004–006 | Registro de `@fastify/multipart`, parser streaming `diagnostics-multipart.parser.ts` con SHA-256 en vuelo, retiro de workaround `bodyLimit` 35 MiB, contratos Zod completos y `diagnostics-api.openapi.yaml` validado por `openapi:check`/`openapi:lint` | `diagnostics-api.openapi.yaml`, `diagnostics.schemas.ts`, `generate-openapi.ts`, `lint-openapi.ts`, `security.plugins.ts`, `diagnostics-multipart.parser.ts`, `laboratory.controller.ts`, `imaging.controller.ts` | `diagnostics.schemas.spec.ts`, `diagnostics-controllers.spec.ts` (10 tests), `diagnostics-workflow.spec.ts` (§1–§5 multipart real + rechazo `415` a JSON) |
| 2 | Transacciones opcionales y rutas de respaldo sin `DiagnosticsUnitOfWork` | Los casos de uso de escritura tenían `@Optional()` en `DIAGNOSTICS_UNIT_OF_WORK` y un fallback sobre repositorios directos con `Outbox` ficticio | Eliminación total de `@Optional()`, repositorios directos de escritura y Outbox ficticios en los 5 casos de uso de modificación; validación estricta al inicializar NestJS; dobles explícitos de `DiagnosticsUnitOfWork` en pruebas unitarias | `cargar-resultado-laboratorio.usecase.ts`, `cargar-estudio-imagenes.usecase.ts`, `rectificar-resultado.usecase.ts`, `aprobar-resultado.usecase.ts`, `rechazar-resultado.usecase.ts`, `diagnostics-use-cases.spec.ts` | `diagnostics-use-cases.spec.ts` y `diagnostics-workflow.spec.ts` (§4 rollbacks + §5.D fallo DI previo a escrituras) |
| 3 | Carrera entre rectificaciones y aprobaciones concurrentes | `nextVersion` y las claves MinIO se calculaban antes del candado transaccional, permitiendo colisión de clave S3, pérdida silenciosa de cambios y borrado del archivo ganador en compensación | Claves S3 únicas por `operationId` (`UUID`), campo contractual `expectedVersion`, relectura de estado/versión dentro de `DiagnosticsUnitOfWork` + guarda SQL `WHERE status <> 'VALIDADO' AND version = expectedVersion`, compensación limitada a `uploadedByThisOp` y protección post-commit de claves vigentes | `rectificar-resultado.usecase.ts`, `aprobar-resultado.usecase.ts`, `rechazar-resultado.usecase.ts`, `diagnostics.drizzle-repository.ts`, `validation.controller.ts` | `diagnostics-workflow.spec.ts` (§5.A dos rectificaciones simultáneas, §5.B fallo + éxito concurrentes, §5.C1 gana aprobación, §5.C2 gana rectificación) |

### 2.3 Corrección de Integridad de Archivos Post-Commit en Rectificación (2026-11-26 — Sesión 4, Vigente)

- **Naturaleza del cambio:** **Corrección de defecto de implementación** (no constituye un cambio funcional ni de requisitos SDD).
- **Hallazgo:** En `apps/api/src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase.ts`, un único bloque `try/catch` abarcaba tanto la subida y confirmación transaccional (`this.unitOfWork.execute`) como las consultas posteriores al commit (`readRepo.findById`, `readRepo.findAssetsByResultId`) y el bucle de limpieza de borradores anteriores.
- **Causa raíz:** Si `readRepo.findById` o `readRepo.findAssetsByResultId` lanzaba una excepción después de haberse confirmado el commit en PostgreSQL, el flujo saltaba al `catch` compensatorio y eliminaba `uploadedByThisOp` en MinIO, destruyendo los archivos nuevos que PostgreSQL ya referenciaba como versión vigente.
- **Requisitos SDD relacionados:**
  - `.specify/memory/constitution.md` — **Principio I (Integridad Clínica y Veracidad de Datos)** y **Regla Operativa 6** (preservación estricta de referencias a binarios médicos, hash `SHA-256` y trazabilidad).
  - `specs/004-carga-resultados-laboratorio/spec.md` — **US1.4**, **US1.5**, **US2.3**, **US2.4** y **§4.2** (integridad de punteros MinIO y `SHA-256` en carga y rectificación de borradores).
  - `specs/005-validacion-medica/spec.md` — **US1.2** y **US2.1** (disponibilidad íntegra del binario rectificado para previsualización y sellado `HMAC-SHA256` sobre el `SHA-256` vigente).
  - `specs/006-entrega-resultados-minio/spec.md` — **§5 Casos Borde** (prevención de desincronización donde el metadato existe en PostgreSQL pero el binario desaparece del bucket `hospital-diagnostics`).
- **Corrección aplicada:**
  1. **Etapa 1 (Pre-commit, líneas 164–285):** El bloque `try { ... } catch (error)` encierra exclusivamente `storage.uploadFile(...)` para `uploadedByThisOp` y `await this.unitOfWork.execute(...)`. Ante cualquier fallo antes del commit, compensa únicamente `uploadedByThisOp` y relanza el error original sin ocultarlo. Al resolverse `unitOfWork.execute`, el bloque `try` finaliza de forma definitiva.
  2. **Etapa 2 (Post-commit, líneas 287–353):** `limpiarBorradoresSustituidosPostCommit(...)` corre fuera del `try/catch` pre-commit. Excluye explícitamente `uploadedByThisOp`, captura fallos de `readRepo.findById` y `readRepo.findAssetsByResultId` registrando `[cleanup-warning]` en `Logger.warn` (omitiendo la limpieza de borradores antiguos si no puede releerse el estado post-commit), captura fallos individuales de `storage.deleteFile(oldKey)` con `Logger.warn`, y retorna el `RectifyDiagnosticResultResponse` confirmado.
- **Pruebas reales añadidas:**
  - Unitaria: `diagnostics-use-cases.spec.ts` (escenarios A, B, C y D sobre `RectificarResultadoDiagnosticoUseCase`).
  - Integración contra PostgreSQL (`hhrh_test`) y MinIO (`hospital-diagnostics`) en `diagnostics-workflow.spec.ts` (§6):
    - `6.A`: Fallo inyectado en `findById` post-commit $\rightarrow$ versión 2 persiste en PostgreSQL, PDF nuevo permanece íntegro en MinIO (`bytes` + `SHA-256`), `0` llamadas a `deleteFile`, advertencia registrada.
    - `6.B`: Fallo inyectado en `findAssetsByResultId` post-commit en estudio `IMAGENES` $\rightarrow$ versión 2 e imagen clave persisten en PostgreSQL y MinIO (`bytes` + `SHA-256`), `0` llamadas a `deleteFile`, advertencia registrada.
    - `6.C`: Fallo inyectado en `deleteFile` sobre informe e imagen previos sustituidos $\rightarrow$ advertencias registradas, archivos nuevos jamás pasados a `deleteFile`, posterior validación médica (`200`) y descarga por paciente verificada byte a byte.
    - `6.D`: Fallo inyectado dentro de la transacción antes del commit $\rightarrow$ rollback a versión 1 en PostgreSQL, compensación exclusiva de los 2 objetos nuevos fallidos en MinIO y preservación íntegra de los archivos v1 anteriores.

---

## 3. Comandos Ejecutados y Resultados Vigentes (2026-11-26)

| Verificación | Comando Exacto | Código Salida | Resultado |
| :--- | :--- | :---: | :--- |
| Compilación API y contratos | `pnpm --filter @hhrh/api build` | `0` | 0 errores (`@hhrh/contracts` + `nest build`) |
| Sincronía OpenAPI 3.0.3 | `pnpm --filter @hhrh/contracts openapi:check` | `0` | `openapi:check OK` (`auth-api` + `diagnostics-api`) |
| Linter OpenAPI 3.0.3 | `pnpm --filter @hhrh/contracts openapi:lint` | `0` | `openapi:lint OK` |
| Pruebas de contratos | `pnpm --filter @hhrh/contracts test` | `0` | **2 suites, 10 aprobadas, 0 fallidas, 0 omitidas** |
| Typecheck monorepo | `pnpm typecheck` | `0` | 0 errores en `@hhrh/contracts`, `@hhrh/api`, `@hhrh/web` |
| Typecheck API producción | `pnpm --filter @hhrh/api typecheck` | `0` | 0 errores |
| Typecheck pruebas API | `pnpm --filter @hhrh/api typecheck:test` | `0` | 0 errores |
| Linter código | `npx eslint apps/api packages/contracts` | `0` | 0 errores, 0 advertencias |
| Control arquitectónico | `pnpm depcruise` | `0` | 0 violaciones (`239` módulos, `1021` dependencias) |
| Pruebas unitarias API | `pnpm --filter @hhrh/api test -- test/unit` | `0` | **34 suites, 260 aprobadas, 0 fallidas, 0 omitidas** *(+1 prueba de regresión A/B/C/D en `diagnostics-use-cases.spec.ts` frente a las 259 previas)* |
| Pruebas integración reales | `$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration` | `0` | **12 suites, 91 aprobadas, 0 fallidas, 0 omitidas** *(+4 pruebas reales `6.A`, `6.B`, `6.C`, `6.D` en `diagnostics-workflow.spec.ts` [18/18] frente a las 87 previas)* |

---

## 4. Pendientes y Limitaciones Fuera de Alcance

1. **Depuración diferida de borradores sustituidos huérfanos en MinIO:** Si después del commit falla una consulta auxiliar de verificación o falla `deleteFile` sobre un borrador antiguo reemplazado, el sistema preserva por diseño el resultado vigente y emite `[cleanup-warning]`, quedando el objeto antiguo sin referenciar en `hospital-diagnostics` hasta una tarea operativa/programada de recolección de objetos huérfanos (fuera del alcance de esta corrección).
2. **Frontend React 19 (`apps/web`):** Permanecen pendientes de desarrollo las tareas de interfaz de usuario de las features 004 (`T027–T030`), 005 (`T020–T024`, `F005-UI-01..03`) y 006 (`T018–T022`).
3. **Informes externos excluidos (decisión de Jhony, 2026-11-27):** el portal solo entrega resultados propios del hospital. Propuesta archivada; no se implementa ni queda como bloqueo pendiente. Esta actualización es documental, no una nueva ejecución de pruebas ni una función implementada.
4. **Feature 007 (Asistente RAG):** Sin cambios en esta entrega; permanece parcialmente implementada a la espera de modelo institucional y corpus verificado.
