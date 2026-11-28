# Informe de Auditoría Integral del Sistema Implementado — Proyecto_HRH

**Fecha:** 27 de noviembre de 2026  
**Alcance auditado:** Identidad y RBAC (`001`), Citas Médicas (`002`), Programación Médica (`003`), Carga de Resultados (`004`), Validación Médica (`005`), Entrega Segura MinIO (`006`), Auditoría Inmutable y Frontend conectado (`apps/web`).  
**Exclusiones vigentes:** Informes externos excluidos y archivados por decisión de Jhony (`2026-11-27`); Feature `007` (RAG) reservada para el bloque final.  
**Advertencia de gobernanza:** Aprobar pruebas locales con servicios Docker de prueba **no** declara el sistema listo para producción.

---

## 1. Matriz de Contraste SDD vs. Código y Pruebas

| Dominio / Requisito | Implementación existente | Prueba real ejecutada (2026-11-27) | Defecto o pendiente |
| :--- | :--- | :--- | :--- |
| **001 — Autenticación, CSRF, sesiones, recuperación y primer acceso** | `AuthController`, `auth.api.ts`, cookies `HttpOnly; SameSite=Strict`, Redis DB 1, Outbox SMTP. | `auth-login` (4), `auth-session` (4), `auth-password-reset` (3), `identity-governance` (5 incl. Chromium `first-access.spec.ts`). | **Corregido:** CSRF invalidado tras `login`/`logout`. **Pendiente:** infraestructura institucional (SMTP/TLS/secretos reales). |
| **001 — Gobierno de cuentas y último administrador (`FR-029`)** | `UsersController`, `IdentityDrizzleUnitOfWork` con `SELECT ... FOR UPDATE`. | `identity-governance-and-representations.spec.ts` (carreras concurrentes `200`/`409`), `gestion-usuarios-us5.spec.ts` (7). | Sin defectos críticos abiertos en backend; pantalla admin de usuarios en `apps/web` no montada en `router.tsx`. |
| **001 — Representación legal, alcances y revocación (`FR-015`/`FR-016`)** | `RepresentationsController`, migración `0013`, `representations.api.ts`, `representations-page.tsx`. | `identity-governance` (aprobación con constancia, rechazo, revocación Redis), `appointments-authorization` (29), `diagnostics-authorization` (10), `diagnostics-browser-e2e` (Chromium). | **Corregido:** `asegurarCsrf()` en `representationsApi.revoke()` y error ESLint `no-floating-promises`. **Pendiente:** montar `/app/representations` en `router.tsx`; verificador externo de filiación fuera de v1 (`RC07`). |
| **002 — Citas médicas, turnos, concurrencia y notificaciones (`T046`/`T047`)** | `AppointmentsController`, `ReservarCitaUseCase`, `CancelarCitaUseCase`, `AgendaUnitOfWork`, `OutboxWorker`, `book-appointment-page.tsx`, `my-appointments-page.tsx`. | `appointments-authorization` (29), `appointments-concurrency` (1), `appointments-outbox` (7), `reservar-cita-horarios` (12). | **Corregido:** `asegurarCsrf()` en `book`/`cancel`, ruta `/app/appointments/book` (era 404), filtro de especialidades dinámico por UUID (eran strings fijos `'cardio'`/`'pediatria'`/`'med_gen'`), y 9 errores ESLint. **Abierto (baja):** `AppointmentsController.list` devuelve literales `'Paciente Titular'`/`'DNI'` en vez de consultar `patients`. |
| **003 — Programación médica y bloqueos fuerza mayor** | `AdminSchedulesController`, `BloquearAgendaFuerzaMayorUseCase`, `DesbloquearAgendaUseCase`, `0010_schedule_blocks.sql`. | `agenda-transaction.spec.ts` (3), `bloquear-agenda-fuerza-mayor.spec.ts` (4), `configurar-agenda-semanal.spec.ts` (4). | **Corregido:** `@Inject(...)` explícitos añadidos en `AdminSchedulesController`. **Pendiente:** vista web administrativa de agendas en `apps/web`. |
| **004 — Carga y rectificación de resultados (`T027–T030`)** | `LaboratoryController`, `ImagingController`, `ListarResultadosServicioUseCase`, `RectificarResultadoDiagnosticoUseCase`, `lab-upload-page.tsx`, `imaging-upload-page.tsx`, `accessible-dropzone.tsx`. | `diagnostics-workflow.spec.ts` (18), `diagnostics-browser-e2e.spec.ts` (Chromium), `diagnostics-use-cases.spec.ts` (11), `diagnostics-controllers.spec.ts` (10). | **Corregido:** WCAG `label-content-name-mismatch` en dropzone. **Pendiente:** recolección operativa diferida de borradores huérfanos en MinIO tras fallo post-commit. |
| **005 — Validación médica y motivo previo (`T020–T024`, `F005-UI-01..03`)** | `ValidationController`, `AprobarResultadoUseCase`, `RechazarResultadoUseCase`, `medical-review-inbox-page.tsx`, `radiology-split-view.tsx`, diálogos Radix. | `diagnostics-workflow.spec.ts` (18), `diagnostics-browser-e2e.spec.ts` (Chromium), regresión unitaria motivo previo. | **Corregido:** conservación de `motivoRechazo` tras reenvío para el médico (oculto al paciente) y `z-index` de `.dialog-content` sobre `.dialog-overlay`. |
| **006 — Entrega segura MinIO y visor Canvas (`T018–T022`)** | `DeliveryController` (`contexts`, `patient/:id`, `download`, `assets/:id/download`), `patient-results-page.tsx`, `dependent-switcher.tsx`, `diagnostic-canvas-viewer.tsx`, `download-button.tsx`. | `diagnostics-authorization.spec.ts` (10), `diagnostics-workflow.spec.ts` (18), `diagnostics-browser-e2e.spec.ts` (Chromium: bytes/SHA-256, Canvas 2:1, 404, 403 vencido, revocación). | Sin defectos abiertos dentro del alcance 006. |
| **Auditoría inmutable (`ADR-011`, `FR-022`/`FR-023`)** | `AuditController`, `AuditoriaDrizzleRepository` (append-only + `pg_advisory_xact_lock`). | Verificado transversalmente en suites de identidad, citas y diagnósticos. | **Corregido:** `@Inject(ConsultarAuditoriaUseCase)` en `AuditController`. **Pendiente:** montar `/app/audit` en `router.tsx`. |

