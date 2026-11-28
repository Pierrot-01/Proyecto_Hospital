# Decisión de Diseño Visual Integral — Aplicación Web (`apps/web`)

**Fecha:** 27 de noviembre de 2026  
**Institución verificada:** Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Marco normativo:** Constitución Oficial v1.1.0 (Principio IV: Diseño de Autor Artesanal & Accesible WCAG 2.2 AA; Regla 2: 100% Tokens CSS propios + Radix UI Headless + Motion)  
**Fuentes consultadas:** `.agents/skills/ui-ux-pro-max/SKILL.md` (búsqueda `--design-system` y dominios `ux`), `documentacion_HRH/referencia/prototipo-figma/` y `web_HRH/apps/web/src/app/router.tsx`.

---

## 1. Inventario Completo de Rutas y Pantallas

| Grupo | Ruta | Componente | Roles permitidos | Estado inicial |
| :--- | :--- | :--- | :--- | :--- |
| **G1 · Acceso y Estructura** | `/` | `Navigate -> /app` | Público | Redirección |
| **G1 · Acceso y Estructura** | `/login` | `LoginPage` + `LoginForm` | Público | Pendiente |
| **G1 · Acceso y Estructura** | `/forgot-password` | `ForgotPasswordPage` | Público | Pendiente |
| **G1 · Acceso y Estructura** | `/reset-password` | `ResetPasswordPage` | Público (token en fragmento) | Pendiente |
| **G1 · Acceso y Estructura** | `/app` (shell) | `AppLayout` + `HomePage` | Todos autenticados | Pendiente |
| **G1 · Acceso y Estructura** | `/app/sessions` | `SessionsPage` | Todos autenticados | Pendiente |
| **G1 · Acceso y Estructura** | `/app/change-password` | `ChangePasswordPage` | Todos autenticados | Pendiente |
| **G1 · Acceso y Estructura** | `/403`, `*` (`/404`), Error 500 | `StatusPage`, `ErrorBoundary` | Público / Autenticado | Pendiente |
| **G2 · Paciente y Familia** | `/app/appointments` | `MyAppointmentsPage` + `AppointmentTicket` | `PACIENTE`, `REPRESENTANTE` (autenticados) | Pendiente |
| **G2 · Paciente y Familia** | `/app/appointments/book` | `BookAppointmentPage` + `AvailabilityCalendar` + `BookingDialog` | `PACIENTE`, `REPRESENTANTE` (autenticados) | Pendiente |
| **G2 · Paciente y Familia** | `/app/results` | `PatientResultsPage` + `DependentSwitcher` + `DiagnosticCanvasViewer` + `DownloadButton` | `PACIENTE`, `REPRESENTANTE` | Pendiente |
| **G2 · Paciente y Familia** | `/app/representations` | `RepresentationsPage` | `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION`, `ADMINISTRADOR` | Pendiente |
| **G3 · Personal Clínico** | `/app/diagnostics/laboratory` | `LabUploadPage` + `AccessibleDropzone` | `LABORATORIO` | Pendiente |
| **G3 · Personal Clínico** | `/app/diagnostics/imaging` | `ImagingUploadPage` + `AccessibleDropzone` | `IMAGENES` | Pendiente |
| **G3 · Personal Clínico** | `/app/diagnostics/validation` | `MedicalReviewInboxPage` + `RadiologySplitView` + `SignValidationDialog` + `RejectObservationDialog` | `VALIDADOR`, `MEDICO` | Pendiente |
| **G4 · Administración y Auditoría** | `/app/admin/users` | `UsersAdminPage` | `ADMINISTRADOR` | Pendiente |
| **G4 · Administración y Auditoría** | `/app/admin/schedules` | `SchedulesAdminPage` | `ADMINISTRADOR` | Pendiente |
| **G4 · Administración y Auditoría** | `/app/audit` | `AuditEventsPage` | `AUDITOR`, `ADMINISTRADOR` | Pendiente |

---

## 2. Sistema Único de Tokens CSS (`shared/styles/tokens.css`)

Se adopta una dirección visual sobria, clínica y de alto contraste inspirada en el estilo **Minimalism & Swiss Style** (`ui-ux-pro-max`) combinado con la paleta institucional azul-petróleo y verde-salud del prototipo de referencia (`#0A4D68`, `#088395`, `#00A896`), calibrada para cumplir contraste mínimo **WCAG 2.2 AA (>= 4.5:1 texto normal, >= 3:1 texto grande y bordes/iconos significativos)**:

- **Paleta institucional y semántica:**
  - Primario institucional (azul petróleo hospitalario): `#062B3D` (`950`), `#0A4D68` (`900`), `#0D5D7C` (`800`), `#0B6E82` (`700`), `#088395` (`600`), `#E6F4F6` (`100`), `#F2FAFB` (`50`).
  - Acento salud (verde clínico): `#095E4F` (`700`), `#0D7A66` (`600`), `#E4F6F2` (`100`).
  - Neutros y superficies: fondo de aplicación `#F4F7FA`, superficie principal `#FFFFFF`, superficie alterna `#EEF3F7`, superficie sutil `#F8FAFC`, texto principal `#0F1F2E`, texto secundario `#334A5E`, texto atenuado `#52677A`, borde base `#D5E0E8`, borde fuerte `#9EB3C4`.
  - Estados semánticos (siempre acompañados de etiqueta textual e icono, nunca color aislado):
    - Éxito: texto `#0D5E41`, fondo `#E5F6EF`, borde `#A7DEC8`.
    - Advertencia / Pendiente: texto `#7C4706`, fondo `#FEF6E4`, borde `#F2D08B`.
    - Peligro / Error / Rechazo: texto `#9B1C1C`, fondo `#FDEAEA`, borde `#F4B8B8`.
    - Informativo: texto `#0A4D68`, fondo `#E6F4F6`, borde `#B4DCE3`.
- **Tipografía:**
  - Encabezados (`--font-display`): `'Figtree', 'Segoe UI', system-ui, sans-serif`.
  - Cuerpo (`--font-sans`): `'Noto Sans', 'Segoe UI', system-ui, sans-serif`.
  - Datos técnicos (`--font-mono`): `'JetBrains Mono', 'Cascadia Code', 'Consolas', monospace` (DNI, CMP, SHA-256, secuencias, códigos).
  - Números tabulares (`font-variant-numeric: tabular-nums`) en fechas, horas, secuencias y conteos.
- **Escala de espaciado, radios y elevación:**
  - Ritmo de 4/8 px (`--space-1` a `--space-10`).
  - Radios consistentes (`4px`, `8px`, `12px`, `16px`, `999px`).
  - Sombras discretas en 4 niveles (`--shadow-xs` a `--shadow-lg`) sin degradados decorativos arbitrarios.
- **Transiciones y Motion:**
  - Duraciones breves (`120ms`, `180ms`, `240ms`), curva `cubic-bezier(0.16, 1, 0.3, 1)`.
  - `<MotionConfig reducedMotion="user">` en `providers.tsx` + regla global `@media (prefers-reduced-motion: reduce)`.
  - Sin animaciones continuas que distraigan, sin parallax y sin demoras en acciones clínicas.

---

## 3. Iconografía, Ilustraciones y Procedencia de Recursos

1. **Familia única de iconos SVG (`shared/ui/icons.tsx`):**
   - Iconos vectoriales propios de trazo limpio (`viewBox="0 0 24 24"`, `strokeWidth="1.75"`, `strokeLinecap="round"`, `strokeLinejoin="round"`), sin dependencias nuevas ni emojis como iconografía estructural.
   - Todo icono decorativo junto a texto usa `aria-hidden="true"`. Todo control de solo icono incluye `aria-label` descriptivo.
2. **Ilustraciones sobrias de orientación (`shared/ui/illustrations.tsx`):**
   - Autoría propia en SVG inline, paleta restringida a tokens CSS del sistema, sin caricaturas ni confeti:
     - Emblema geométrico institucional minimalista (cruz médica + marco sobrio, sin inventar escudos oficiales ni fotografías).
     - Ilustraciones discretas de orientación/estado vacío: calendario de citas, documentos clínicos, escudo de acceso denegado (`403`), señalización de ruta no encontrada (`404`) y alerta técnica (`500`).
3. **Procedencia de recursos externos:**
   - Fuentes tipográficas `Figtree`, `Noto Sans` y `JetBrains Mono` cargadas opcionalmente vía Google Fonts (licencia SIL Open Font License 1.1) con fallback completo a fuentes del sistema si no hay acceso externo.
   - No se añaden paquetes npm ni se altera `package.json` ni `pnpm-lock.yaml`.

---

## 4. Estrategia Responsive y Accesibilidad (WCAG 2.2 AA)

