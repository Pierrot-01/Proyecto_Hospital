# Verificación de Correcciones del Prototipo Frontend

Fecha: 18 de noviembre de 2026  
Director de Proyecto: Jhony Alberto Sulca Mendoza  
Proyecto: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
Hospital: Hospital Regional Docente de Las Mercedes (Chiclayo)  
Entorno de Prototipo: `prototipo-figma/` (React 19 + Vite 8 + Tailwind CSS v4)

---

## 1. Causas Concretas y Correcciones Aplicadas

| Hallazgo | Causa Concreta en el Código | Archivos y Funciones Modificados | Comportamiento Corregido |
|---|---|---|---|
| **1. Recuperación: correo desconocido modifica otra cuenta** | En `src/App.tsx` (`handleResetPassword`), cuando `recoveryTarget` era `null`, existía un fallback hacia `accounts.find((a) => a.documentNumber === "45872163") ?? accounts[0]`. Al solicitar recuperación para un correo desconocido, se permitía cambiar la contraseña de Rosa Quispe. | • `src/prototypeDomain.ts`: `requestPasswordRecovery()`, `resetPasswordWithToken()`<br>• `src/App.tsx`: `LoginForm.handleRecoverySubmit()`, `LoginForm.handleResetPassword()` | Se eliminaron ambos fallbacks. Una solicitud con correo desconocido emite la misma respuesta genérica sin generar autorización ni modificar cuentas. La autorización se asocia estrictamente al `accountId`, valida vencimiento de 15 minutos y condición de un solo uso (`vigente` $\rightarrow$ `usado`). El restablecimiento busca la cuenta actual por ID y preserva el estado administrativo (`SUSPENDIDA`/`BLOQUEADA`). |
| **2. Bloqueo temporal que no se libera** | En `src/App.tsx` (`login`), el 5to fallo establecía `lockedUntil` y simultáneamente `status = "BLOQUEADA"`. Al cumplirse los 15 minutos, la guardia `if (account.status === "BLOQUEADA")` bloqueaba permanentemente el acceso. | • `src/prototypeDomain.ts`: `attemptLogin()`<br>• `src/App.tsx`: `login()` | Se distinguió el bloqueo temporal por intentos (`lockedUntil`, preservando `status: "ACTIVA"`) del bloqueo administrativo (`status: "BLOQUEADA"` / `"SUSPENDIDA"`). Transcurridos 15 minutos (`now >= lockedUntil`), el bloqueo temporal se libera, `failedAttempts` reinicia un nuevo ciclo (0 fallos) y se acepta la clave correcta. El bloqueo administrativo no se levanta por tiempo. Reloj parametrizado con `now`. |
| **3. Identidad de sesión del paciente incompleta** | La sesión activa solo se evaluaba en `staffAccount`. Al ingresar como paciente no existía objeto de sesión en memoria; revocar sesiones en `AdminAccounts.tsx` no afectaba al paciente. Las rutas directas por hash (`#p02` a `#p08`) no comprobaban sesión. | • `src/prototypeDomain.ts`: `isScreenAuthorized()`, `hashScreens`<br>• `src/App.tsx`: `currentSession`, `currentAccount`, `updateAccount()`, `updateAccounts()`, `logout()`, `handleHashChange()` | Sesión en memoria unificada (`currentSession: { accountId: string } | null`) para paciente y personal. Roles, permisos y estados se resuelven dinámicamente de `accounts`. Bloquear, suspender o revocar sesiones (`activeSessions <= 0`) cierra de inmediato el acceso protegido. Entradas directas por hash sin sesión redirigen a `#p01` (login) sin autenticar. Las pestañas no alteran permisos. Cambiar de perfil conserva los datos compartidos. |
| **4. Vigencia automática de 1 año sin respaldo** | En `src/AdmissionReview.tsx` (`handleApprove`), se calculaba automáticamente 1 año de vigencia (`nextYear.setFullYear(nextYear.getFullYear() + 1)`) sin respaldo en el SDD 001 ni captura documental. | • `src/prototypeDomain.ts`: `validateAuthorizedValidity()`, `isRepresentationValid()`, `parseValidUntilTimestamp()`<br>• `src/AdmissionReview.tsx`: `handleApprove()`, campo `validUntil` | Se eliminó la asignación universal automática de 1 año. El formulario de Admisión exige la vigencia autorizada en formato interoperable ISO (`YYYY-MM-DD`). Se valida consistencia cronológica (fecha futura respecto de la fecha de evaluación). En `isRepresentationValid()`, una fecha expirada deniega el acceso a reservas y resultados para el dependiente. |
| **5. Pruebas que no ejecutan la aplicación** | `test/prototype-behavior.spec.ts` reproducía lógica simplificada dentro del propio caso de prueba (`simulateAssistantAsk`, `canLogin = target.status === 'ACTIVA'`) en lugar de invocar las funciones del prototipo. | • `src/prototypeDomain.ts`: módulo de funciones compartidas de dominio<br>• `test/prototype-behavior.spec.ts`: suite reescrita con 25 pruebas reales<br>• `tsconfig.json`: inclusión de `"test"` | Cero pruebas con lógica inventada localmente. Todas las pruebas importan y ejecutan las funciones compartidas con la UI (`attemptLogin`, `resetPasswordWithToken`, `isScreenAuthorized`, `validateAuthorizedValidity`, etc.). Se cubren todos los escenarios de aceptación A–F / A–E y regresiones con código real (duplicidad de citas, retención de placas radiológicas, modo degradado). |
| **6. Acceso indebido de paciente a bandeja clínica** | En `src/App.tsx` (`onLogin`), el destino a `"staff"` se decidía evaluando `access === "staff"`. Si un paciente ingresaba desde la pestaña Personal, entraba a `screen === "staff"`. En el renderizado de staff, `<Clinical>` actuaba como fallback general para cualquier perfil no administrativo, exponiendo carga y firma clínica a pacientes. | • `src/prototypeDomain.ts`: `resolveAuthorizedScreen()`, `canPerformClinicalAction()`, `isScreenAuthorized()`<br>• `src/App.tsx`: `onLogin()`, renderizado condicional de `screen === "staff"`<br>• `src/Clinical.tsx`: prop `currentUser`, comprobaciones antes de renderizar, en `submit()` y `finish()` | La pestaña seleccionada no decide el destino. Se resuelve la pantalla mediante `resolveAuthorizedScreen(account)`, redirigiendo al paciente siempre a `"dependents"`. Se eliminó `<Clinical>` como fallback genérico de `App.tsx`: sólo se monta para perfiles técnicos y validadores autorizados (`intake-lab`, `val-lab`, `intake-img`, `val-img`), mostrando panel de acceso denegado a cualquier otro. `Clinical` comprueba la matriz `canPerformClinicalAction` antes de renderizar y valida que el personal técnico no firme ni devuelva resultados. |
| **7. Validación estricta de vigencia y calendario (`startsAt <= now < endsAt`)** | En `prototypeDomain.ts`, `isRepresentationValid` permitía representaciones activas sin fecha válida (`!validUntil return true`), no validaba `startsAt` (representaciones futuras podían operar antes de tiempo) y normalizaba fechas inexistentes como `"2027-02-31"` a 3 de marzo vía `new Date()`. | • `src/prototypeDomain.ts`: `isLeapYear()`, `daysInMonth()`, `parseStrictCalendarDate()`, `validateRepresentationInterval()`, `isRepresentationValid()`<br>• `src/AdmissionReview.tsx`: captura de `startsAt` y `endsAt`<br>• `src/Dependents.tsx` y `src/representationVerifier.ts`: datos demo y verificación con intervalos explícitos ISO UTC | Se eliminó cualquier fallback permisivo. Se implementó validación estricta de días por mes y años bisiestos (rechazando fechas imposibles, texto sobrante y formatos ambiguos). Se representa el intervalo conforme al contrato `auth.schemas.ts` exigiendo `endsAt > startsAt`. Se aplica la regla `startsAt <= now < endsAt`: representaciones futuras no operan antes de `startsAt`, y a partir de `endsAt` se deniega el acceso en listados de dependientes, reservas y descargas. Si vence en pantalla, la selección revierte al titular y bloquea operaciones delegadas. |