---

## 2. Hallazgos Corregidos en esta Auditoría

1. **`H-AUD-01` (Alta — Integridad CSRF en Citas y Representaciones):**
   - **Archivos:** `apps/web/src/features/appointments/api/appointments.api.ts`, `apps/web/src/features/representations/api/representations.api.ts`.
   - **Causa:** `book()`, `cancel()` y `revoke()` enviaban `csrf: true` sin invocar `asegurarCsrf()`, fallando con `403` tras recarga o cambio de sesión.
   - **Corrección:** Se agregó `await asegurarCsrf()` antes de cada mutación `POST`.
2. **`H-AUD-02` (Alta — Navegación rota 404 y filtro inválido 422 en Citas `002`):**
   - **Archivos:** `apps/web/src/features/appointments/pages/my-appointments-page.tsx`, `apps/web/src/features/appointments/pages/book-appointment-page.tsx`.
   - **Causa:** `window.location.assign('/appointments/book')` redirigía a ruta inexistente (la ruta real es `/app/appointments/book`); `BookAppointmentPage` enviaba IDs ficticios (`'cardio'`, `'pediatria'`, `'med_gen'`) que incumplían `UuidSchema`.
   - **Corrección:** Navegación vía React Router `useNavigate('/app/appointments/book')` y filtros derivados dinámicamente de `slot.specialtyId` / `slot.specialtyName` reales.
3. **`H-AUD-03` (Media — DI implícita en controladores bajo Vitest/esbuild):**
   - **Archivos:** `apps/api/src/modules/appointments/presentation/controllers/admin-schedules.controller.ts`, `apps/api/src/modules/identity/presentation/controllers/audit.controller.ts`.
   - **Corrección:** Se añadieron decoradores `@Inject(...)` explícitos en sus constructores.
4. **`H-AUD-04` (Media — 10 errores ESLint preexistentes en `appointments` y `representations`):**
   - **Archivos:** `booking-dialog.tsx`, `book-appointment-page.tsx`, `my-appointments-page.tsx`, `representations-page.tsx`.
   - **Corrección:** Tipado estricto (`unknown` + `ApiError`/`Error`), manejo explícito de promesas con `void` en handlers síncronos. Resultado en los 3 workspaces (`apps/api`, `apps/web`, `packages/contracts`): **0 errores**.

---

## 3. Cierre de Hallazgos `H-AUD-05` a `H-AUD-08` (Actualización 2026-11-27)