- **Puntos de comprobación:** `360px`, `390px`, `768px`, `1024px`, `1440px`.
- **Navegación adaptativa:**
  - Escritorio (`>= 1024px`): barra lateral fija (`264px`) con jerarquía clara por rol, enlace activo visible con indicador lateral y datos de sesión al pie.
  - Móvil y tablet (`< 1024px`): barra superior compacta con botón de menú accesible (`aria-expanded`, `aria-controls`) que despliega un cajón lateral gestionado por teclado (`Escape` cierra, foco controlado) sin desbordamiento horizontal.
  - Enlace «Saltar al contenido principal» visible al enfocar con teclado y `scroll-padding-top` para que la barra superior nunca oculte el foco.
- **Lenguaje orientado al usuario:**
  - En pantallas de paciente (`/login`, `/app`, `/app/appointments`, `/app/appointments/book`, `/app/results`, `/app/representations`) se retira jerga técnica innecesaria (como «cookies HttpOnly», «enlaces prefirmados 15 min» o menciones internas de arquitectura) manteniendo mensajes claros y comprensibles.
  - En pantallas clínicas, administrativas y de auditoría se conserva toda la precisión técnica y legal (CMP, SHA-256, versiones `vN`, Ley N° 29733, trazabilidad forense).
- **Protección de contratos y pruebas existentes:**
  - No se modifican `apps/api`, `packages/contracts`, `infra`, migraciones ni `.env`.
  - Se conservan todos los encabezados, etiquetas de formulario, `id`, `role` y nombres accesibles verificados por las suites E2E existentes (`login.spec.ts`, `first-access.spec.ts`, `diagnostics-workflow.spec.ts`, `admin-audit-representations.spec.ts`).

---

## 6. Matriz Final de Rutas y Evidencia de Verificación (2026-11-27)