---

## 2. Detalle de Implementación por Módulo

### A. Módulo de Lógica Compartida (`src/prototypeDomain.ts`)
- **Recuperación segura:** `requestPasswordRecovery` genera tokens vinculados únicamente a cuentas existentes. `resetPasswordWithToken` comprueba asociación de cuenta, vigencia ($\le 15$ min), estado de un solo uso (`vigente`), longitud de contraseña ($\ge 12$), y preserva estados administrativos previos.
- **Autenticación y bloqueo:** `attemptLogin` evalúa en primer orden estados administrativos inmutables por tiempo (`BLOQUEADA`/`SUSPENDIDA`). En segundo orden comprueba ventana temporal `lockedUntil`: si está vigente deniega el acceso; si expiró, limpia el bloqueo y reinicia el contador para un nuevo ciclo. Al 5to fallo consecutivo fija `lockedUntil = now + 15 min` sin mutar `status` a `"BLOQUEADA"`.
- **Autorización de pantallas:** `isScreenAuthorized` verifica sesión activa y compatibilidad de roles. Pantallas públicas (`home`, `login`) son accesibles sin credenciales. Pantallas protegidas (`dependents`, `booking`, `appointments`, `results`, `viewer`, `staff`) exigen cuenta activa y redireccionan a login si no hay sesión.
- **Vigencia documental:** `validateAuthorizedValidity` valida formato ISO `YYYY-MM-DD`, existencia y consistencia cronológica respecto al día de evaluación. `isRepresentationValid` evalúa tanto formato ISO como local y deniega operaciones delegadas ante caducidad.
- **Funciones de dominio compartidas:**
  - `checkDuplicateAppointment`: Comprueba duplicidad asistencial (mismo paciente, especialidad, fecha y estado `PROGRAMADA`).
  - `retainRadiologyAssets`: Retiene placas previas (`photos` e `images`) cuando el técnico sólo corrige el PDF diagnóstico.
  - `processAssistantQuery`: Resuelve consultas del asistente institucional, gestionando alertas de emergencia, citas locales y modo degradado.