- **`H-AUD-05` (CERRADO — Cobertura `v8` real):** Instalado `@vitest/coverage-v8@2.1.9` (exacta para `vitest@2.1.9`), configurado `apps/api/vitest.config.ts` y script raíz `pnpm test:coverage` con `all: true` sobre los 3 dominios auditados (`identity/domain`, `appointments/domain`, `diagnostics/domain`) manteniendo intactos los umbrales SDD (`80/70/80/80`). Añadida suite de comportamiento `apps/api/test/unit/domain/cobertura-dominio-integral.spec.ts` para `Medico`, `Especialidad`, `HorarioMedico`, `Rol`, `Permiso`, `AlcanceAuditoria`, `PoliticaRepresentacion` y `TiempoExpiracion`. **Resultado real:** `87.56%` sentencias, `85.74%` ramas, `81.17%` funciones, `87.56%` líneas (`exit 0`).
- **`H-AUD-06` (CERRADO — Lint raíz y `toast.tsx`):** Excluido explícitamente `prototipo-figma/**` en `eslint.config.mjs` (referencia visual fuera de `pnpm-workspace`, no compilada ni publicada) conservando intactas las reglas en `apps/api`, `apps/web` y `packages/contracts`; separado `apps/web/src/shared/ui/toast-context.ts` de `toast.tsx` eliminando la advertencia `react-refresh/only-export-components` sin desactivar la regla. **Resultado real:** `pnpm lint` (`eslint .`) → **0 errores, 0 advertencias (`exit 0`)**.
- **`H-AUD-07` (CERRADO — Datos reales de paciente en citas):** En `AppointmentsController.list` se sustituyeron los literales `'Paciente Titular'`/`'DNI'` por los datos reales consultados desde `patients` (`firstName`, `lastName`, `documentType`, `documentNumber`). Verificado en integración real para titular (`Carmen Quispe`), representado (`Lucas Quispe`) y denegación sin filtración para paciente ajeno (`404`).
- **`H-AUD-08` (CERRADO — Frontend pendiente 001 US5, 003, Representaciones y Auditoría + 5 bugs reales corregidos durante E2E Chromium):**
  - Montadas y conectadas a la API real en `router.tsx` y `app-layout.tsx`: `/app/representations` (aprobación por constancia, rechazo y revocación en diálogos Radix), `/app/audit`, `/app/admin/users` (`001` US5 completo: alta en `INACTIVO`, edición de `firstName`/`lastName`/`email`/`phone` conforme a `UpdateUserRequest`, activación, desactivación, bloqueo administrativo `BLOQUEADO`, desbloqueo `POST /users/:id/unlock`, asignación de roles y revocación efectiva de sesiones con protección del último administrador) y `/app/admin/schedules` (`003` completo: especialidades, vinculación de médicos CMP, configuración de turnos semanales y bloqueos/desbloqueos por fuerza mayor).
  - Añadidos `@Inject(...)` explícitos en `SpecialtiesController`, `DoctorsController` y `AvailabilityController`.
  - **5 defectos reales adicionales detectados y corregidos durante E2E Chromium:**
    1. `AuditoriaDrizzleRepository.findVisible`/`findVisibleById`: error `500 (relation "s" does not exist)` con `alias(auditorScopes, 's')` → corregido con `FROM ${auditorScopes} AS s`.
    2. `AuthGuard` (`@OptionalAuth()`): rechazaba con `401` la cookie `HttpOnly` de una sesión revocada/expirada en `GET /auth/csrf`, impidiendo volver a iniciar sesión tras una revocación remota → corregido para tratar sesiones inválidas/revocadas como anónimas solo en rutas `@OptionalAuth()`, manteniendo `401` estricto en rutas protegidas.
    3. `AvailabilityController`: ausencia de `@Inject(ConsultarDisponibilidadUseCase)` (`500` en `GET /api/v1/availability`).
    4. `ConsultarDisponibilidadUseCase`, `HorarioMedico`, `AvailabilityController` y `hospital-time.ts`: eliminada toda dependencia de la zona horaria local del servidor (`new Date(año, mes, día)`, `getDay()`, `setHours()`, `setDate()`). Ahora usan explícitamente la zona institucional `America/Lima` (`UTC-5`) mediante `construirInstanteHospital`, `rangoDiaHospital`, `listarFechasIsoHospital`, `fechaIsoHospitalDe` y `extraerHoraHospital`, excluyendo bloqueos activos de `doctor_schedule_blocks` y reservas ocupadas de forma idéntica bajo `TZ=UTC` y `TZ=America/Lima`.
    5. Invalidación de caché Redis `cache:availability:*` añadida en `ConfigurarAgendaSemanalUseCase`, `BloquearAgendaFuerzaMayorUseCase` y `DesbloquearAgendaUseCase` para reflejar de inmediato los cambios de turnos y bloqueos/desbloqueos.
  - **Recorridos E2E reales verificados en Chromium (`admin-browser-e2e.spec.ts` / `admin-audit-representations.spec.ts`):**
    - `001` US5: crear usuario sin correo (`INACTIVO`) → activación rechazada (`422`) → editar cuenta (`firstName`, `email`, `phone`) → activar (`ACTIVO`); en segundo contexto Chromium real: asignar rol (`IMAGENES`), revocar sesiones (`GET /auth/me` cae a `401`), re-iniciar sesión, bloquear administrativamente (`BLOQUEADO`, `GET /auth/me` cae a `401` y login rechazado), desbloquear (`POST /users/:id/unlock` → `ACTIVO` y re-login `200`), y protección atómica del último administrador (`409` al bloquear y `409` al retirar rol `ADMINISTRADOR`).
    - `003` Programación Médica: crear especialidad → vincular médico (`CMP`) + error duplicado → configurar turno semanal (`08:00–10:00`, `30 min`) + error solapamiento (`409`) → comprobar disponibilidad real (`4` cupos en `GET /api/v1/availability`) → bloquear fecha (`0` cupos) → desbloquear fecha (`4` cupos nuevamente).
    - Permisos y otros módulos: denegación `/403` para `PACIENTE` y `AGENTE_ADMISION` en rutas de administrador; aprobación de representación con constancia en `/app/representations`; filas reales en `/app/audit`; y datos reales de titular/representado en citas sin filtración (`404` para ajeno).