| Grupo | Ruta | Estado | Verificación real realizada |
| :--- | :--- | :--- | :--- |
| **G1** | `/login` | Rediseñada y verificada | Inspección visual en navegador (`360px`, `390px`, `1440px`), validación vacía, login real y E2E Chromium (`first-access`, `diagnostics`, `admin`). |
| **G1** | `/forgot-password` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`), cero desbordamiento. |
| **G1** | `/reset-password` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`, enlace inválido) + E2E Chromium `auth-password-reset` / `first-access` (flujo completo con token). |
| **G1** | `/app` (`AppLayout` + `HomePage`) | Rediseñada y verificada | Inspección visual en navegador (`390px` + cajón móvil con cierre `Escape`, `1440px`), logout limpio a `/login` con limpieza de historial (`state: null`). |
| **G1** | `/app/sessions` | Rediseñada y verificada | Inspección visual en navegador (`360px`, `1440px`), tabla con desplazamiento interno sin desbordamiento de página. |
| **G1** | `/app/change-password` | Rediseñada y verificada | Inspección visual en navegador (`360px`, `1440px`), formulario y alerta apilados sin desbordamiento. |
| **G1** | `/403`, `/404` (`*`), Error 500 | Rediseñada y verificada | `/403` y `/404` verificadas visualmente en navegador (`390px`, `1440px`) + `/403` en E2E Chromium. `ErrorBoundary` (500) rediseñado y compilado (requiere disparo de excepción en runtime para captura visual directa). |
| **G2** | `/app/appointments` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`, estado vacío con ilustración SVG sin emojis). |
| **G2** | `/app/appointments/book` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`), filtros de especialidad y 149 cupos reales de Cardiología con iconos SVG. |
| **G2** | `/app/results` | Rediseñada y verificada | Verificada en Chromium real vía `diagnostics-browser-e2e.spec.ts` (estados pendiente/publicado, descarga PDF/PNG con SHA-256 exacto, visor Canvas 2:1 con teclado, revocación y Axe sin violaciones críticas/serias). |
| **G2** | `/app/representations` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`) + aprobación presencial con constancia en `admin-browser-e2e.spec.ts`. |
| **G3** | `/app/diagnostics/laboratory` | Rediseñada y verificada | Verificada en Chromium real vía `diagnostics-browser-e2e.spec.ts` (carga multipart PDF, error 404, observación devuelta, rectificación `expectedVersion` y Axe sin violaciones críticas/serias). |
| **G3** | `/app/diagnostics/imaging` | Rediseñada y verificada | Verificada en Chromium real vía `diagnostics-browser-e2e.spec.ts` (carga PDF + placa PNG 2x1). |
| **G3** | `/app/diagnostics/validation` | Rediseñada y verificada | Verificada en Chromium real vía `diagnostics-browser-e2e.spec.ts` (previsualización PDF, devolución con motivo, aprobación con firma y conflicto `409`). |
| **G4** | `/app/admin/users` | Rediseñada y verificada | Inspección visual en navegador (`390px`, `1440px`) + CRUD completo, roles, bloqueo/desbloqueo, revocación y protección último admin en `admin-browser-e2e.spec.ts`. |
| **G4** | `/app/admin/schedules` | Rediseñada y verificada | Inspección visual en navegador (`768px`, `1440px`, 3 pestañas) + creación de especialidad, médico, turno, solapamiento y bloqueo/desbloqueo en `admin-browser-e2e.spec.ts`. |
| **G4** | `/app/audit` | Rediseñada y verificada | Inspección visual en navegador (`1024px`, `1440px`, alerta 403 controlada en rol sin permiso) + tabla con filas reales en rol `AUDITOR` vía `admin-browser-e2e.spec.ts`. |

### Resultados Reales de Compuertas y Regresiones
- `pnpm --filter @hhrh/web build`: **código 0** (`572` módulos, `dist/assets/index-*.css` `28.36 kB`, `dist/assets/index-*.js` `803.48 kB`).
- `pnpm --filter @hhrh/web typecheck`: **código 0** (0 errores TypeScript).
- `pnpm lint`: **código 0** (0 errores, 0 advertencias).
- `test/integration/diagnostics-browser-e2e.spec.ts`: **1/1 aprobada** (incluye Axe WCAG en Laboratorio y Entrega).
- `test/integration/admin-browser-e2e.spec.ts`: **1/1 aprobada**.
- `test/integration/auth-password-reset.spec.ts` (con `IDENTITY_BROWSER_TESTS=1`): **3/3 aprobadas**.
- **Protección del sistema:** cero modificaciones en `apps/api`, `packages/contracts`, `infra`, migraciones, `.env`, `package.json` ni `pnpm-lock.yaml`.

### Comprobaciones Pendientes / Alcance de Accesibilidad
- Las pruebas automatizadas de Axe y de navegación por teclado verifican criterios estructurales y de contraste en las pantallas cubiertas, pero **no constituyen por sí solas una declaración de cumplimiento total WCAG 2.2 AA**; queda recomendada una prueba manual con lector de pantalla (NVDA/VoiceOver) y zoom al 200% sobre pantallas clínicas con tablas densas.
- `ErrorBoundary` (500) fue rediseñado y compilado, pero no se forzó una excepción no controlada en runtime para captura visual directa.

---

## 7. Refinamiento Visual con StitchMCP y `ui-ux-pro-max` (Iteración 2 · 2026-11-27)

### Propuestas Generadas en StitchMCP
- **Proyecto Stitch:** `projects/12501231997542353327` (*Portal Hospital Las Mercedes*)
- **Sistema de diseño reutilizado:** `assets/5435a726d8fe4128b1dfeadefe7f85ae` (*Hospital Regional Docente Las Mercedes*, paleta `#0A4D68` / `#088395` / `#00A896`, tema claro)
- **Pantallas generadas como referencia (sin datos personales reales ni contraseñas):**
  1. `2cf7c05911e8434f818ba646f302f398` — *Carga de Resultados de Laboratorio*
  2. `2beb1ebda032401085e3b0e1981b8199` — *Carga de Estudios de Imágenes Diagnósticas*
  3. `f4eb0ab28a144cd3a8c0911e989d1627` — *Bandeja de Validación - Hospital Regional Docente Las Mercedes*
  4. `b72d962b84b94027a6512406eca907de` — *Mis Resultados de Diagnóstico - Hospital Regional Docente Las Mercedes*

### Mejoras Adaptadas al Sistema de Tokens y Componentes
Sin reemplazar la aplicación por HTML exportado de Stitch, se adaptaron al sistema existente (`app.css`, `accessible-dropzone.tsx`, `lab-upload-page.tsx`, `imaging-upload-page.tsx`, `medical-review-inbox-page.tsx`, `patient-results-page.tsx`):
- Encabezados estructurados `.card__header` con subtítulo operativo y etiqueta de restricción de archivos (`PDF máx. 10 MB`, `PDF + hasta 3 placas`).
- Distribución `.dropzone-grid` en 2 columnas lado a lado en escritorio para Imágenes Diagnósticas (colapsando a 1 columna en móvil/tablet) y tira limpia `.preview-strip` / `.preview-thumb` para miniaturas.
- Estados diferenciados en `AccessibleDropzone` (`.dropzone--has-files` con borde e icono de verificación verde, `.dropzone--error` y feedback textual claro).
- Fila activa resaltada (`.table tbody tr.is-selected`) y barra de decisión clínica `.review-bar` con `.metadata-strip` en `MedicalReviewInboxPage`.
- Diferenciación clara en `PatientResultsPage` entre resultados publicados (`.result-card--validated`, borde verde salud) y resultados en proceso (`.result-card`, borde ámbar sobrio).