### B. Aplicación Principal (`src/App.tsx`)
- Unificación del estado `currentSession` con clave `accountId`.
- Resolución reactiva de `currentAccount` desde el array unificado de `accounts`.
- Guardia reactiva: si el administrador revoca sesiones (`activeSessions <= 0`) o suspende/bloquea la cuenta activa, se ejecuta `logout()` cerrando la sesión de inmediato con notificación.
- Escucha del evento `hashchange` y estado inicial del enrutador protegidos mediante `isScreenAuthorized`.
- El componente `LoginForm` consume `attemptLogin`, `requestPasswordRecovery` y `resetPasswordWithToken`, desacoplando la lógica de negocio de la presentación.

### C. Bandeja de Admisión (`src/AdmissionReview.tsx`)
- Incorporación de campo obligatorio `<input type="date" required min={today} value={validUntil} />`.
- Ejecución de `validateAuthorizedValidity(validUntil)` previa a la confirmación de la aprobación.
- Registro de auditoría con la vigencia explícita y constancia documental probatoria.

### D. Componentes Clínicos y Asistente (`src/Booking.tsx`, `src/Clinical.tsx`, `src/Assistant.tsx`)
- `Booking.tsx` invoca `checkDuplicateAppointment` desde `prototypeDomain.ts`.
- `Clinical.tsx` invoca `retainRadiologyAssets` desde `prototypeDomain.ts`.
- `Assistant.tsx` delega el procesamiento de consultas a `processAssistantQuery` desde `prototypeDomain.ts`.

---

## 3. Pruebas Automatizadas y Verificación

### A. Resultados de la Suite Automatizada (`test/prototype-behavior.spec.ts`)
Comando ejecutado:
```bash
npx vitest run --config prototipo-figma/vite.config.ts prototipo-figma/test/prototype-behavior.spec.ts
```
Salida real de ejecución:
```text
 RUN  v2.1.9 C:/Users/Jhony/Desktop/semestre actual/arquitectura/Proyecto_HRH

 ✓ prototipo-figma/test/prototype-behavior.spec.ts (42 tests) 29ms

 Test Files  1 passed (1)
      Tests  42 passed (42)
   Start at  23:31:43
   Duration  832ms
```

#### Cobertura de Criterios de Aceptación:
1. **Hallazgo 1 (Recuperación de contraseña):**
   - `A. Correo desconocido → ninguna contraseña ni estado de cuenta cambia`: **PASS**
   - `B. Correo conocido → cambia únicamente la cuenta correspondiente`: **PASS**
   - `C. Contraseña anterior rechazada y nueva aceptada por la autenticación real de la maqueta`: **PASS**
   - `D. Segundo uso del mismo enlace rechazado (token de un solo uso)`: **PASS**
   - `E. Enlace vencido rechazado (>15 minutos)`: **PASS**
   - `F. Cuenta suspendida administrativamente continúa suspendida después del restablecimiento`: **PASS**
2. **Hallazgo 2 (Bloqueo temporal por intentos):**
   - `A. Cinco fallos → acceso temporalmente bloqueado`: **PASS**
   - `B. Antes del vencimiento (< 15 min) → contraseña correcta igualmente rechazada`: **PASS**
   - `C. Después del vencimiento (≥ 15 min) → contraseña correcta aceptada`: **PASS**
   - `D. Un nuevo fallo después del vencimiento no produce inmediatamente otro bloqueo de cinco intentos`: **PASS**
   - `E. Una cuenta bloqueada administrativamente no se desbloquea por el paso del tiempo`: **PASS**
3. **Hallazgo 3 (Identidad de sesión común y protección de rutas):**
   - `A. Paciente autenticado → invalidar su sesión mediante el mecanismo compartido → acceso protegido rechazado`: **PASS**
   - `B. Personal autenticado → invalidar su sesión mediante el mecanismo compartido → acceso protegido rechazado`: **PASS**
   - `C. Cambiar permisos / roles → la sesión deja de acceder a las capacidades retiradas`: **PASS**
   - `D. Abrir directamente pantallas protegidas por hash sin sesión → redirigido a login sin autenticación`: **PASS**
   - `E. Cambiar de perfil tras cerrar sesión → conserva datos compartidos`: **PASS**
   - `F. La selección de pestaña de acceso en LoginForm no altera el acceso ni concede permisos`: **PASS**