### Hallazgos abiertos restantes (fuera del alcance local actual)
- **`H-AUD-09` (Operativo / Producción y Aplazados):** Infraestructura institucional real (PostgreSQL administrado, SMTP oficial, HTTPS/TLS, rotación de secretos, backups), pendientes explícitos de tareas (`F001-UI-03..07` portada `P00`, `T106`, descomposición modal opcional `003` `T026–T028`) y Feature `007` (RAG) reservada para el bloque final. *(Nota 2026-11-27: la limpieza diferida segura de borradores huérfanos en MinIO fue implementada y verificada en `0014_storage_cleanup_candidates.sql` y `storage-cleanup.spec.ts` `8/8`; véase informe de cierre completo en [cierre-alcance-implementado-2026-11-27.md](../evidencias/cierre-alcance-implementado-2026-11-27.md).)*

---

## 4. Resultados de Compuertas y Pruebas Reales (2026-11-27 — Cierre Completo `H-AUD-08`)

Servicios de prueba verificados con aislamiento estricto: PostgreSQL `hhrh_test` (`127.0.0.1:5432`), Redis DB `1` (`127.0.0.1:6379`), MinIO (`127.0.0.1:9000`), MailHog (`127.0.0.1:1025`).

| Compuerta / Comando | Código | Aprobadas | Fallidas | Omitidas | Observación |
| :--- | :---: | :---: | :---: | :---: | :--- |
| `pnpm build` | `0` | — | — | — | `contracts`, `api` y `web` (`225` módulos) |
| `pnpm typecheck` / `pnpm --filter @hhrh/api typecheck:test` | `0` | — | — | — | 0 errores en producto y pruebas |
| `pnpm lint` (`eslint .`) | `0` | — | — | — | **0 errores, 0 advertencias** |
| `pnpm depcruise` | `0` | — | — | — | **0 violaciones** (`242` módulos, `1074` deps) |
| `pnpm openapi:check` y `openapi:lint` | `0` | — | — | — | Sincronizado y válido |
| `pnpm --filter @hhrh/contracts test` | `0` | **10** (2 suites) | 0 | 0 | Contratos Zod |
| `TZ=UTC pnpm test:coverage` | `0` | **272** (36 suites) | 0 | 0 | Cobertura `v8` (`all: true`): **87.76% Stmts, 86.02% Branch, 81.46% Funcs, 87.76% Lines** (incluye `consultar-disponibilidad-tz.spec.ts`) |
| `TZ=America/Lima` (unitarias citas/programación) | `0` | **39** (7 suites) | 0 | 0 | Mismos instantes exactos UTC (`America/Lima`), reservas y bloqueos |
| `TZ=UTC INTEGRATION_TESTS=1` (integración citas/programación) | `0` | **44** (4 suites) | 0 | 0 | `agenda-transaction`, `appointments-authorization`, `appointments-concurrency`, `appointments-outbox` |
| `$env:INTEGRATION_TESTS='1'; $env:IDENTITY_BROWSER_TESTS='1'; $env:DIAGNOSTICS_BROWSER_TESTS='1'; $env:ADMIN_BROWSER_TESTS='1'; pnpm --filter @hhrh/api test -- test/integration` | `0` | **98** (15 suites) | 0 | 0 | Suite completa previa al ajuste TZ + **3 E2E Chromium** (`first-access.spec.ts`, `diagnostics-workflow.spec.ts` y `admin-audit-representations.spec.ts`) |

**Total unitarias + contratos + integración completa vigentes:** **380 pruebas base (10 contratos + 272 unitarias + 98 integración)**, verificadas con regresiones explícitas de citas/programación bajo `TZ=UTC` y `TZ=America/Lima` (`0` fallidas, `0` omitidas).