### Diagnóstico del Entorno de Base de Datos para Demostración Persistente
- **Base de pruebas:** `hhrh_test` en `hhrh-postgres` (`localhost:5432`), exigida exclusivamente por `apps/api/test/integration/helpers/db.ts` (`BASES_DE_PRUEBA_AUTORIZADAS = {'hhrh_test'}`) junto a Redis DB `1`.
- **Base de demostración persistente (`hhrh`):** verificada local y vacía (`0` tablas) antes de inicializarla con los comandos existentes `pnpm --filter @hhrh/api db:migrate` (15 migraciones), `db:seed` (`9` roles, `26` permisos, `63` matriz) y `db:bootstrap-admin`.
- **Configuración local aplicada (distinta a cambios de código):**
  - Respaldo de `web_HRH/.env` y `web_HRH/apps/api/.env` guardado fuera de Git (`scratch/env-backups/`).
  - Ambos `.env` alineados sin contradicciones a `NODE_ENV=development`, `DATABASE_URL`/`DATABASE_ADMIN_URL` apuntando a `hhrh` y `REDIS_URL=redis://localhost:6379/0`.
  - Pruebas de integración/E2E ejecutadas explícitamente con variables de entorno aisladas sobre `hhrh_test` y `REDIS_URL=redis://localhost:6379/1`, verificando que los objetos DEMO en MinIO (aislados por UUID de paciente) y los registros en `hhrh` sobreviven intactos al reinicio de la API y a las corridas E2E.
- **Credenciales locales DEMO:** guardadas en `web_HRH/.env.demo.local` (excluido de Git, verificado con `git check-ignore -v` -> `.gitignore:17:.env.*`). Nunca registradas en SDD.

---

## 8. Escenarios DEMO Persistentes (`hhrh` + MinIO) y Verificación por Rol (2026-11-27)

### Escenarios Aproximados y Creados por API/MailHog (Sin SQL de estados ni auditoría)
- **9 roles DEMO activos** (`00000000` bootstrap + `90000001`–`90000009` creados vía `POST /api/v1/users`, activados vía `PATCH /api/v1/users/:id` y primer acceso vía MailHog + `POST /api/v1/auth/password/reset`; únicamente el registro maestro de `patients` para `90000003` y `90000009` al no existir endpoint `POST /patients` en v1).
- **Especialidades, médicos y horarios DEMO:** `CARD_DEMO`, `MED_DEMO`, `CMP-DEMO-001` (`90000002`), `CMP-DEMO-002` (`90000007`), agenda Lunes–Viernes `08:00`–`12:00` (`Consultorio 104 DEMO`).
- **Escenarios `A`–`H`:**
  - `A`: Cita futura `RESERVADA` para `90000003`.
  - `B`: Cita `CANCELADA` para `90000003` en fecha distinta.
  - `C`: Representación `ACTIVA` de `90000004` sobre `90000009` (`CITAS`, `RESULTADOS`) aprobada por Admisión `90000001` con constancia documental.
  - `D`: `DEMO-LAB-D` (`PENDIENTE_VALIDACION`, PDF con marca «DEMOSTRACIÓN — SIN VALIDEZ CLÍNICA»).
  - `E`: `DEMO-LAB-E` (`RECHAZADO` con observación médica, listo para rectificar).
  - `F`: `DEMO-LAB-F` (rechazado y reenviado corregido en `v3`, `PENDIENTE_VALIDACION` conservando observación previa).
  - `G`: `DEMO-LAB-G` (`VALIDADO`, firmado y descargable por `90000003`).
  - `H`: `DEMO-IMG-H` (informe PDF + placa PNG sintética `320x160`, `VALIDADO`, visible en Canvas y descargable).
  - Extra aislamiento: `DEMO-LAB-DEP` (`VALIDADO` para `90000009`; `90000003` recibe `HTTP 403 FORBIDDEN_SCOPE`, mientras `90000004` accede por representación vigente).

