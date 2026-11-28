# Informe de Verificación SDD — Frontend Conectado Circuito Interno Diagnósticos (004–006)

**Fecha:** 27 de noviembre de 2026  
**Alcance:** Implementación del frontend conectado en `apps/web` para el circuito interno (`004` Carga y corrección → `005` Revisión médica → `006` Entrega al paciente) y completado mínimo de contratos/endpoints de lectura requeridos por SDD.  
**Exclusiones vigentes:** Informes externos excluidos y archivados por decisión de Jhony (no implementados). Feature `007` (RAG) fuera de alcance.

---

## 1. Discrepancias SDD detectadas y resueltas antes de conectar

1. **Listado de bandeja técnica por servicio (`004` / `F005-UI-02`):** `LaboratoryController` e `ImagingController` solo exponían `POST` y `PUT`; faltaban endpoints `GET` para consultar observaciones (`rejectionReason`) y versiones vigentes (`expectedVersion`).
   - **Resolución:** Se añadieron `GET /api/v1/diagnostics/laboratory/results` (`@Roles('LABORATORIO')`) y `GET /api/v1/diagnostics/imaging/studies` (`@Roles('IMAGENES')`), `ListarResultadosServicioUseCase`, `findByServiceType` en `DiagnosticsRepository`/`DiagnosticsDrizzleRepository`, `ListServiceResultsQuerySchema` en `@hhrh/contracts` y operaciones en `diagnostics-api.openapi.yaml` (sincronizado y validado).
2. **Descubrimiento de contextos de paciente accesibles (`006` `T019`/`T020`):** `DeliveryController` requería `patientId` pero `/auth/me` no devuelve `patients.id` ni el detalle de dependientes con alcance `RESULTADOS`.
   - **Resolución:** Se añadió `GET /api/v1/diagnostics/results/contexts` (`@Roles('PACIENTE', 'REPRESENTANTE')`, excluyendo `ADMINISTRADOR`, `AGENTE_ADMISION` y `AUDITOR`), `AccessiblePatientContextSchema` / `AccessiblePatientContextsResponseSchema` y su especificación OpenAPI.
3. **Soporte multipart en cliente HTTP compartido:** `apps/web/src/shared/lib/http-client.ts` serializaba siempre con `JSON.stringify` y `Content-Type: application/json`. Se extendió para enviar `FormData` nativo conservando `X-CSRF-Token` y `credentials: 'include'`, sin persistir tokens ni datos clínicos en `localStorage`/`sessionStorage`.

---

## 2. Implementación por Feature

- **Feature 004 (`T027–T030`):**
  - `apps/web/src/features/diagnostics/api/diagnostics.api.ts`
  - `apps/web/src/features/diagnostics/components/accessible-dropzone.tsx` (disparador por teclado, drag & drop, validación de límites 10 MB PDF / 5 MB máx. 3 imágenes, `role="progressbar"` y `role="alert"`)
  - `apps/web/src/features/diagnostics/pages/lab-upload-page.tsx` (carga multipart, bandeja con observaciones, reenvío con `expectedVersion`, manejo `409`, bloqueo en `VALIDADO`)
  - `apps/web/src/features/diagnostics/pages/imaging-upload-page.tsx` (PDF + hasta 3 imágenes con vista previa local, reenvío preservando imágenes válidas por defecto o reemplazándolas, `expectedVersion` y bloqueo en `VALIDADO`)
- **Feature 005 (`T020–T024`, `F005-UI-01`, `F005-UI-02`):**
  - `apps/web/src/features/validation/api/validation.api.ts`
  - `apps/web/src/features/validation/pages/medical-review-inbox-page.tsx` (filtros por servicio, previsualización real, manejo `409 Conflict` sin sobrescribir, visualización de motivo previo)
  - `apps/web/src/features/validation/components/radiology-split-view.tsx` (doble panel: visor de placas con zoom/contraste + visor PDF con enlace temporal renovable y SHA-256)
  - `apps/web/src/features/validation/components/sign-validation-dialog.tsx` (confirmación explícita, sin rechazo automático por valores fuera de rango)
  - `apps/web/src/features/validation/components/reject-observation-dialog.tsx` («Devolver para corrección» con motivo obligatorio $\ge 10$ caracteres)
- **Feature 006 (`T018–T022`):**
  - `apps/web/src/features/delivery/api/delivery.api.ts`
  - `apps/web/src/features/delivery/pages/patient-results-page.tsx` (separación Laboratorio / Imágenes, estados pendientes sin enlace ni observaciones internas, manejo de `403`/revocación/`404`/listas vacías)
  - `apps/web/src/features/delivery/components/dependent-switcher.tsx` (cambio entre titular y representados con alcance `RESULTADOS` vigente)
  - `apps/web/src/features/delivery/components/diagnostic-canvas-viewer.tsx` (HTML5 Canvas 60 FPS, zoom hasta 3x, inversión de contraste, atajos de teclado `+`/`-`/`I`/`0` y renovación de enlace vencido)
  - `apps/web/src/features/delivery/components/download-button.tsx` (descarga autorizada con progreso y manejo de errores `403`/`404`/enlace vencido)