4. **Hallazgo 4 (Vigencia autorizada en Admisión y evaluación):**
   - `A. Formulario exige capturar la vigencia autorizada`: **PASS**
   - `B. Fecha en el pasado o inválida → rechazada por validación`: **PASS**
   - `C. Fecha válida → validación exitosa con timestamp normalizado`: **PASS**
   - `D. Operaciones delegadas denegadas cuando la vigencia expiró`: **PASS**
   - `E. Ninguna aprobación asigna automáticamente un año sin intervención`: **PASS**
5. **Regresiones:**
   - `Regresión 1: Evitar duplicados en citas médicas con función real`: **PASS**
   - `Regresión 2: Conservar placas radiológicas al corregir el informe PDF con función real`: **PASS**
   - `Regresión 3: Consulta al Asistente en modo degradado con función real`: **PASS**
6. **Hallazgo 6 (Impedir que un paciente entre a la bandeja clínica):**
   - `A. Ingresar credenciales de paciente desde Personal nunca muestra Clinical ni permite publicar/devolver estudios (Interacción real login + resolución)`: **PASS**
   - `B. Un paciente no accede a #p07/#p08 como personal`: **PASS**
   - `C. Administrador y auditor no obtienen acciones clínicas`: **PASS**
   - `D. Personal técnico no firma resultados`: **PASS**
   - `E. Validador accede solo al ámbito autorizado`: **PASS**
   - `F. Perfil desconocido o cuenta suspendida: acceso denegado`: **PASS**
   - `G. Retirar permisos durante una sesión elimina el acceso a la pantalla y a sus acciones`: **PASS**
7. **Hallazgo 7 (Validación estricta de vigencia y calendario `startsAt <= now < endsAt`):**
   - `A. startsAt y endsAt obligatorios conforme al contrato auth.schemas.ts`: **PASS**
   - `B. Validación estricta de existencia real de fecha (bisiestos y días por mes)`: **PASS**
   - `C. Rechazo de texto sobrante, formatos ambiguos o fechas imposibles`: **PASS**
   - `D. Conversión documentada de zona horaria Perú (America/Lima UTC-5) a UTC`: **PASS**
   - `E. Exigir endsAt > startsAt (rechazo de intervalos invertidos o nulos)`: **PASS**
   - `F. startsAt futuro: representación registrada pero no permite operar antes de startsAt`: **PASS**
   - `G. A partir de endsAt: acceso denegado (intervalo estricto startsAt <= now < endsAt)`: **PASS**
   - `H. Actualización de datos demo con intervalos explícitos`: **PASS**
   - `I. Verificación al listar dependientes, confirmar citas y descargar resultados`: **PASS**
   - `J. Si la representación vence con pantalla abierta, actualización al titular y bloqueo de operaciones delegadas`: **PASS**

### B. Verificación de Tipos y Construcción
1. **Comprobación TypeScript:**
   ```bash
   npx tsc --noEmit --project prototipo-figma/tsconfig.json
   ```
   Resultado: Código de salida `0`. Cero errores de tipos con inclusión del directorio `test/` en `tsconfig.json`.
2. **Construcción de Producción:**
   ```bash
   npm --prefix prototipo-figma run build
   ```
   Resultado: Código de salida `0`. Bundle generado en 310 ms (`dist/assets/index-CvxAxArh.js` 454.40 kB).

---

## 4. Limitaciones y Alcance Restringido

1. **Ausencia de Persistencia y Servidor:**
   - No se utiliza `localStorage`, `sessionStorage`, cookies de sesión persistentes ni llamadas HTTP a backend (PostgreSQL, Redis, MinIO).
   - La maqueta opera en memoria dentro de una sola instancia de ejecución; los datos se reinician al recargar la página.
2. **Primera Credencial de Personal (Plan 001):**
   - Sigue pendiente la decisión sobre el flujo de primera credencial para personal nuevo (entrega presencial, token temporal por correo institucional o enrolamiento presencial). Las cuentas creadas por administración quedan registradas en memoria pero no anuncian contraseña activa.
3. **Verificación Visual E2E en Navegador Real (390 px y Teclado):**
   - Las pruebas automatizadas ejecutan el código TypeScript real en entorno Node/Vitest. La verificación responsive móvil (viewport de 390 px) y de interacción física por teclado se mantiene como **NO VERIFICADA en navegador gráfico**, ya que este entorno no dispone de interfaz de visualización interactiva ni navegador con display en este turno.