### Revisión Responsive por Rol y Correcciones Aplicadas
- **Roles verificados en navegador (`http://localhost:5173`):** `LABORATORIO` (`90000005`), `IMAGENES` (`90000006`), `VALIDADOR` (`90000007`), `PACIENTE` (`90000003`) y `REPRESENTANTE` (`90000004`) en `360`, `390`, `768`, `1024`, `1440 px` y equivalente `720x450` (zoom 200%).
- **Ajustes finales en `app.css` tras la inspección:** `minmax(min(300px, 100%), 1fr)` en `.split-view`/`.dropzone-grid`/`.form-grid`/`.filter-bar` (eliminando el desbordamiento detectado a `360px` con el panel de revisión abierto), `overflow-x: hidden` + `min-width: 0` en `.app-sidebar`/`.app-sidebar__user`, y `align-items: stretch` en `.dropzone-grid`.
- **Pendientes informados con transparencia:**
  1. `prefers-reduced-motion: reduce` está implementado en `tokens.css` y `<MotionConfig reducedMotion="user">`, pero el visor del subagente (`webview_browser`) no soporta `page.emulateMedia()`, por lo que su comprobación visual dinámica en vivo queda pendiente de verificación manual en DevTools.
  2. La verificación de `360px` en `/app/diagnostics/validation` con el panel abierto se corrigió en `app.css` tras la detección y pasó `build`/`lint`/`diagnostics-browser-e2e`; se recomienda una confirmación visual rápida a `360px` en el navegador local si se requiere captura posterior al ajuste CSS.
  3. Sin cambios en `apps/api`, `packages/contracts`, `infra`, migraciones, `package.json` ni `pnpm-lock.yaml`.




---

## 9. Radiografías Auténticas de Tórax en Entorno DEMO (`hhrh` + MinIO · 2026-11-27)

Para complementar la demostración visual y funcional del módulo de imágenes diagnósticas con placas reales y descargables (sin placeholders, dibujos ni imágenes generadas por IA), se incorporaron **4 radiografías de tórax públicas, desidentificadas y con licencia abierta verificada** antes de su descarga.

- **Nota de procedencia y disponibilidad:** Se intentó consultar inicialmente NIH Open-i (`openi.nlm.nih.gov`), pero el host falló por red (`fetch failed`). Se recurrió a la API oficial de **Wikimedia Commons** (que aloja casos clínicos publicados con metadatos de autoría y licencia verificables, incluyendo un caso open-access de PubMed Central). Se descartó explícitamente cualquier archivo con marcas identificables visibles (por ejemplo, `Boy chest x-ray pic.jpg`).
- **Reglas de exactitud clínica aplicadas:**
  - Cada estudio corresponde a un caso independiente (sin combinar imágenes de distintos casos).
  - Se conservaron únicamente las descripciones publicadas por la fuente original; no se añadieron hallazgos, diagnósticos, firmas ni nombres de médicos reales.
  - Ninguna radiografía se atribuye al Hospital Regional Docente de Las Mercedes.
  - Cada estudio incluye una ficha PDF de procedencia marcada como **«DEMOSTRACIÓN ACADÉMICA — SIN VALIDEZ CLÍNICA»** (no presentada como informe médico auténtico).
  - Las aprobaciones registradas sobre `DEMO-CXR-01`..`03` corresponden a una **simulación del flujo de validación médica** mediante la cuenta DEMO `90000007` (`POST /api/v1/diagnostics/validation/:id/validate`), mientras `DEMO-CXR-04` permanece en `PENDIENTE_VALIDACION` para demostración en vivo.

### Registro de Procedencia e Integridad (Fecha de descarga: `2026-11-27`)

| Código estudio | Archivo original | Institución / Repositorio | Identificador público y URL | Licencia y Atribución | Estado en `hhrh` | SHA-256 (original y verificado tras descarga MinIO) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `DEMO-CXR-01` | `case1-normal-pa-haggstrom.jpg` (`906,335 B`) | Wikimedia Commons (autor médico) | `File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg` — `https://commons.wikimedia.org/wiki/File:Normal_posteroanterior_(PA)_chest_radiograph_(X-ray).jpg` | **CC0 1.0** — Mikael Häggström | `VALIDADO` (simulación) | `4cbbcf805291db949e4ff085ca3c7258b2823de21b2857ae684e6c91ff9a38a4` |
| `DEMO-CXR-02` | `case2-pa-stillwaterising.png` (`4,198,015 B`) | Wikimedia Commons | `File:Chest_Xray_PA_3-8-2010.png` — `https://commons.wikimedia.org/wiki/File:Chest_Xray_PA_3-8-2010.png` | **CC0 1.0** — Stillwaterising | `VALIDADO` (simulación) | `a43431b089a6dfab031c10eceef6c821e4f326913bf9015f73f4a1f0446d2be1` |
| `DEMO-CXR-03` | `case3-pa-odea.jpg` (`727,264 B`) | Wikimedia Commons | `File:Chest_x-ray_-_posteroanterior_view.jpg` — `https://commons.wikimedia.org/wiki/File:Chest_x-ray_-_posteroanterior_view.jpg` | **CC BY-SA 3.0** — O'Dea | `VALIDADO` (simulación) | `cbf1d18004f510eacd4c60e9d2531956ae3f16e855da7b70799ff05a09f605de` |
| `DEMO-CXR-04` | `case4-pneumothorax-bonilla.png` (`759,015 B`) | Wikimedia Commons / PubMed Central (open access) | `File:Chest_X-ray_of_pneumothorax.png` — `https://commons.wikimedia.org/wiki/File:Chest_X-ray_of_pneumothorax.png` | **CC BY 4.0** — Alex Bonilla, Alexander J. Blair, Suliman M. Alamro, Rebecca A. Ward, Michael B. et al. | `PENDIENTE_VALIDACION` | `a1cf308751177271b79933dc907c4461818e7438f0b55627986ed454871c1dfe` |