- **Rutas y navegación (`apps/web`):** `router.tsx`, `app-layout.tsx`, `protected-route.tsx` (guardia visual por rol complementaria a la autorización del backend) y `shared/ui/dialog.tsx` / `shared/styles/app.css`.
- **Suite E2E en navegador preparada (sin mocks HTTP):** `apps/web/e2e/diagnostics-workflow.spec.ts` (Playwright + `@axe-core/playwright`) y `apps/api/test/integration/diagnostics-browser-e2e.spec.ts`.

---

## 3. Verificación ejecutada (2026-11-27)

| Comando | Código de salida | Resultado real |
| :--- | :---: | :--- |
| `pnpm --filter @hhrh/contracts build` / `test` / `openapi:check` / `openapi:lint` | `0` | 2 suites, **10/10 aprobadas**; OpenAPI sincronizado y válido |
| `pnpm --filter @hhrh/api build` | `0` | Compilación NestJS sin errores |
| `pnpm --filter @hhrh/web build` | `0` | `tsc --noEmit && vite build` sin errores (`216` módulos) |
| `pnpm typecheck` | `0` | 3 workspaces (`contracts`, `api`, `web`) sin errores |
| `pnpm --filter @hhrh/api typecheck:test` | `0` | Pruebas API sin errores |
| `npx eslint` sobre `apps/api`, `packages/contracts` y todos los archivos creados/modificados de `apps/web` | `0` | 0 errores, 0 advertencias *(en `apps/web` completo persisten 10 errores preexistentes en `appointments` y `representations`, fuera de este alcance)* |
| `pnpm depcruise` | `0` | 0 violaciones (`242` módulos, `1066` dependencias) |
| `pnpm --filter @hhrh/api test -- test/unit` | `0` | **34 suites, 264 pruebas aprobadas**, 0 fallidas, 0 omitidas *(incluye regresión devolución → corrección → revisión médica ve motivo previo, paciente no lo ve → aprobación limpia motivo)* |
| `$env:INTEGRATION_TESTS='1'; pnpm --filter @hhrh/api test -- test/integration/diagnostics-workflow.spec.ts test/integration/diagnostics-authorization.spec.ts` | `0` | **2 suites, 28 pruebas aprobadas** (`18` flujo + `10` autorización) contra `hhrh_test`, Redis DB 1, MinIO y MailHog |
| `$env:INTEGRATION_TESTS='1'; $env:DIAGNOSTICS_BROWSER_TESTS='1'; pnpm --filter @hhrh/api test -- test/integration/diagnostics-browser-e2e.spec.ts` | `0` | **1 suite, 1 recorrido E2E completo aprobado en Chromium real** (13.6 s) contra API real, Vite proxy, `hhrh_test`, Redis DB 1 y MinIO |

### Recorridos y hallazgos verificados en Chromium real
- **Carga y corrección (`004`):** carga multipart real de PDF e imágenes (PNG 2x1 válido), denegación de servicio/rol incorrecto (`403`), error de paciente inexistente (`404`), consulta de observación devuelta y reenvío con `expectedVersion`, bloqueo de resultados `VALIDADO`.
- **Revisión médica (`005`):** previsualización real de PDF, «Devolver para corrección» con motivo obligatorio, **motivo previo conservado y visible al médico tras reenvío** (y oculto al paciente), aprobación con confirmación explícita y **conflicto de versión `409 Conflict`** real sin sobrescribir cambios.
- **Entrega (`006`):** denegación previa a aprobación (sin enlace y `403` directo), **descarga real de PDF y PNG con coincidencia exacta byte a byte y SHA-256**, cancelación con `AbortController` y barra de progreso accesible (determinada o indeterminada), **visor HTML5 Canvas** cargando y dibujando PNG 2x1 preservando proporción exacta 2:1 (`naturalWidth=2, naturalHeight=1`), píxeles no vacíos dibujados, atajos `+`/`I`/`0` sin re-descargar la imagen de MinIO (`1` sola petición), **archivo físico ausente (`404`)**, **enlace prefirmado vencido (`403` real en MinIO)**, **revocación de representación** cortando acceso inmediato en navegador y API (`403`), almacenamiento `localStorage=0` / `sessionStorage=0`, y **0 violaciones críticas/serias en `@axe-core/playwright`**.
- **Fallos reales encontrados y corregidos gracias a Chromium:**
  1. Violación WCAG `label-content-name-mismatch` en `AccessibleDropzone` y `DiagnosticCanvasViewer` (corregida).
  2. `.dialog-content` sin `position: fixed; z-index: 41` quedaba detrás de `.dialog-overlay` (`z-index: 40`) bloqueando clics en diálogos Radix (corregido en `app.css`).
  3. Token CSRF en memoria no se invalidaba tras `login()`/`logout()` en `auth.api.ts` (corregido).

---

## 4. Pendientes concretos

1. **Errores ESLint preexistentes en módulos ajenos (`apps/web/src/features/appointments` y `representations`):** 10 errores previos no modificados en esta entrega.
2. **Recolección operativa diferida** de borradores no referenciados en MinIO ante fallo de limpieza post-commit.
3. **Feature 007 (Asistente RAG):** Pendiente para el último bloque según hoja de ruta.
4. **Informes externos:** Excluidos del alcance y archivados por decisión de Jhony del `2026-11-27`.