### Verificación Técnica y en Navegador
- **Integridad de descarga:** Descarga vía `GET /api/v1/diagnostics/results/:id/download` (MinIO) comprobada byte a byte con coincidencia exacta de SHA-256 para `DEMO-CXR-01`, `DEMO-CXR-02` y `DEMO-CXR-03`.
- **Visor paciente (`/app/results` -> Imágenes Diagnósticas):** `DEMO-CXR-01`, `DEMO-CXR-02` y `DEMO-CXR-03` se muestran como `Publicado y Disponible`; `DEMO-CXR-01` renderizó en `<canvas data-rendered="true">` (`651.29x745.16`) y su ficha PDF se visualizó sin errores desde MinIO (`localhost:9000`).
- **Bandeja médica (`/app/diagnostics/validation`):** Con Validador DEMO (`90000007`), `DEMO-CXR-04` aparece en la bandeja pendiente y despliega tanto la placa (`case4-pneumothorax-bonilla.png`) como la ficha PDF en `RadiologySplitView` (se conservó pendiente para demostración en vivo).

---

## 10. Ampliación de Especialidades de Consulta Externa (Referencia HRA · 2026-11-27)

### Fuentes Oficiales Consultadas
1. **Programación oficial de consultorios externos presencial 2026 — Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena":**
   - URL: `https://www.gob.pe/institucion/hrayacucho/informes-publicaciones/4477349-programacion-consultorios-externos-presencial-2026`
   - Publicación verificada: `22 nov 2026` (archivo PDF descargado correspondiente a la semana `23–30 nov 2026`, `SHA-256: cb9d05440c4e0181698bbe2ff22ca3e1263c044a04431df0c163daeaf2b778e5`).
2. **Referencia normativa de cartera de servicios:**
   - RDR N.° 096-2024-GRA (`https://www.gob.pe/institucion/hrayacucho/normas-legales/6393234-096-2024-gra`, publicada el `21 ene 2025`).

### Alcance y Limitaciones del Catálogo Incorporado
- Se incorporaron **12 especialidades verificadas de consulta externa** vía `POST /api/v1/admin/specialties` (conservando las especialidades DEMO previas sin duplicados):
  `MED_INT` (Medicina Interna), `PEDI` (Pediatría), `GINECO` (Ginecología), `TRAUMA` (Traumatología), `OFTAL` (Oftalmología), `GASTRO` (Gastroenterología), `NEUMO` (Neumología), `ENDOC` (Endocrinología), `NEURO` (Neurología), `OTORRINO` (Otorrinolaringología), `URO` (Urología) y `CIR_GEN` (Cirugía General).
- **Exclusiones deliberadas:** No se convirtieron servicios no reservables como consulta externa ambulatoria (emergencia, hospitalización, centro quirúrgico, banco de sangre, UCI, etc.).
- **Declaración de no exhaustividad:** Este listado refleja una muestra verificada de especialidades presentes en la programación semanal `23–30 nov 2026` y **no afirma cubrir la totalidad absoluta** de la cartera de servicios del Hospital Regional de Ayacucho.

### Impedimento Documentado sobre Profesionales Reales y Estrategia Operativa DEMO
- **Impedimento verificado:** La programación oficial publicada en PDF consigna únicamente **apellidos** de los médicos por consultorio (p. ej., `Altamirano`, `Conislla`, `Villena`, `Ramos`, `Rejas`, `Laos`, `Camargo`, `Gamarra`, `J.Romero`, `Tenorio`, `Zamora`) y **no publica nombres completos, DNI, número CMP ni correo electrónico**.
- **Regla de negocio y ética aplicada:** Dado que `POST /api/v1/admin/doctors` exige `userId` (cuenta de usuario con DNI y rol `MEDICO`) y `cmpNumber`, **no se inventaron datos personales/profesionales ni se crearon credenciales bajo identidades de médicos reales**.
- **Médicos operativos DEMO creados (`POST /api/v1/users` + MailHog + `POST /api/v1/admin/doctors`):**
  - `90000010` — `Dr. Andres DEMO Medicina Interna` (`CMP-DEMO-003` -> `MED_INT`)
  - `90000011` — `Dra. Valeria DEMO Pediatria` (`CMP-DEMO-004` -> `PEDI`)
  - `90000012` — `Dra. Patricia DEMO Ginecologia` (`CMP-DEMO-005` -> `GINECO`)
  - `90000013` — `Dr. Ricardo DEMO Traumatologia` (`CMP-DEMO-006` -> `TRAUMA`)
  - `90000014` — `Dra. Carmen DEMO Oftalmologia` (`CMP-DEMO-007` -> `OFTAL`)
  - `90000015` — `Dr. Fernando DEMO Gastroenterologia` (`CMP-DEMO-008` -> `GASTRO`)
  - Las credenciales locales se añadieron únicamente al archivo excluido de Git `web_HRH/.env.demo.local` (`git check-ignore -v` -> `.gitignore:17:.env.*`).
- **Horarios y cupos simulados:** Se crearon horarios semanales futuros claramente etiquetados como `Consultorio ... DEMO (Simulado)` (`POST /api/v1/admin/schedules`), sin reutilizar fechas vencidas ni atribuir cupos a médicos reales.
- **Comprobación multi-especialidad en navegador (`http://localhost:5173`):**
  - En `/app/appointments/book` aparecen los filtros por especialidad (`Todas las especialidades`, `Medicina Interna`, `Cardiologia DEMO`, `Pediatría`, `Traumatología`, `Gastroenterología`, `Oftalmología`, `Ginecología`), mostrando sus respectivos médicos DEMO y cupos futuros.
  - Paciente DEMO (`90000003`) cuenta con reservas persistentes verificadas en **4 especialidades distintas**: `Cardiologia DEMO`, `Medicina Interna`, `Oftalmología` y `Pediatría` (esta última reservada en vivo desde la UI -> comprobante `CIT-2026-000005`).

### Coherencia Institucional (Discrepancia Documentada)
- El portal web y la Constitución vigente (`v1.1.0`) identifican a la aplicación como **Hospital Regional Docente de Las Mercedes (Chiclayo)**, mientras que el catálogo ampliado de especialidades de consulta externa toma como referencia oficial al **Hospital Regional de Ayacucho "Miguel Ángel Mariscal Llerena"** (`gob.pe/hrayacucho`).
- **Decisión:** No se renombró unilateralmente la aplicación ni se mezclaron directorios de médicos reales; la discrepancia queda registrada explícitamente aquí para decisión formal del equipo/docencia antes de cambiar la identidad institucional o la fuente del catálogo.

---

## 11. Referencia a Validación y Entrega Académica del Sprint 2 (`2026-11-27`)

La validación integral de carga (`k6`), concurrencia (`EQ-05`), planes de consulta PostgreSQL, caché Redis, resiliencia (`EQ-06`), respaldo/restauración (`EQ-09`), auditoría OpenAPI, compuertas de calidad y el guion de demostración end-to-end del Sprint 2 se consolidaron en el entregable independiente [INFORME-SPRINT-2.md](../../09-entrega-sprint-2/INFORME-SPRINT-2.md). Todas las pruebas de carga y recuperación se ejecutaron en el entorno aislado `hhrh_load` / `hhrh_restore_check` (Redis DB `2`), conservando intacto el entorno DEMO `hhrh` (`0` registros de carga en `hhrh`).

- **Actualización `2026-11-28` (Iteración 2):** Se cerraron `D-01` (`HTTP 429` RFC 7807), la cobertura OpenAPI del alcance entregado (`54/54` = `100%`), la ampliación de `dependency-cruiser` a los 3 módulos entregados y las pruebas separadas de Protección (`429`) y Capacidad (`50–2 000 VUs`) documentadas en la Sección 10 de [INFORME-SPRINT-2.md](../../09-entrega-sprint-2/INFORME-SPRINT-2.md).
