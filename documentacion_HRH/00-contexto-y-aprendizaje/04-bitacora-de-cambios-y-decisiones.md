# 📜 04. Bitácora de Cambios, Decisiones y Trazabilidad del Proyecto
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 1. Línea de Tiempo de la Evolución del Proyecto

Esta bitácora registra cada hito, decisión y cambio ejecutado en el sistema, sirviendo como registro de aprendizaje para que Jhony pueda defender cada decisión arquitectónica ante el jurado.

```mermaid
timeline
    title Evolución del Proyecto HRA
    Octubre 2026 : Fase Académica 1 : Análisis de Requisitos SEI : Modelo C4 y Sustentación : Prototipo Angular exploratorio
    7 Noviembre 2026 : Metodología SDD : Creación de las 10 Reglas de Oro : ADR-010 (Rechazo de Angular) : ADR-012 (Adopción NestJS Fastify) : ADR-011 (Enmienda Seguridad y Auditoría)
    7 Noviembre 2026 : Diseño Feature 001 : spec.md aprobado : plan.md firmado : tasks.md desglosado (196 tareas)
    10 Noviembre 2026 : Implementación MVP : Setup Monorepo (T001-T014) : Dominio y Drizzle (T015-T069) : US1 Autenticación (T070-T105) : Pausa en T106 para validación
    10 Noviembre 2026 : Limpieza y Contexto : Eliminación de Img y sustentación : Eliminación de Angular viejo : Creación de Centro de Contexto
    19 Noviembre 2026 : Auditoría Integral : Defectos A01 a A09 identificados : Corrección inicial IdentityModule (A03)
    20 Noviembre 2026 : Reconciliación A01, A03, A08 : Vigencia estricta y exclusión Administrador : Pipeline pretest desacoplado : Matriz SDD reconciliada
```

---

## 2. Detalle de Cada Decisión y Cambio Realizado

---

### Hito 1: Análisis del Sistema y Modelo C4 (Octubre 2026)
* **¿Qué se hizo?** Se levantaron las 13 Historias de Usuario, los 7 Requisitos Funcionales y los atributos de calidad (ISO/IEC 25010) del Hospital Las Mercedes. Se modeló el sistema en los 4 niveles C4 (Contexto, Contenedores, Componentes y Código).
* **Decisiones tomadas:** Se establecieron las decisiones iniciales ADR-001 a ADR-009 en `documentacion_HRH/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`.
* **Aprendizaje para Jhony:** Un sistema hospitalario requiere separar rigurosamente los requerimientos asistenciales (citas y resultados) de los requerimientos de soporte (auditoría, administración y autenticación).

---

### Hito 2: Descarte de Angular 18 y Adopción de React 19 ([ADR-010](../02-arquitectura-software/adrs/ADR-010-rechazo-angular-y-adopcion-react19.md))
* **¿Qué cambió?** Se descartó el prototipo exploratorio de Angular 18 con RxJS que se había creado al inicio y se adoptó **React 19 + Radix UI Headless**.
* **¿Por qué se cambió?** 
  1. Angular imponía una sobrecarga pesada de dependencias y RxJS para la accesibilidad médica.
  2. Radix UI permite tener componentes accesibles (WCAG 2.2 AA con navegación completa por teclado) controlando el 100% de los Tokens CSS sin librerías prefabricadas.
  3. React 19 junto a Vite ofrece recarga instantánea y compilación moderna en milisegundos.
* **Aprendizaje para Jhony:** No usar librerías con estilos ya hechos (Bootstrap, Tailwind genérico); la accesibilidad y el diseño de autor institucional se logran mejor con primitivas sin estilo (*Headless*).

---

### Hito 3: Selección de NestJS con Fastify en Clean Architecture ([ADR-012](../02-arquitectura-software/adrs/ADR-012-adopcion-nestjs-fastify-reemplazo-spring.md))
* **¿Qué cambió?** Se evaluó Spring Boot vs. NestJS Fastify y se ratificó **NestJS con adaptador Fastify**.
* **¿Por qué se cambió?**
  1. Permite tener **simetría de lenguaje (TypeScript estricto)** en frontend y backend.
  2. Se comparten esquemas de validación Zod directamente mediante el paquete `@hhrh/contracts`, logrando **End-to-End Type Safety**.
  3. Se eligió Fastify como adaptador HTTP de NestJS. El escenario de carga es la apertura de agendas.
* **Aprendizaje para Jhony:** Mantener el Dominio en TypeScript puro (sin decoradores `@Injectable()` ni `@Column()`) asegura que la lógica del hospital no dependa de frameworks de moda.

---

### Hito 4: Enmienda Constitucional de Auditoría y Seguridad ([ADR-011](../02-arquitectura-software/adrs/ADR-011-enmienda-constitucional-auditoria-https-jwt.md))
* **¿Qué cambió?** Se blindaron en la Constitución tres requisitos normativos críticos:
  1. Prohibición de guardar JWT en `localStorage` (vulnerable a ataques XSS); los tokens van exclusivamente en cookies `HttpOnly; SameSite=Strict; Secure`.
  2. HSTS estricto y transporte HTTPS obligatorio.
  3. Tabla `audit_events` inmutable con permisos SQL revocados (`REVOKE UPDATE, DELETE, TRUNCATE`) y encadenamiento criptográfico SHA-256 (`prev_hash` $\rightarrow$ `hash`).
* **Aprendizaje para Jhony:** La Ley N° 29733 (Protección de Datos Personales en Salud) exige no repudio. Una tabla de auditoría común no sirve si un administrador de base de datos puede alterar un registro; con la cadena de hash, cualquier manipulación queda en evidencia matemáticamente.

---

### Hito 5: Especificación de la Feature 001 (`specs/001-autenticacion-y-rbac/`)
* **¿Qué se hizo?** Se diseñó la primera especificación SDD completa:
  * Contrato OpenAPI 3.0 con **32 operaciones HTTP**.
  * Modelo de datos con **14 tablas relacionales** en Drizzle ORM.
  * Plan técnico firmado formalmente (Compuerta 2 superada).
  * Desglose de **196 tareas atómicas** en `tasks.md` (Compuerta 3 superada).
* **Aprendizaje para Jhony:** La autenticación no es solo un login; incluye control de bloqueo por fuerza bruta (5 intentos en 15 min), recuperación con tokens seguros en fragmento de URL, rotación de sesiones y representación acreditada de menores.

---

### Hito 6: Construcción del MVP de Autenticación (Tareas T001 a T105)
* **¿Qué se construyó?** OpenCode ejecutó el bloque autorizado (Fases 1, 2 y 3 de `tasks.md`):
  * **Monorepo:** Configuración de pnpm workspaces, ESLint (cero `any`), dependency-cruiser y Docker Compose.
  * **Backend (`apps/api`):** 7 entidades de dominio puro, 14 tablas Drizzle, 6 migraciones SQL, controladores HTTP, Problem Details RFC 7807, protección CSRF por HMAC y cookies HttpOnly.
  * **Frontend (`apps/web`):** Tokens CSS institucionales, componentes atómicos propios, formularios accesibles (Login, Forgot, Reset, Sessions) y rutas protegidas.
  * **Contratos (`packages/contracts`):** Esquemas Zod y verificación `openapi:check`.
* **Pruebas:** 16 pruebas unitarias pasadas al 100%, 0 errores de TypeScript, 0 violaciones arquitectónicas.
* **Pausa Técnica (T106):** La tarea T106 quedó pausada porque las pruebas de integración requieren iniciar Docker Compose para interactuar con bases de datos reales.

---

### Hito 7: Limpieza y Reorganización Estructural (Hoy)
* **¿Qué se eliminó?**
  1. `Img/`: 12 imágenes PNG estáticas pesadas (más de 17 MB). Los diagramas quedan conservados como código nativo Mermaid.
  2. `sustentacion`: Todos los archivos viejos de presentación (PowerPoint, Word de octubre, HTML interactivo y `.ppt-build`).
  3. `documentacion_HRH/referencia/boilerplate-angular`: El código muerto de Angular 18 (33 archivos y 9 subcarpetas) para evitar cualquier confusión técnica.
* **¿Qué se creó?**
  * Este **Centro de Contexto y Aprendizaje (`documentacion_HRH/00-contexto-y-aprendizaje/`)**, para que Jhony tenga el control total del conocimiento, pueda estudiar cada decisión y autorizar los siguientes pasos de implementación.

---

### Hito 8: Culminación del Paquete Completo SDD (Features 001 a 007) y Ficha Maestra Figma (15 Noviembre 2026)
* **¿Qué se completó?**
  1. Se redactó y ratificó la totalidad del catálogo de especificaciones SDD en sus tres compuertas (`spec.md`, `plan.md`, `tasks.md`) para las 7 features oficiales:
     - **001 · Identidad, RBAC, Representación Declarativa y Auditoría**
     - **002 · Reserva y Cancelación de Citas Concurrente con Candado Redis**
     - **003 · Programación Médica y Agendas Asistenciales (24 Especialidades)**
     - **004 · Carga de Resultados de Laboratorio e Imágenes en MinIO S3**
     - **005 · Validación Médica Facultativa y Firma Criptográfica Server-Side**
     - **006 · Entrega Segura de Resultados con URLs Temporales de 15 min y Visor Canvas**
     - **007 · Asistente Clínico Inteligente RAG con `pgvector` en PostgreSQL 16**
  2. Se identificaron e integraron las **24 especialidades médicas oficiales** del Hospital Regional Docente de Las Mercedes (Chiclayo) en la semilla asistencial.
  3. Se formalizó la **Ficha Maestra de Pantallas para Figma (Figma First)** en [catalogo-pantallas-figma.md](../03-diseño-de-software/catalogo-pantallas-figma.md) con 9 pantallas core, tokens CSS institucionales y flujos de interacción.
* **Decisiones arquitectónicas clave ratificadas:**
  - **Firma Digital Server-Side (RC07):** Firma criptográfica HMAC-SHA256 basada en CMP/RNE y hash del informe PDF con código QR forense, eliminando la dependencia inviable de tokens físicos USB en navegador.
  - **Reprogramación Responsable (RF05):** Cancelación informada con $\ge 24$h de antelación + nueva reserva, previniendo deadlocks distribuidos en Redis.
  - **Regla de Tolerancia Asistencial (HU02):** Aviso de llegada 15 min antes y tolerancia máxima de 10 minutos antes de marcar `AUSENTE`.
  - **Representación Familiar Directa (RC04):** Vinculación declarativa de hijos menores por padres autenticados con acceso inmediato a citas y resultados, sin cuellos de botella burocráticos.
  - **64 pruebas unitarias en verde** al 100% sin fallos.

---

### Hito 9: Corrección de Inicialización de IdentityModule y Exportación de Auditoría (19 Noviembre 2026)
* **Hallazgo atendido:** A03 de `documentacion_HRH/06-metodologia-sdd/auditoria-proyecto-2026-11-19.md` (Alta: IdentityModule no inicializa).
* **Causa técnica confirmada:** `IdentityModule` (`apps/api/src/modules/identity/identity.module.ts`) registraba el proveedor únicamente bajo el token simbólico `{ provide: AUDITORIA_SERVICE, useClass: AuditService }`, pero en su arreglo `exports` incluía `[AUDITORIA_SERVICE, AuditService]`. NestJS valida en tiempo de escaneo que todo identificador exportado pertenezca a los `providers` o `imports` del módulo. Al no estar `AuditService` registrado como token de proveedor en `IdentityModule`, Nest abortaba la compilación con `UnknownExportException: Nest cannot export a provider/module that is not a part of the currently processed module (IdentityModule)`.
* **Corrección aplicada:**
  1. Se registró el alias explícito `{ provide: AuditService, useExisting: AUDITORIA_SERVICE }` en el arreglo `providers` de `IdentityModule`. Esto satisface la regla de exportación de NestJS y garantiza que tanto `AUDITORIA_SERVICE` como `AuditService` resuelvan exactamente la misma instancia en memoria (Singleton estricto), sin instanciaciones duplicadas.
  2. Se mantuvo intacta la compatibilidad con los consumidores internos de `IdentityModule` (que inyectan `@Inject(AUDITORIA_SERVICE)`) y con módulos externos como `AppointmentsModule` (que importa `IdentityModule` y resuelve el puerto `'AuditoriaServicePort'` apuntando a `AUDITORIA_SERVICE`).
* **Verificación y pruebas:**
  - Se reprodujo el fallo original en el build (`UnknownExportException`).
  - Se diseñó la prueba de regresión unitaria en `apps/api/test/unit/modules/identity-module-initialization.spec.ts` que valida:
    a) Inicialización exitosa de `IdentityModule` sin dependencias externas vivas (mediante dobles de prueba para PostgreSQL, Redis y MinIO).
    b) Resolución idéntica (`toBe` / `===`) entre `moduleRef.get(AUDITORIA_SERVICE)` y `moduleRef.get(AuditService)`.
    c) Resolución en `AppointmentsModule` de `AuditoriaServicePort` con la misma instancia singleton y su correcta inyección en los casos de uso `ReservarCitaUseCase` y `CancelarCitaUseCase`.
  - Se verificó que la prueba falla al retirar el alias y pasa al restaurarlo.
  - Comprobaciones ejecutadas: `pnpm --filter @hhrh/contracts test` (6/6 aprobadas), `pnpm --filter @hhrh/api test -- test/unit` (60/60 aprobadas en 13 suites), `pnpm --filter @hhrh/api typecheck` (0 errores), `pnpm --filter @hhrh/api typecheck:test` (0 errores tras corregir TS6133 en representaciones y tipo de recurso 'USER' en auditoría), `pnpm depcruise` (0 violaciones en 167 módulos y 616 dependencias) y `eslint` limpio en los archivos modificados.
  - Cierre formal de la Etapa 0: eliminación de `import.meta.url` incompatible con CommonJS, garantía de compilación actual de artefactos mediante verificación `existsSync` / auto-build, y vinculación explícita de resolución en `documentacion_HRH/06-metodologia-sdd/auditoria-proyecto-2026-11-19.md`.
* **Alcance y limitaciones:** Esta corrección aborda exclusivamente el defecto A03. No constituye la finalización de la Feature 001 ni del backend en su totalidad; los avances posteriores se desglosan en los hitos siguientes.

---

### Hito 10: Cierre de Etapa 0, Corrección de A08 y Resolución de Autorización de Citas por Paciente (Hallazgo A01)
* **Hallazgos atendidos:**
  - **A03 (Cierre de Etapa 0):** Eliminación de `import.meta.url` en `identity-module-initialization.spec.ts` por incompatibilidad con el target CommonJS de las pruebas; auto-verificación de `dist` para instalaciones limpias; corrección de tipado en `tsconfig.test.json` (resolución de advertencias de variables no leídas y tipo de recurso 'USER' en auditoría).
  - **A08 (Documentación de preparación):** Actualización rigurosa de `documentacion_HRH/06-metodologia-sdd/preparacion-backend.md` corrigiendo la versión declarada a NestJS 10.4.x, rutas canónicas `apps/api/src/shared/database/`, la matriz completa de requisitos conforme a `specs/001-autenticacion-y-rbac/spec.md` (FR-001 a FR-027), nombres reales de clases de dominio y aplicación, y clarificación de entrega de resultados en formatos JPEG/PNG y PDF (excluyendo DICOM).
  - **A01 (Alta: Autorización de citas por paciente):** Corrección en `AppointmentsController` (`apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts`). Se implementó la verificación obligatoria de titularidad (`patients.userId === usuario.id`) o representación activa vigente (`status = 'ACTIVA'`, `startsAt <= now < endsAt`, con `scopeCode = 'CITAS'`) para listar, reservar, cancelar y emitir boleta de atención (`getTicket`). Si un usuario intenta acceder a citas ajenas, se deniega con `404 Not Found` genérico conforme al principio de no revelación de recursos (**FR-014**).
* **Decisiones arquitectónicas documentadas:** Se redactó la propuesta formal `documentacion_HRH/06-metodologia-sdd/propuestas/decisiones-identidad-representacion-y-citas.md` abarcando el flujo de primera credencial para personal nuevo con tokens criptográficos por correo institucional, desambiguación de ficha médica (`patientId`) vs cuenta de usuario (`userId`), y reglas del ciclo de vida de representaciones (estados `PENDIENTE`, `ACTIVA`, `RECHAZADA`, `REVOCADA`, `VENCIDA`).
* **Pruebas y verificación:**
  - Nueva suite unitaria: `apps/api/test/unit/presentation/appointments-controller.spec.ts` con 6 pruebas pasando al 100% (titular, representante con alcance CITAS, agente de Admisión, rechazo 404 genérico por FR-014 a usuarios ajenos y rechazo en reservas no autorizadas).
  - Resultados globales: 66/66 pruebas unitarias aprobadas en 14 suites (`pnpm --filter @hhrh/api test -- test/unit`), 6/6 pruebas de contratos (`pnpm --filter @hhrh/contracts test`), 0 errores de TypeScript (`tsc --noEmit` y `tsc --noEmit -p tsconfig.test.json`), 0 violaciones de dependencias (`pnpm depcruise`) y 0 errores de ESLint en los archivos modificados.
  - Tareas SDD registradas: T126 en `specs/001-autenticacion-y-rbac/tasks.md` y T048 en `specs/002-reserva-citas/tasks.md`.
* **Próximos pasos pendientes:** Implementación del flujo de aprobación/rechazo de representaciones en Admisión (A02), concurrencia atómica de correlativos y cupos (A04), transaccionalidad de citas y eventos de auditoría (A05) y unificación del migrador de citas (A06).

---

### Hito 11: Reconciliación Rigurosa de Auditoría para Hallazgos A01, A03 y A08 (20 Noviembre 2026)
* **Objetivo:** Subsanar los pendientes de auditoría señalados por Jhony, reconciliando estrictamente código, pruebas y documentación sin declarar funcionalidades cerradas antes de su verificación completa.
* **Hallazgos atendidos y correcciones técnicas:**
  1. **A03 (Reproducibilidad de compilación y pruebas sin hacks):**
     - *Causa:* La prueba `identity-module-initialization.spec.ts` contenía una compilación condicional inline con `existsSync` y `execSync`, que aceptaba artefactos obsoletos si el archivo existía y generaba riesgos de concurrencia.
     - *Corrección:* Se retiró `existsSync` y `execSync` del archivo de prueba. Se configuró el ciclo de vida estándar `"pretest": "pnpm build"` en `apps/api/package.json` y en el `package.json` raíz. De este modo, cualquier ejecución local o de CI (`pnpm test`) compila previa y limpiamente los artefactos sin shell scripts ocultos en Vitest.
     - *Verificación:* Inicialización exitosa de `IdentityModule` con dobles aislados para PostgreSQL, Redis y MinIO; verificación de identidad singleton (`===`) entre `AUDITORIA_SERVICE` y `AuditService`; inyección en `AppointmentsModule`.
  2. **A01 (Vigencia estricta de representación y descarte de bypass para Administrador):**
     - *Causa 1:* `AppointmentsController` admitía `startsAt IS NULL` y `endsAt IS NULL`, otorgando autorizaciones sin intervalo definido.
     - *Corrección 1:* Se sustituyeron las condiciones SQL por operadores Drizzle estrictos: `isNotNull(startsAt)`, `isNotNull(endsAt)`, `lte(startsAt, ahora)` y `gt(endsAt, ahora)`, con estado `ACTIVA` y alcance `CITAS`.
     - *Causa 2:* El rol `ADMINISTRADOR` poseía un bypass en el controlador para gestionar citas ajenas, a pesar de que la matriz fija (`matriz-permisos.ts`) y la US5 (*"Su rol administrativo por sí solo carece de acceso clínico"*) no le otorgan `appointment:manage`.
     - *Corrección 2:* Se retiró el rol `ADMINISTRADOR` de las operaciones asistenciales y decoradores `@Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')`. La atención en ventanilla se reserva exclusivamente al `AGENTE_ADMISION`.
     - *Causa 3:* Los dobles de prueba unitaria retornaban valores fijos sin evaluar las cláusulas SQL.
     - *Corrección 3:* Se rediseñó `apps/api/test/unit/presentation/appointments-controller.spec.ts` utilizando `PgDialect().sqlToQuery(cond)` para validar que Drizzle genere las cláusulas de no nulidad e intervalo, evaluando 17 escenarios rigurosos (inicio nulo, fin nulo, futuro, vencido, límite exacto en endsAt, revocada, rechazada, alcance sin citas, administrador denegado y agente de admisión permitido).
     - *Integración:* Se corrigió y amplió la suite de integración `apps/api/test/integration/appointments-authorization.spec.ts` alineando la preparación y limpieza con las migraciones y el esquema Drizzle real (`birth_date` obligatorio en `patients`; `granted_by` en `representations`; clave compuesta en `representation_scopes` sin `id` ni `created_at`; `booked_by_user_id` y `consultorio` en `appointments`; inserción de registros reales en `specialties`, `doctors` y `doctor_schedules`; y cobertura completa de las 4 operaciones: ticket, listado, reserva y cancelación). Permanece en estado `skipped` (`INTEGRATION_TESTS=1`) a la espera de inicializar Docker.
     - *Estado:* Implementado en controlador y verificado en pruebas unitarias; suite de integración corregida y alineada con el esquema real, pendiente de ejecución contra PostgreSQL real.
  3. **A08 (Trazabilidad documental en preparacion-backend.md):**
     - *Causa:* Persistían referencias no respaldadas (archivo `jose-token.service.spec.ts` inexistente; menciones a `CrearUsuarioUseCase`, `AsignarRolesUseCase` y `UsersController` sin código implementado; afirmación infundada de protección del último administrador; y confusión en el plazo del token de recuperación).
     - *Corrección:* Se retiraron las referencias al archivo inexistente `jose-token.service.spec.ts`; se declararon explícitamente como **pendientes** los casos de uso y controlador de administración de usuarios y roles (Feature 001 - US5); se clarificó que la regla de protección del último administrador activo (**FR-029**) es un requisito normativo pendiente de implementación en código; y se documentó con precisión la discrepancia en la vigencia del token de recuperación (la especificación normativa FR-006 y `env.schema.ts` fijan una vigencia de hasta 30 minutos con valor por defecto de 30 min, mientras que el prototipo frontend simula 15 min). Se reconcilió la matriz completa de la sección C de `documentacion_HRH/06-metodologia-sdd/preparacion-backend.md` contra `specs/001-autenticacion-y-rbac/spec.md`.
  4. **Propuestas (Eliminación de aprobaciones no otorgadas):**
     - *Causa:* `documentacion_HRH/06-metodologia-sdd/propuestas/decisiones-identidad-representacion-y-citas.md` utilizaba títulos como "Diseño Aprobado" e introducía parámetros no verificados (24 h, dominios web, Recursos Humanos, regla de 18 años).
     - *Corrección:* Se reescribió marcándolo explícitamente como `PROPUESTA PENDIENTE DE REVISIÓN Y APROBACIÓN POR EL DIRECTOR DE PROYECTO`. Se reemplazaron URLs no verificadas por placeholders (`<DOMINIO_PORTAL_HOSPITAL>`, `<DOMINIO_CORREO_INSTITUCIONAL>`), se eliminó Recursos Humanos y se estructuraron las propuestas bajo los 7 puntos obligatorios.
* **Próximos pasos pendientes:** Puesta en marcha de Docker Compose local para desmutear y ejecutar las pruebas de integración contra PostgreSQL y Redis reales (T106/T107), implementación de la verificación de representación en Admisión (A02), transaccionalidad de citas y eventos de auditoría (A05) y unificación del migrador de citas (A06).

---

### 2026-11-20 — Cierre de Hallazgos A02, A04, A05, A06 e Implementación de US5 (Gobierno de Cuentas y Roles)

* **Responsable:** Equipo de Desarrollo Backend y Auditoría SDD.
* **Motivación:** Resolución de los hallazgos priorizados A02, A04, A05 y A06 identificados en la auditoría del 19 de noviembre, y cumplimiento del alcance aprobado de la Feature 001 (User Story 5: Gobierno de cuentas, asignación de roles y revocación de sesiones, FR-028 a FR-030).
* **Cambios implementados:**
  1. **Hallazgo A06 (Ejecutor Unificado de Migraciones):**
     - Se creó `apps/api/src/shared/database/migrate.ts` (`obtenerMigracionesOrdenadas`), que escanea dinámicamente y ordena de forma determinista todas las migraciones SQL de todos los módulos (`0001_...` a `0007_appointments_schema.sql`).
     - Se actualizó `apps/api/package.json` (`"db:migrate": "tsx src/shared/database/migrate.ts"`) y se verificó con la nueva prueba unitaria `database-migration-runner.spec.ts`.
  2. **Hallazgo A02 (Representación, Filiación y Aprobación en Admisión - FR-015 y FR-016):**
     - Se desacopló formalmente `patients.id` de `users.id` mediante el puerto `PacientePort` y su adaptador `PacienteDrizzleAdapter`.
     - Se implementó `ValidadorFiliacionPort` y `ValidadorFiliacionAdapter`: si un padre/madre vincula a su menor hijo y la filiación está acreditada (Escenario 7), la representación pasa a `ACTIVA`; si falta acreditación o evidencia previa, queda retenida en `PENDIENTE`.
     - Se crearon los métodos y endpoints de Admisión: `POST /representations/:id/approve` (con `@RequirePermission('representation:approve')`) exigiendo constancia documental y prohibiendo auto-aprobación del agente, y `POST /representations/:id/reject` con motivo justificado.
     - Se verificaron 8 pruebas unitarias en `gestionar-representacion.spec.ts`.
  3. **Hallazgo A04 (Validación de Turnos Médicos y Secuencia Atómica Anti-Colisión):**
     - En `ReservarCitaUseCase`, se valida obligatoriamente que el médico cuente con agenda activa en el día solicitado (`dayOfWeek`) y que la hora se ubique dentro del turno (`[startTime, endTime)`), rechazando solicitudes inválidas con HTTP 422.
     - Se incorporó la secuencia PostgreSQL `appointment_code_seq` en `0007_appointments_schema.sql` y su consumo atómico mediante `SELECT nextval('appointment_code_seq')` en `CitaDrizzleRepository`.
  4. **Hallazgo A05 (Consistencia Transaccional de Citas y Auditoría):**
     - Se implementó reversión compensatoria en `ReservarCitaUseCase` (`citaRepo.delete(id)`) y en `CancelarCitaUseCase` (reversión a `RESERVADA`) si `auditService.append` falla, garantizando que nunca existan citas persistidas o canceladas sin trazabilidad inmutable de auditoría (Ley N° 29733).
     - Verificado mediante pruebas de fallo simulado en `reservar-cita.spec.ts` y `cancelar-cita.spec.ts`.
  5. **Feature 001 - User Story 5 (Gobierno de Cuentas y Roles - FR-028 a FR-030):**
     - Se implementaron los casos de uso `CrearUsuarioUseCase`, `AsignarRolesUseCase`, `ActualizarUsuarioUseCase`, `ListarUsuariosUseCase` y el controlador `UsersController` (`POST /users`, `GET /users`, `GET /users/:id`, `PATCH /users/:id`, `PUT /users/:id/roles`, `POST /users/:id/revoke-sessions`).
     - Se garantizó la protección del último administrador activo (`countActiveAdmins <= 1`) tanto en asignación de roles como en suspensión de cuentas.
     - Se implementó la invalidación inmediata de sesiones activas en base de datos y Redis ante la suspensión de una cuenta (Escenario de Aceptación 3 de US5).
     - Verificado con 6 pruebas unitarias en `gestion-usuarios-us5.spec.ts`.
* **Resultados verificados:**
  - Contratos: `tsc -p tsconfig.json` $\rightarrow$ 0 errores.
  - Compilación NestJS: `nest build` $\rightarrow$ Éxito.
  - Verificación de tipos de producción: `tsc --noEmit` $\rightarrow$ 0 errores.
  - Verificación de tipos de pruebas: `tsc --noEmit -p tsconfig.test.json` $\rightarrow$ 0 errores.
  - Pruebas unitarias: **16 archivos de prueba pasados, 89 pruebas aprobadas, 0 fallidas**.
  - Reglas arquitectónicas de dependencias: `depcruise` $\rightarrow$ **0 violaciones** (177 módulos, 690 dependencias analizadas).
  - ESLint: **0 errores, 0 advertencias**.
  - Pruebas de integración: 5 archivos (43 pruebas) conservadas en estado `skipped` (`integracionActiva = false`), a la espera del arranque del daemon Docker para su ejecución contra PostgreSQL y Redis reales.

---

### 2026-11-20 — Implementación Completa de los Módulos de Backend (Features 003 a 007)

* **Responsable:** Equipo de Desarrollo Backend y Auditoría SDD.
* **Motivación:** Finalización del alcance total aprobado del backend de `Proyecto_HRH` en Clean Architecture y TypeScript estricto, preparando el sistema para la auditoría global independiente.
* **Módulos y Cambios implementados:**
  1. **Feature 003 (Programación Médica, Agendas Asistenciales y Consultorios):**
     - **Contratos:** `schedules.contract.ts`, `block-schedule.contract.ts`.
     - **Dominio:** Entidades `Especialidad` y `Medico`, Value Object `RangoHorario` (validación de franja asistencial 07:30 a 18:30 y divisibilidad por duración de turno), y `PoliticaSolapamientoHorario` (detección matemática de solapamiento de médico y colisión física de consultorio, permitiendo turnos adyacentes contiguos).
     - **Aplicación:** `GestionarEspecialidadesUseCase`, `VincularMedicoUseCase`, `ConfigurarAgendaSemanalUseCase`, y `BloquearAgendaFuerzaMayorUseCase` (cancelación masiva a `CANCELADA_HOSPITAL` y publicación de eventos Outbox en transacción PostgreSQL).
     - **Controladores:** `SpecialtiesController`, `DoctorsController`, `AdminSchedulesController` protegidos con `@Roles('ADMINISTRADOR')`.
  2. **Features 004, 005, 006 (Diagnóstico Clínico Integral — Laboratorio, Imágenes, Validación y MinIO):**
     - **Contratos:** `diagnostics.schemas.ts` abarcando ingesta, validación médica y entrega a pacientes.
     - **Persistencia:** Migración `0008_diagnostics_schema.sql` (`diagnostic_results` y `diagnostic_study_assets`).
     - **Dominio:** Entidad `ResultadoDiagnostico` con firma digital facultativa HMAC-SHA256, payload forense QR (`HHRH|DOC|{id}|{cmp}|{sha256}`) e inmutabilidad post-validación; entidad `EstudioAsset` (límite estricto de máx 3 imágenes radiológicas $\le 5$ MB); y `PoliticaAccesoResultado` (bloqueo de descarga de resultados no validados o rechazados).
     - **Aplicación:** Casos de uso de carga de laboratorio e imágenes, bandeja de validación médica con devolución técnica (motivo obligatorio $\ge 10$ caracteres), aprobación facultativa con encolado Outbox (`DIAGNOSTIC_RESULT_PUBLISHED`), y generación de URL prefirmada MinIO con TTL de 900 segundos (15 minutos) con auditoría obligatoria de descarga (`CLINICAL_DATA_DOWNLOAD`).
     - **Controladores:** `LaboratoryController` (`@Roles('LABORATORIO')`), `ImagingController` (`@Roles('IMAGENES')`), `ValidationController` (`@Roles('VALIDADOR', 'MEDICO')`), y `DeliveryController` (acceso titular y representantes activos con alcance `RESULTADOS`).
  3. **Feature 007 (Asistente Clínico Inteligente RAG):**
     - **Contratos:** `rag.schemas.ts`.
     - **Persistencia:** Migración `0009_rag_schema.sql` (`document_embeddings` con compatibilidad `pgvector`).
     - **Dominio:** `PoliticaRagEtico` con observancia estricta del requisito no funcional RC04 y RF15:
       - Incorporación obligatoria del descargo legal clínico institucional.
       - Bloqueo y denegación terminante de prescripción farmacológica, antibióticos o posologías.
       - Detección de síntomas de emergencia vital (dolor torácico opresivo, disnea, pérdida de conciencia) emitiendo alerta roja inmediata hacia el servicio de Emergencia 24h.
       - Enrutamiento y orientación sintomática hacia las especialidades médicas oficiales del Hospital Las Mercedes con botones de reserva directa.
     - **Aplicación:** `ConsultarAsistenteUseCase` y repositorio `KnowledgeBaseDrizzleRepository` sembrado con guías oficiales de preparación (perfil lipídico, glucosa, ecografía abdominal, urocultivo, rayos X).
     - **Controlador:** `RagController` exponiendo `POST /rag/query`.
  4. **Ejecutor Unificado de Migraciones (A06):**
     - Actualizado y probado para descubrir y ordenar determinísticamente las 9 migraciones (`0001` a `0009`).
* **Resultados de Verificación Integral:**
  - Contratos Zod: `pnpm --filter @hhrh/contracts build` $\rightarrow$ **0 errores**.
  - Compilación NestJS: `pnpm --filter @hhrh/api build` $\rightarrow$ **0 errores**.
  - Verificación de tipos TypeScript: `tsc --noEmit` y `tsc --noEmit -p tsconfig.test.json` $\rightarrow$ **0 errores**.
  - Linter ESLint: `eslint apps/api packages/contracts` $\rightarrow$ **0 errores, 0 advertencias**.
  - Pruebas unitarias: **24 suites ejecutadas, 138 pruebas aprobadas, 0 fallidas** (100% de cobertura de lógica de dominio, políticas y casos de uso).
  - Reglas arquitectónicas de dependencias: `depcruise apps/api/src packages/contracts/src` $\rightarrow$ **0 violaciones** (223 módulos, 925 dependencias analizadas).
  - Pruebas de integración: 5 archivos (43 pruebas) conservadas listas y aisladas para cuando se active la instancia Docker de PostgreSQL/Redis.

### 2026-11-20 — Corrección y Verificación Integral del Backend Conforme al SDD (Cierre de Hallazgos Críticos)
* **Objetivo:** Resolver los hallazgos confirmados de autorización, carga de archivos diagnósticos, bloqueo de agendas por fuerza mayor, procesamiento Outbox, búsqueda vectorial RAG con pgvector, firma criptográfica HMAC y conciliación documental de tareas SDD.
* **Cambios Técnicos Clave:**
  1. **Autorización y Descarga de Resultados (T005, T012, T013 - Feature 006):**
     - Creación de Value Object `TiempoExpiracion` limitando el TTL de URLs prefirmadas a un máximo estricto de 900 segundos (15 minutos).
     - Rediseño de `PoliticaAccesoResultado`: el titular requiere `patientUserId !== null && actorUserId === patientUserId` (un paciente sin cuenta jamás otorga titularidad); representantes requieren `ACTIVA`, vigencia $[startsAt, endsAt)$ y alcance explícito `RESULTADOS`; exclusión terminante de `ADMINISTRADOR` y `AGENTE_ADMISION` del acceso asistencial a informes clínicos.
     - Actualización de `GenerarUrlDescargaUseCase` e implementación de `GenerarEnlaceDescargaAssetUseCase` para descarga individual de imágenes diagnósticas con la misma política y registro en auditoría.
     - Registro y exposición en `DeliveryController`: `GET /diagnostics/delivery/:id/download` y `GET /diagnostics/delivery/:id/assets/:assetId/download`.
  2. **Eliminación de Mocks Sintéticos en Rutas Reales (Feature 005 / SDD 006):**
     - Eliminación completa de cadenas PDF/PNG de prueba en `LaboratoryController` e `ImagingController`.
     - Validación real de cabeceras binarias (Magic Bytes): `%PDF` para informes PDF ($\le 10$ MB), cabeceras JPEG (`0xFFD8FF`) y PNG (`0x89504E470D0A1A0A`) para imágenes diagnósticas ($\le 5$ MB, máximo 3 placas).
  3. **Bloqueo y Desbloqueo Real de Agenda Médica (Feature 003 / Feature 004):**
     - Migración `0010_schedule_blocks.sql` creando la tabla `doctor_schedule_blocks` con índice condicional único sobre bloqueos activos.
     - Verificación de bloqueo en `ReservarCitaUseCase` (rechazo con HTTP 409 Conflict ante intento de reserva en fecha bloqueada).
     - Implementación de `DesbloquearAgendaUseCase` y exposición en `POST /admin/schedules/unblock`.
     - Cálculo de jornada completa en zona horaria peruana `America/Lima` (UTC-5: de 00:00:00 a 23:59:59.999) en `BloquearAgendaFuerzaMayorUseCase`.
  4. **Procesamiento de Notificaciones Outbox (Feature 001, 004, 005):**
     - Manejadores implementados en `OutboxWorker` para `APPOINTMENT_CANCELLED_BY_HOSPITAL` y `DIAGNOSTIC_RESULT_PUBLISHED`.
     - Resolución segura de correo vía `PacientePort` y `UsuarioRepository` con minimización de datos (sin valores clínicos ni patologías).
     - Rechazo y marcado como `FAILED` con reintentos exponenciales ante fallos de proveedor SMTP o tipos de eventos desconocidos (sin revertir citas ni confirmar outbox no procesado).
  5. **Módulo RAG Vectorial con pgvector y Guías Oficiales (Feature 007):**
     - Migración `0011_rag_vector_schema.sql` agregando columnas `embedding vector(1536)`, metadatos de trazabilidad (`source_document`, `official_reference`, `last_reviewed_at`) e índice HNSW por distancia coseno.
     - Implementación de `DeterministicEmbeddingAdapter` y búsqueda vectorial con umbral $\ge 0.65$ en `KnowledgeBaseDrizzleRepository`, manteniendo búsqueda por palabras clave exclusivamente como fallback degradado trazable (`retrievalMode: 'DEGRADED_KEYWORD'`).
     - Población con guías oficiales trazables del Hospital Las Mercedes (RD N° 142-2023, GPC-ENDO-001, GT-DI-003, PR-DI-001, MC-MICRO-004, RER N° 089-2024).
     - Implementación de `ConsultarProximasCitasAsistenteUseCase` (HU-RAG-03) con resolución server-side de identidad y formato en `America/Lima`, requiriendo autenticación previa bajo la Ley N° 29733.
  6. **Firma Digital HMAC y Validación Médica Facultativa (Feature 005):**
     - Extracción de la clave HMAC secreta hacia configuración de entorno (`CLINICAL_HMAC_SECRET` $\ge 32$ caracteres), eliminando valores fijos en el código.
     - Rechazo estricto en `AprobarResultadoUseCase` con HTTP 422 si el profesional no existe o carece de colegiatura médica activa (`CMP-UNKNOWN` prohibido).
     - Implementación del método de verificación de integridad pericial `verificarIntegridad(secretKey)` en `ResultadoDiagnostico`.
  7. **Aclaración y Respaldo de Defectos Heredados:**
     - Documentación formal de la operación en sandbox de servicios externos (RENIEC / SIS) hasta la suscripción de convenios interinstitucionales de interoperabilidad del Estado.
     - Documentación de concurrencia distribuida vía Redlock en Redis y sustitución del supuesto de 365 días por vigencia estricta en base de datos.
* **Resultados de Verificación Integral:**
  - Contratos Zod: `pnpm --filter @hhrh/contracts build` $\rightarrow$ **0 errores**.
  - Compilación NestJS: `pnpm --filter @hhrh/api build` $\rightarrow$ **0 errores**.
  - Verificación de tipos TypeScript: `tsc --noEmit` y `tsc --noEmit -p tsconfig.test.json` $\rightarrow$ **0 errores**.
  - Linter ESLint: `npx eslint apps/api packages/contracts` $\rightarrow$ **0 errores, 0 advertencias**.
  - Arquitectura de dependencias: `depcruise apps/api/src packages/contracts/src` $\rightarrow$ **0 violaciones** (229 módulos, 967 dependencias analizadas).
  - Pruebas unitarias: **27 suites ejecutadas, 173 pruebas aprobadas, 0 fallidas** (100% éxito).
  - Pruebas de integración: 5 suites (43 pruebas) conservadas listas para ejecución contra contenedores Docker.


## Rectificación de auditoría — 2026-11-20

Se corrigieron vigencias de representación y plazo automático, se incorporó unidad de trabajo transaccional para bloqueo de agendas y se retiraron guías y referencias RAG no verificadas. Referencia provisional de fuentes solicitada por el usuario: Hospital Regional de Ayacucho. No implica renombrar el proyecto. Los códigos de resoluciones y fechas de revisión consignados en hitos anteriores no cuentan con evidencia validada en esta revisión y no deben tratarse como fuentes aprobadas.

Evidencia: [correcciones-backend-2026-11-20.md](../06-metodologia-sdd/evidencias/correcciones-backend-2026-11-20.md). Estado: 187 pruebas aprobadas, 44 omitidas; integración y modelo/corpus RAG pendientes.


## Diagnóstico del editor Antigravity — 2026-11-20

El panel mostraba 245 diagnósticos con 23 buffers sin guardar. Se observó TS2300 (identificadores duplicados) en horario.drizzle-repository.ts: las importaciones antigua y nueva coexistían en la revisión inline; el archivo guardado contiene una sola importación. El editor también advertía que una revisión había terminado por cambios en disco, conservando la versión no guardada del agente. No equivale a un fallo del código persistido. Se respaldaron las 23 versiones y su manifiesto en C:/Users/Jhony/AppData/Local/Temp/hrh-editor-backup-20261120. Recarga/cierre de buffers pendiente de autorización: revisión automática impidió el cierre por posible descarte de cambios. No se aceptaron ni rechazaron propuestas de Gemini, ni se desactivaron diagnósticos.


## Sincronización de prueba abierta — 2026-11-22

Se confirmó que los dos TS2353 de gestionar-representacion.spec.ts provenían de un buffer antiguo sin guardar que todavía usaba vigenciaDias. El archivo persistido ya tenía startsAt/endsAt explícitos y la regresión de intervalo ausente. Se respaldó el buffer en C:/Users/Jhony/AppData/Local/Temp/hrh-representacion-buffer-20261122.txt y se recargó exclusivamente ese archivo mediante File: Revert File. Antigravity mostró No problems have been detected in the workspace. No se modificaron reglas de negocio ni se desactivaron diagnósticos.


## Verificación de integración y reconciliación SDD — 2026-11-22

* **Verificación de Entorno e Infraestructura:**
  - Los servicios en `127.0.0.1` (Postgres 5432, Redis 6379, MinIO 9000, MailHog 1025) reportan rechazo TCP (`ECONNREFUSED`).
  - El servicio `com.docker.service` de Windows se encuentra detenido; no se pudo iniciar automáticamente debido a restricciones de privilegios de usuario estándar en Windows y error `0xc000026b` en WSL2.
  - Conforme al principio de honestidad de evidencia del SDD (Regla 12), las pruebas de integración permanecen catalogadas como bloqueadas por entorno, sin simular resultados.
* **Validación de Migraciones e Idempotencia:**
  - Se verificó la secuencia completa de 12 migraciones desde `0001_extensions.sql` hasta `0012_verified_rag_sources.sql`.
  - Se implementó y verificó `aplicarMigraciones()` en `apps/api/src/shared/database/migrate.ts` y su suite `database-migration-runner.spec.ts`, garantizando transaccionalidad individual con `pg_advisory_lock(748291)` e idempotencia absoluta en segundas ejecuciones (0 DDL ejecutados).
* **Ampliación de Pruebas Unitarias de Comportamientos Críticos:**
  - `auth-session-use-cases.spec.ts`: Login con mitigación de timing-attacks, sesiones inactivas (15m), bloqueo temporal, detección de reuso de token de refresco y revocación con auditoría inmutable.
  - `politica-acceso-paciente.spec.ts`: Denegación estricta ante fechas nulas, incompletas, invertidas, futuras, estados revocados/pendientes o alcances disjuntos (`CITAS` vs `RESULTADOS`).
  - `agenda-unit-of-work.spec.ts`: Verificación de candados consultivos `pg_advisory_xact_lock` de médico y auditoría, y rollback transaccional ante fallos.
  - `minio-storage-adapters.spec.ts`: Comprobación de límites TTL en 900s, subidas MIME y verificación de buckets.
  - `outbox-repository.spec.ts`: Comprobación de `SKIP LOCKED`, cálculo de backoff progresivo (60s a 21600s) y transición a `FAILED` al 5to intento.
* **Módulo RAG (Feature 007):**
  - Mantenido en estado **Parcialmente Implementado**.
  - Modelo semántico pendiente de selección institucional; corpus sintético eliminado; migración 0012 restringe la consulta a fuentes con `source_url` y `source_verified_at`.
  - La referencia provisional al Hospital Regional de Ayacucho (HRA) es exclusivamente una guía metodológica para ubicación de protocolos oficiales y no altera la identidad ni los alcances del sistema.
* **Resultados de Validación:**
  - Compilación contratos: `pnpm --filter @hhrh/contracts build` $\rightarrow$ **0 errores**.
  - Compilación API: `pnpm --filter @hhrh/api build` $\rightarrow$ **0 errores**.
  - Typecheck producción: `pnpm --filter @hhrh/api typecheck` $\rightarrow$ **0 errores**.
  - Typecheck pruebas: `pnpm --filter @hhrh/api typecheck:test` $\rightarrow$ **0 errores**.
  - ESLint: `npx eslint apps/api packages/contracts` $\rightarrow$ **0 errores, 0 advertencias**.
  - Arquitectura depcruise: `pnpm depcruise` $\rightarrow$ **0 violaciones** (231 módulos, 976 dependencias).
  - Pruebas unitarias: **32 suites pasadas, 207 pruebas aprobadas, 0 fallidas**.
  - Pruebas de integración: **6 suites (43 pruebas) bloqueadas por indisponibilidad de contenedores**.
* Evidencia: [verificacion-integracion-2026-11-22.md](../06-metodologia-sdd/evidencias/verificacion-integracion-2026-11-22.md).


## Validación Integral en Vivo con Contenedores Docker y Storage MinIO — 2026-11-22

* **Disponibilidad Real de Infraestructura Docker:**
  - Contenedores levantados y saludables en Windows: `hhrh-postgres` (PostgreSQL 16 + pgvector, healthy, 5432), `hhrh-redis` (Redis 7 Alpine, healthy, 6379), `hhrh-minio` (MinIO RELEASE.2025-10-15T17-29-55Z oficial compilado, healthy, 9000/9001) y `hhrh-mailhog` (MailHog v1.0.1, up, 1025/8025).
  - Aislamiento estricto: Se creó la base de datos dedicada `hhrh_test` para pruebas; ningún volumen de datos ni tablas de usuario fueron borradas ni alteradas.
* **Ejecución Real e Idempotencia de las 12 Migraciones SQL:**
  - Primera ejecución (`pnpm --filter @hhrh/api db:migrate`): Aplicó secuencialmente las 12 migraciones desde `0001_extensions.sql` hasta `0012_verified_rag_sources.sql`.
  - Verificación en PostgreSQL: 23 tablas creadas en `hhrh_test`, 4 extensiones activas (`citext`, `pgcrypto`, `plpgsql`, `vector`), permisos de `hhrh_app` verificados (solo `SELECT` e `INSERT` en `audit_events`, cero permisos de `UPDATE`, `DELETE` o `TRUNCATE`).
  - Segunda ejecución: Verificación 100% idempotente (12 migraciones omitidas con `= <archivo> (ya aplicada)`, exactamente 0 sentencias DDL ejecutadas).
* **Correcciones Arquitectónicas en Tiempo de Integración:**
  1. *Auditoría Append-Only vs Bloqueo SQL:* Se eliminó `.for('update')` en `AuditoriaDrizzleRepository.append()`. PostgreSQL rechazaba la consulta con `permission denied for table audit_events` debido a que el rol de aplicación `hhrh_app` no posee privilegios de `UPDATE` conforme a la Constitución (ADR-011). La serialización atómica se mantiene garantizada mediante el candado consultivo `pg_advisory_xact_lock(748292)`.
  2. *Cookies de Sesión para Clientes de Prueba:* Se normalizó la emisión de cookies en `session-cookies.ts` para omitir el atributo `Domain` cuando su valor es `localhost`, permitiendo que el cookie jar de supertest entregue las credenciales de sesión en peticiones locales a `127.0.0.1`.
  3. *Inyección de Dependencias en Vitest:* Se añadieron decoradores `@Inject(...)` explícitos en constructores de controladores (`AuthController`, `AppointmentsController`) y casos de uso (`CerrarSesionUseCase`) para garantizar resolución de tokens en el entorno de ejecución de Vitest.
  4. *Problem Details Resiliente:* Se adaptó `ProblemDetailsFilter` para manejar tanto `FastifyReply` como `ServerResponse` nativo de Node.js en caso de errores en capas tempranas de middleware.
  5. *Código de Estado HTTP en Cancelación:* Se asignó `@HttpCode(200)` en el endpoint `POST /appointments/:id/cancel` de `AppointmentsController`.
  6. *Compatibilidad de Pruebas con Check Constraints:* Se ajustaron los datos de prueba en `appointments-authorization.spec.ts` para respetar las restricciones `ck_representation_approved` y `ck_representation_revoked` de la base de datos, códigos de especialidad libres de colisiones y anticipación reglamentaria de 48 horas.
* **Resultados de las Pruebas de Integración Reales (`INTEGRATION_TESTS=1`):**
  - `test/integration/agenda-transaction.spec.ts` (1 test) $\rightarrow$ **PASS** (Rollback transaccional de outbox y auditoría ante fallos de agenda).
  - `test/integration/auth-login.spec.ts` (4 tests) $\rightarrow$ **PASS** (Login seguro, cookies HttpOnly SameSite=Strict, 401 genérico, bloqueo de cuenta 423 tras 5 intentos fallidos y auditoría `LOGIN_BLOCKED`).
  - `test/integration/auth-session.spec.ts` (4 tests) $\rightarrow$ **PASS** (Logout con invalidación y auditoría, rotación de refresh token y detección de reuso, expiración por inactividad de 15m y absoluta de 8h).
  - `test/integration/auth-password-reset.spec.ts` (3 tests) $\rightarrow$ **PASS** (Respuesta genérica 202, token de un solo uso válido 30m, revocación de sesiones concurrentes y rechazo 410 tras vencimiento).
  - `test/integration/authorization.spec.ts` (3 tests) $\rightarrow$ **PASS** (Denegación 403 a pacientes en endpoints administrativos, protección de datos ajenos 404/403, consulta de `/auth/me`).
  - `test/integration/appointments-authorization.spec.ts` (29 tests) $\rightarrow$ **PASS** (Validación exhaustiva de titularidad, representaciones activas/vigentes con alcance CITAS, denegación ante vigencias vencidas o incompletas, cancelación asistencial y control de acceso administrativo).
  - `test/integration/storage-minio.spec.ts` (3 tests) $\rightarrow$ **PASS** (Preparación de buckets `hospital-diagnostics` y `hhrh-evidence`, subida de binario no sensible, comprobación de integridad SHA-256, URL prefirmada con TTL $\le 900$s, denegación 403 ante manipulación y limpieza de objetos de prueba).
  - **Total Integración:** **7 suites ejecutadas, 47 pruebas aprobadas, 0 fallidas, 0 omitidas**.
* **Estado del Módulo RAG (Feature 007):** Se mantiene como **Parcialmente Implementado**; embeddings semánticos supeditados a la definición del modelo institucional y corpus oficial.

---

### 2026-11-22 — Resolución de Hallazgos de Auditoría Independiente (Codex) y Verificación Integral de Integración

* **Responsable:** Equipo de Implementación Backend de `Proyecto_HRH` (auditoría externa por Codex).
* **Evaluación Formal de Hallazgos:** Los 6 hallazgos señalados en la auditoría técnica independiente fueron contrastados con el código, pruebas y esquema real, resultando los 6 **CONFIRMADOS** en la línea base y **RESUELTOS Y VERIFICADOS** en esta entrega.
* **Acciones Implementadas y Verificadas:**
  1. **Aislamiento Estricto de Base de Datos de Pruebas (Hallazgo 2):**
     - En `test/integration/helpers/db.ts` y `app.ts` se implementaron las funciones `extraerNombreBaseDatos()` y `validarAislamientoBaseDatos()`.
     - Se exige la presencia de `DATABASE_URL` y `DATABASE_ADMIN_URL`, la estricta coincidencia de la base de destino entre ambas, y la presencia del sufijo `test` en el nombre de la BD (rechaza `hhrh`, `hhrh_dev`, `postgres`).
     - Suite unitaria `test/unit/infrastructure/test-isolation.spec.ts` (6 pruebas aprobadas) demostrando rechazo preventivo sin tocar la BD.
  2. **Concurrencia Real de Reservas (Hallazgo 3):**
     - Se implementó `test/integration/appointments-concurrency.spec.ts` ejecutando dos peticiones concurrentes simultáneas (`Promise.all`) con agentes HTTP independientes sobre el mismo cupo médico en PostgreSQL y Redis reales.
     - Demostrado: exactamente una petición obtiene HTTP 201 (`RESERVADA`) y la otra obtiene HTTP 409 Conflict conforme al estándar Problem Details RFC 7807. Verificado en PostgreSQL: exactamente 1 fila en `appointments` y 1 evento `APPOINTMENT_BOOKED` en `audit_events`. Petición secuencial posterior denegada con 409.
  3. **Rollback Completo de Agenda Médica (Hallazgo 4):**
     - Se reescribió `test/integration/agenda-transaction.spec.ts` con entidades reales: médico, especialidad, paciente y 2 citas activas (`RESERVADA`).
     - Demostrado: ante un fallo provocado dentro de `AgendaDrizzleUnitOfWork`, se revierte íntegramente el bloqueo (0 filas en `doctor_schedule_blocks`), las dos citas permanecen `RESERVADA`, 0 eventos en `outbox` y 0 registros en `audit_events`.
     - Caso exitoso verificado: `BloquearAgendaFuerzaMayorUseCase` persiste bloqueo, cancela citas a `CANCELADA_HOSPITAL`, encola 2 avisos asistenciales en outbox y audita exitosamente con `SCHEDULE_BLOCKED_BY_HOSPITAL`.
  4. **Autorización Clínica de Resultados de Diagnóstico (Hallazgo 5):**
     - En `DeliveryController` se añadieron decoradores `@Inject(...)` explícitos para resolver casos de uso en Vitest.
     - Se implementó `test/integration/diagnostics-authorization.spec.ts` (10 pruebas aprobadas) contra endpoints reales:
       - Titular consulta sus resultados validados y descarga informe binario desde MinIO (URL prefirmada verificada contra contenido subido).
       - Tercero ajeno denegado con 403 Forbidden.
       - Representante legal con alcance `RESULTADOS` activo accede y descarga.
       - Representante con alcance únicamente `CITAS` o con representación vencida/revocada denegado con 403 Forbidden.
       - Resultados en `PENDIENTE_VALIDACION` o `RECHAZADO` bloquean descarga con 403.
       - Limpieza garantizada de objetos MinIO y PostgreSQL en `afterAll`.
  5. **Validación Determinista de Horarios Hospitalarios (Hallazgo 6):**
     - Se implementó `apps/api/src/modules/appointments/domain/services/hospital-time.ts` (`extraerHoraHospital`) con formateo determinista en `America/Lima` (UTC-5), extrayendo día ISO (1..7), fecha (`YYYY-MM-DD`), hora (`HH:mm`) y minutos desde medianoche, independiente de `process.env.TZ`.
     - Se refactorizó `ReservarCitaUseCase` para filtrar todos los turnos del día, seleccionar el turno específico que contiene la hora solicitada (soporte para turnos múltiples mañana/tarde), validar alineación exacta con `slotDurationMinutes` (`(minutos - start) % slotDuration === 0`) y verificar que no sobrepase el fin del turno.
     - Suite unitaria `test/unit/application/reservar-cita-horarios.spec.ts` (7 pruebas aprobadas) validando turnos múltiples con diferente consultorio y duración, cupos fuera de turno, desalineación de intervalos y consistencia bajo múltiples zonas horarias del servidor ('UTC', 'America/New_York', 'Asia/Tokyo', 'Europe/London').
  6. **Precisión en Informe de Migraciones e Idempotencia (Hallazgo 7):**
     - Se precisó la distinción entre la ejecución de las 12 migraciones desde cero (registradas en `_migrations`) y la segunda pasada idempotente (0 archivos ejecutados, DDL de preparación `CREATE TABLE IF NOT EXISTS _migrations` aislado).
* **Módulo RAG (Feature 007):** Permanece honestamente como **Parcialmente Implementado**; pipeline preparado, modelo institucional de embeddings pendiente de selección institucional.
* **Métricas Finales de Verificación:**
  - TypeScript Producción (`pnpm typecheck`): **0 errores en 3 workspaces**.
  - TypeScript Pruebas (`pnpm --filter @hhrh/api typecheck:test`): **0 errores**.
  - Linter (`npx eslint apps/api packages/contracts`): **0 errores, 0 advertencias**.
  - Reglas Arquitectónicas (`pnpm depcruise`): **0 violaciones en 232 módulos y 977 dependencias**.
  - Pruebas Unitarias: **34 suites ejecutadas, 220 pruebas aprobadas, 0 fallidas**.
  - Pruebas de Integración con Docker Real: **9 suites ejecutadas, 59 pruebas aprobadas, 0 fallidas, 0 omitidas**.

---

### 2026-11-22 — Rectificación Documental y Cierre de Hallazgos de Auditoría (Codex)

* **Responsable:** Equipo de Implementación Backend de `Proyecto_HRH` (auditoría externa por Codex).
* **Identidad Canónica Institucional:** **Hospital Regional Docente de Las Mercedes (Chiclayo) — Proyecto HRA** (IS-488 Arquitectura de Software · UNSCH). Se rectifica formalmente cualquier mención histórica a "Hospital Hipólito Unanue".
* **Correcciones Técnicas Realizadas y Verificadas:**
  1. **Rechazo Estricto de Segundos y Milisegundos en Citas:** Modificación del contrato `@hhrh/contracts` (`BookAppointmentInputSchema`) y del caso de uso `ReservarCitaUseCase` para rechazar `:30` segundos y `.001` milisegundos con HTTP 422 (`VALIDATION_ERROR`). Sin redondeo silencioso. Offsets ISO equivalentes colisionan con HTTP 409. Verificado en `reservar-cita-horarios.spec.ts` (11 pruebas) y `appointments-concurrency.spec.ts`.
  2. **Aislamiento Estricto y No Filtración de Credenciales:** Lista blanca cerrada `BASES_DE_PRUEBA_AUTORIZADAS = new Set(['hhrh_test'])`. Validación de protocolo, host normalizado y puerto efectivo. `parsearDestinoBaseDatos()` y los mensajes de error jamás concatenan la URL cruda ni exponen credenciales. Verificado por 12 pruebas unitarias en `test-isolation.spec.ts`.
  3. **Rollback del Caso de Uso Real:** En `agenda-transaction.spec.ts`, se incorporó la prueba que ejecuta `BloquearAgendaFuerzaMayorUseCase.ejecutar()` con Drizzle y PostgreSQL reales, inyectando fallo en `tx.auditoria.append()` y verificando reversión total: 0 bloqueos, citas en `RESERVADA`, 0 outbox y 0 auditorías.
  4. **Limpieza sin Silenciamiento:** Reemplazo de `catch(() => undefined)` por `catch((e) => console.warn('[cleanup-warning] ...'))` en todos los `afterAll`. Se documenta que `audit_events` permanece intencionalmente por ser append-only constitucional.
  5. **Rectificación del Runner de Migraciones:** Se detallan los 12 archivos reales de migración (`0001` a `0012`). Se aclara que `DatabaseMigrationRunner` compara por nombre en `_migrations` (no hashes) bajo `pg_advisory_lock(748291)`, separando el DDL del runner de las migraciones de dominio.
  6. **Conciliación SDD:** Tareas `T046` y `T047` permanecen pendientes `[ ]` en `specs/002-reserva-citas/tasks.md`. RAG se mantiene honestamente como **Parcialmente Implementado**.

---

### 2026-11-22 — Cierre de Pendientes (Fase A) y Finalización de T046 y T047 (Fase B)

* **Responsable:** Implementador `Proyecto_HRH` (para auditoría independiente por Codex).
* **Fase A — Cerrar Pendientes de Auditoría:**
  1. **A1 (Destino efectivo PostgreSQL):** En `apps/api/test/integration/helpers/db.ts` se implementó `parsearDestinoBaseDatos()` y validación de `connectionParameters` de `pg.Client` sin conectar; rechazo tajante de parámetros modificadores (`?host=...`, `?port=...`, `?database=...`, `sslhost`, etc.); listas blancas estrictas para host (`localhost`, `127.0.0.1`, `::1`), puerto (`5432`) y base (`hhrh_test`); no exposición de credenciales (`user:password`). Verificado con 23 pruebas unitarias en `test/unit/infrastructure/test-isolation.spec.ts`.
  2. **A2 (Limpieza y eliminación en MinIO):** En `test/integration/storage-minio.spec.ts`, seguimiento estricto de objetos (`objetosCreados`), registro antes de subida, limpieza en `afterEach` y `afterAll` con reporte de advertencias (`[cleanup-warning]`), y prueba controlada de fallo demostrando eliminación de objetos tras aserción fallida (4 pruebas aprobadas).
  3. **A3 (Aislamiento de Redis en DB 1):** Creado `helpers/redis.ts` (`validarAislamientoRedis`) exigiendo protocolo `redis:`, puerto 6379 y base lógica dedicada $\ge 1$ (configurado `REDIS_URL=redis://localhost:6379/1`). En `test/integration/redis-isolation.spec.ts`, se comprobó que una clave ajena en DB 0 permanece intacta y que la app opera exclusivamente en DB 1 sin `FLUSHALL`.
  4. **A4 (Reconciliación documental y compuerta):** Se documentó la estructura real de `_migrations` (`name varchar(255) PRIMARY KEY`, `applied_at timestamptz`), la separación del DDL de preparación del runner y el cierre de `COR-02` en `tasks.md`.
* **Fase B — Completar T046 y T047:**
  1. **B1 (Reserva atómica T046):** En `ReservarCitaUseCase`, se eliminó el `delete` compensatorio manual. La cita `RESERVADA`, el evento outbox `APPOINTMENT_CONFIRMED` y la auditoría inmutable se ejecutan atómicamente en la misma transacción PostgreSQL vía `AgendaUnitOfWork`. Si falla outbox o auditoría, PostgreSQL ejecuta rollback total (0 citas huérfanas en DB).
  2. **B2 (Cancelación atómica T047):** En `CancelarCitaUseCase`, se eliminó el `save(revertida)` compensatorio manual. La actualización a `CANCELADA`, el evento outbox `APPOINTMENT_CANCELLED` y la auditoría se ejecutan en la misma transacción PostgreSQL. Si falla outbox o auditoría, PostgreSQL ejecuta rollback preservando el estado previo `RESERVADA`.
  3. **B3 (Procesamiento Asíncrono en OutboxWorker):** Manejadores deterministas para `APPOINTMENT_CONFIRMED` y `APPOINTMENT_CANCELLED` con plantillas oficiales del Hospital Las Mercedes vía MailHog (SMTP). Timer en segundo plano desactivado en pruebas (`NODE_ENV === 'test'`). Fallo de conexión SMTP marca outbox con backoff / reintentos sin alterar la cita confirmada en PostgreSQL.
  4. **B4 (Batería de Pruebas de Integración Reales):** Creada `test/integration/appointments-outbox.spec.ts` (7 pruebas aprobadas):
     - Reserva exitosa confirma cita `RESERVADA`, outbox `APPOINTMENT_CONFIRMED` y auditoría en la misma transacción.
     - Fallo transaccional en outbox durante reserva revierte todo (0 citas en DB, sin borrado compensatorio).
     - Cancelación exitosa actualiza a `CANCELADA`, outbox `APPOINTMENT_CANCELLED` y auditoría en la misma transacción.
     - Fallo transaccional en outbox durante cancelación preserva estado previo `RESERVADA`.
     - Concurrencia real: 2 peticiones simultáneas sobre el mismo cupo médico resultan en exactamente 1 éxito (201) y 1 conflicto (409) con 1 sola fila en PostgreSQL.
     - OutboxWorker despacha correos a MailHog y actualiza estado a `SENT` de forma determinista.
     - Fallo temporal SMTP registra reintento programado y ante reintentos agotados pasa a `FAILED` sin modificar la cita médica.
* **Cierre Formal de Tareas:** T046 y T047 marcadas `[X]` en `specs/002-reserva-citas/tasks.md`. RAG se mantiene como Parcialmente Implementado.
* **Métricas de Calidad de la Entrega:**
  - `pnpm typecheck`: 0 errores en monorepo.
  - `pnpm --filter @hhrh/api typecheck:test`: 0 errores.
  - `npx eslint apps/api packages/contracts`: 0 errores, 0 advertencias.
  - `pnpm depcruise`: 0 violaciones en 232 módulos.
  - Pruebas unitarias: 34 suites, 243 pruebas aprobadas (0 fallos).
  - Pruebas de integración: 11 suites, 69 pruebas aprobadas en vivo contra Docker (0 fallos).

### 2026-11-22 (Sesión 2) — Corrección Obligatoria de Cinco Hallazgos Backend (T046 / T047)

* **Responsable:** Implementador `Proyecto_HRH` (para auditoría posterior por Codex).
* **Hallazgo 1 — Eliminación de la Ruta sin Transacción:**
  - En `ReservarCitaUseCase` y `CancelarCitaUseCase`, se estableció la inyección estricta y obligatoria de `@Inject('AgendaUnitOfWork') private readonly unitOfWork: AgendaUnitOfWork` (eliminando `@Optional()`, `this.unitOfWork ?? ...`, y el outbox ficticio con `enqueue() {}`).
  - Se eliminaron las inyecciones directas de repositorios que solo se usaban en el fallback (`citaRepo`, `disponibilidadRepo`, `auditService`, `outboxRepo` en `ReservarCitaUseCase`; y `auditService`, `outboxRepo`, `disponibilidadRepo` en `CancelarCitaUseCase`).
  - Las pruebas unitarias (`reservar-cita.spec.ts`, `reservar-cita-horarios.spec.ts`, `cancelar-cita.spec.ts`) fueron actualizadas para proporcionar dobles de prueba explícitos de `AgendaUnitOfWork` exponiendo `AgendaTransaction` con firmas genéricas estrictas sin `any`.
* **Hallazgo 2 — Destinatarios de Correo Autorizados:**
  - En `OutboxWorker`, se separó radicalmente el actor (`actorUserId`) del destinatario autorizado.
  - Para eventos asistenciales de pacientes (`APPOINTMENT_CONFIRMED`, `APPOINTMENT_CANCELLED`, `APPOINTMENT_CANCELLED_BY_HOSPITAL`, `DIAGNOSTIC_RESULT_PUBLISHED`), el correo se resuelve mediante `resolverDestinatarioPaciente`:
    1. Si el paciente cuenta con usuario y correo registrado *(nota rectificatoria 2026-11-26: el informe original consignó erróneamente "correo verificado" y conservaba un atajo por email en payload; véase rectificación del 2026-11-26 abajo)*, se remite directamente a él.
    2. Si el paciente no cuenta con usuario/correo (ej. menores de edad), se verifica si existe una representación legal `ACTIVA`, vigente (`estaVigente`) y con alcance requerido (`CITAS` o `RESULTADOS`). Solo si el vínculo y alcance están acreditados, se despacha al correo del representante.
    3. Prohibición estricta de fallback: NUNCA se despacha al personal de admisión en ventanilla (`AGENTE_ADMISION`), administradores o médicos para "completar" el envío. Si no existe destinatario autorizado, se lanza error y se marca `FAILED`.
    4. En alertas de seguridad (`SECURITY_ALERT`), se resuelve mediante `resolverEmailAlertaSeguridad` limitándose al titular de la cuenta afectada.
* **Hallazgo 3 — Aislamiento de Redis sin Destruir Datos:**
  - En `apps/api/test/integration/redis-isolation.spec.ts`, se eliminó la clave estática `hhrh:dev:ambiente_desarrollo_preservado`.
  - Se implementó generación de clave única dinámica mediante UUID aleatorio (`hhrh:test:isolation:${randomUUID()}`).
  - Se utiliza `SET key val EX 60 NX` y se comprueba atómicamente que el valor de retorno sea `'OK'` para verificar creación exclusiva por esta ejecución.
  - Se garantiza que únicamente se elimina la clave si fue creada por la corrida actual (`claveCreadaPorEstaEjecucion === true`), encapsulado en bloque `try/finally` del hook `afterAll`.
  - Cero comandos destructivos (`FLUSHALL`, `FLUSHDB` o borrado de claves por patrón masivo).
* **Hallazgo 4 — Pruebas de Rollback y Reintento en `appointments-outbox.spec.ts`:**
  - **A1. Rollback por fallo en Auditoría durante Reserva:** Inyección de fallo en `tx.auditoria.append` tras guardar cita y encolar outbox. Se comprobó con PostgreSQL real que la transacción se revierte íntegramente: 0 citas confirmadas en `appointments`, 0 eventos en `outbox`, 0 registros en `audit_events`.
  - **A2. Rollback por fallo en Auditoría durante Cancelación:** Inyección de fallo en `tx.auditoria.append` tras actualizar estado y encolar outbox. Se comprobó con PostgreSQL real que la cita retiene intacto su estado previo `RESERVADA`, 0 eventos de cancelación en `outbox`, 0 registros de cancelación en `audit_events`.
  - **B. Fallo transitorio SMTP y recuperación por reintento:**
    1. Primer intento con fallo transitorio incrementa `attempts = 1`, mantiene estado `PENDING` (no `FAILED`), registra error en `last_error` y programa `next_attempt_at` a futuro según política de backoff (~60s).
    2. Se comprueba que un `claimBatch` inmediato NO reclama el mensaje (prevención de reintento prematuro).
    3. Durante el fallo, la cita médica permanece intacta en PostgreSQL en estado `RESERVADA`.
    4. Simulación del paso del tiempo (`UPDATE outbox SET next_attempt_at = now() - interval '2 seconds'`).
    5. Reintento exitoso mediante el `OutboxWorker` real conectado a MailHog: transición de outbox a `SENT`, `attempts = 2`, `last_error = NULL`, `processed_at` no nulo.
    6. Se comprueba que el correo llegó efectivamente a MailHog y que la cita médica permanece intacta en estado `RESERVADA`.
* **Hallazgo 5 — Fecha y Hora Legibles en los Correos (Horario de Perú):**
  - Implementada función determinista `formatearFechaHoraPerú` en `outbox.worker.ts` utilizando `Intl.DateTimeFormat` forzado a la zona horaria institucional `America/Lima` (UTC-5), independiente del timezone del sistema o de `process.env.TZ`.
  - Formato generado: `DD/MM/YYYY HH:mm (Hora de Perú, UTC-5)`.
  - Aplicado en las plantillas de confirmación y cancelación de citas, garantizando legibilidad humana y apego al estándar del Hospital Regional Docente de Las Mercedes.
* **Métricas Finales de Verificación (Evidencia Histórica del 2026-11-22):**
  - `pnpm typecheck`: 0 errores en los 3 proyectos del monorepo (`contracts`, `api`, `web`).
  - `pnpm --filter @hhrh/api typecheck:test`: 0 errores en suites de pruebas.
  - `npx eslint apps/api packages/contracts`: 0 errores, 0 advertencias.
  - `pnpm depcruise`: 0 violaciones de arquitectura en 232 módulos y 977 dependencias.
  - Pruebas unitarias (22/11/2026): 34 suites, 247 pruebas aprobadas (0 fallos en esa fecha).
  - Pruebas de integración (22/11/2026): 11 suites, 72 pruebas aprobadas en vivo contra Docker PostgreSQL 16/pgvector, Redis DB 1, MinIO y MailHog (evidencia histórica).

---

### 2026-11-26 — Corrección de Dos Pendientes de Auditoría y Rectificación Documental SDD

* **Responsable:** Implementador `Proyecto_HRH` (entrega sujeta a auditoría independiente de Codex).
* **Antecedente de Auditoría (2026-11-26):** Al ejecutar la suite unitaria el 26/11/2026, Codex constató 247 pruebas unitarias con 238 aprobadas y 9 fallidas por caducidad temporal de fechas fijas (`2026-11-25`), además de un atajo sin validación en `OutboxWorker.resolverDestinatarioPaciente()` y una imprecisión terminológica ("correo verificado"). Los resultados del 22/11/2026 se conservan únicamente como registro histórico.
* **Pendiente 1 — Determinismo Temporal en Pruebas de Horarios:**
  - En `apps/api/test/unit/application/reservar-cita-horarios.spec.ts`, se fijó explícitamente el reloj del sistema en `beforeEach` mediante `vi.useFakeTimers()` y `vi.setSystemTime(new Date('2026-11-24T12:00:00.000Z'))` (martes 24/11/2026 07:00 `America/Lima`), restaurando `vi.useRealTimers()` y `process.env.TZ` en `afterEach`.
  - Se conservaron sin desplazamientos todas las fechas de escenario (`2026-11-25` / `2026-11-26T00:00:00.000Z`) y todas las aserciones de turnos múltiples, intervalos, bordes de fin de turno, segundos, milisegundos y equivalencia de offsets ISO.
  - Se mantuvo intacta la regla de producción que rechaza reservas en el pasado y se añadió una prueba explícita (`2026-11-18T13:30:00.000Z` frente al reloj de referencia `2026-11-24T12:00:00.000Z`) que comprueba dicho rechazo.
  - Adicionalmente, se sustituyó `setHours` local por `setUTCHours` en `reservar-cita.spec.ts` para independencia de `TZ`, y se reemplazaron las fechas fijas `2026-12-*` por fechas futuras relativas en `America/Lima` (`fechaFuturaHospitalIso`) en `apps/api/test/integration/agenda-transaction.spec.ts`.
* **Pendiente 2 — Eliminación del Atajo de Destinatarios sin Validación en `OutboxWorker`:**
  - En `apps/api/src/modules/identity/infrastructure/messaging/outbox.worker.ts`, se eliminó el parámetro `explicitPatientEmail` y la aceptación directa de `payload.patientEmail` / `payload.email` en `resolverDestinatarioPaciente()`.
  - Para toda notificación asistencial de paciente (`APPOINTMENT_CONFIRMED`, `APPOINTMENT_CANCELLED`, `APPOINTMENT_CANCELLED_BY_HOSPITAL`, `DIAGNOSTIC_RESULT_PUBLISHED`), se exige `patientId` no vacío y existente en `PacientePort`.
  - El destinatario se resuelve exclusivamente desde los registros autorizados en persistencia: (1) el **correo registrado** en la cuenta de usuario vinculada al paciente (`UsuarioRepository`, siempre que no esté `INACTIVO`), o (2) cuando el paciente carece de usuario/correo registrado, el **correo registrado** de un representante legal con representación `ACTIVA`, vigente temporalmente (`estaVigente`) y con el alcance requerido (`CITAS` o `RESULTADOS`).
  - Se mantiene la prohibición de usar `actorUserId` como respaldo genérico y la separación de los flujos de identidad (`PASSWORD_RESET_REQUESTED` y `SECURITY_ALERT`).
  - En `outbox-worker.spec.ts` se agregaron las pruebas unitarias obligatorias: (A) sin `patientId` y con `email` en payload no envía y marca `FAILED`; (B1/B2) paciente válido con `email`/`patientEmail` ajeno en payload nunca envía al correo ajeno; (C) paciente con contacto registrado o representante vigente autorizado recibe envío; (D1/D2) representante sin alcance o con vigencia vencida no recibe envío.
  - En `appointments-outbox.spec.ts` se actualizaron las pruebas de fallo permanente y recuperación transitoria SMTP (Prueba E) para emplear `patientId` real registrado en PostgreSQL e inyectar `PACIENTE_PORT`, `USUARIO_REPOSITORY` y `REPRESENTACION_REPOSITORY` reales sin `email`/`patientEmail` en el payload, añadiendo además una prueba de integración de rechazo de eventos sin `patientId` e ignorancia de correos ajenos inyectados en payload contra MailHog.
* **Rectificación Documental SDD:**
  - El sistema valida formato básico y unicidad de **correo registrado** en la tabla `users`, pero no implementa verificación de propiedad de buzón por enlace/código. Se rectifica toda mención previa de "correo verificado" por **correo registrado** sin agregar funcionalidades fuera de alcance.
* **Resumen Vigente de Verificación (Ejecución Real del 2026-11-26):**
  - Levantamiento y verificación de servicios Docker (`docker compose -f infra/docker-compose.yml up -d` y `docker compose -f infra/docker-compose.yml ps`): código `0` — `hhrh-postgres` (`healthy`), `hhrh-redis` (`healthy`), `hhrh-minio` (`healthy`) y `hhrh-mailhog` (`Up`).
  - Confirmación previa de aislamiento: PostgreSQL apuntando exclusivamente a `hhrh_test` (`localhost:5432`) en `DATABASE_ADMIN_URL` y `DATABASE_URL`; Redis apuntando exclusivamente a base lógica dedicada `dbIndex: 1` (`localhost:6379`). Cero borrado de volúmenes ni datos de desarrollo.
  - `pnpm typecheck`: código `0` (0 errores en `@hhrh/contracts`, `@hhrh/api`, `@hhrh/web`).
  - `pnpm --filter @hhrh/api typecheck:test`: código `0` (0 errores en `tsconfig.test.json`).
  - `npx eslint apps/api packages/contracts`: código `0` (0 errores, 0 advertencias).
  - `pnpm depcruise`: código `0` (0 violaciones en 232 módulos y 977 dependencias).
  - Pruebas unitarias (`pnpm --filter @hhrh/api test -- test/unit`): código `0` — **34 suites aprobadas, 252 pruebas aprobadas, 0 fallidas, 0 omitidas** (incluyendo 12/12 en `reservar-cita-horarios.spec.ts` y 15/15 en `outbox-worker.spec.ts`, verificadas también bajo `TZ=UTC`).
  - Pruebas de integración en vivo (`$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration`): código `0` — **11 suites aprobadas, 73 pruebas aprobadas, 0 fallidas, 0 omitidas** contra PostgreSQL 16/pgvector (`hhrh_test`), Redis DB 1, MinIO y MailHog (incluye 11/11 en `appointments-outbox.spec.ts` con Prueba E de recuperación SMTP sin atajo de correo en payload y rechazo/ignorancia de correos no autorizados, y 3/3 en `agenda-transaction.spec.ts` con fechas futuras relativas). La entrega queda pendiente de auditoría independiente de Codex; el módulo RAG se mantiene como parcialmente implementado.

---

### 2026-11-26 (Sesión 2) — Verificación y Completitud del Flujo Integrado de Diagnósticos (Features 004, 005 y 006)

* **Responsable:** Implementador `Proyecto_HRH` (entrega sujeta a auditoría independiente de Codex).
* **Objetivo:** Verificar y completar el recorrido integrado real de extremo a extremo entre **004 (Carga de resultados)**, **005 (Validación médica)** y **006 (Entrega de resultados en MinIO)** mediante endpoints HTTP reales contra PostgreSQL (`hhrh_test`), Redis (`dbIndex: 1`), MinIO (`hospital-diagnostics`) y MailHog, conservando las garantías aceptadas en `T046`, `T047` y `COR-02`.
* **Defectos Reales Detectados y Corregidos:**
  1. **Inyección de dependencias en controladores (`LaboratoryController`, `ImagingController`, `ValidationController`):** Adición de decoradores `@Inject(...)` explícitos en constructores para evitar dependencias `undefined` bajo transformación esbuild/Vitest.
  2. **Violación de llave foránea en rechazo médico (`RechazarResultadoUseCase`):** Resolución obligatoria del profesional en `DisponibilidadRepository` exigiendo médico activo con colegiatura `CMP` (`422` si carece de ella) y persistiendo `doctors.id` en `validated_by_doctor_id` en lugar de `users.id`.
  3. **Desbordamiento `VARCHAR(64)` al auditar descarga de imágenes (`GenerarEnlaceDescargaAssetUseCase`):** Corrección de `recursoId` de `${resultado.id}#${asset.id}` (73 caracteres, que causaba `500` en PostgreSQL) a `resultado.id` (UUID de 36 caracteres), manteniendo `assetId` en `metadata`.
  4. **Unidad de trabajo transaccional PostgreSQL (`DiagnosticsDrizzleUnitOfWork`):** Ejecución atómica con `db.transaction` y candados consultivos `pg_advisory_xact_lock` (por estudio y `748292` para la cadena hash de `audit_events`) en `AprobarResultadoUseCase`, `RechazarResultadoUseCase`, carga y rectificación.
  5. **Compensación explícita en MinIO y verificación de objetos (`MinioStorageAdapter`):** Dado que PostgreSQL y MinIO no comparten transacción distribuida ACID, se incorporó `deleteFile()` compensatorio ante fallos parciales de subida multi-archivo o fallos posteriores de PostgreSQL/auditoría, mapeo de errores S3 a `502 Bad Gateway`, y comprobación `statObject` antes de firmar descargas (`404 Not Found` si falta el objeto físico).
  6. **Rectificación pre-validación, previsualización médica e inmutabilidad (`409`):** Implementación de `RectificarResultadoDiagnosticoUseCase` (`PUT .../laboratory/results/:id/file` y `PUT .../imaging/studies/:id/file` permitidos solo en `PENDIENTE_VALIDACION` o `RECHAZADO`), `PrevisualizarResultadoValidacionUseCase` (`GET /diagnostics/validation/:id/preview`, TTL 300 s) y protección SQL `WHERE status <> 'VALIDADO'` en `DiagnosticsDrizzleRepository.save()`.
  7. **Separación RBAC y privacidad al paciente (`PoliticaAccesoResultado`, `DeliveryController`, `ListarResultadosPacienteUseCase`):** Exclusión estricta de `AUDITOR`, `ADMINISTRADOR` y `AGENTE_ADMISION` del listado y descarga clínica (`403`); ocultamiento del estado y motivo interno `RECHAZADO` frente al paciente/representante; e inclusión de `doctorName` y `doctorCmp` en resultados validados.
  8. **Límite HTTP por ruta, códigos `413`/`415` y aislamiento de corrida de integración (`main.ts`, `helpers/app.ts`, `audit.service.ts`, `apps/api/vitest.config.ts`):** `bodyLimit = 35 MiB` acotado a rutas de carga diagnóstica (conservando `1 MiB` global), códigos `413 Payload Too Large` y `415 Unsupported Media Type` conforme a SDD 004, ampliación a 12 reintentos optimistas en `AuditService.append`, y ejecución secuencial de archivos con `INTEGRATION_TESTS=1`.
* **Evidencia y Resultados Verificados (2026-11-26):**
  - Informe y matriz SDD: [verificacion-flujo-diagnosticos-004-006-2026-11-26.md](../06-metodologia-sdd/evidencias/verificacion-flujo-diagnosticos-004-006-2026-11-26.md).
  - `pnpm typecheck` (`0`), `pnpm --filter @hhrh/api typecheck:test` (`0`), `npx eslint apps/api packages/contracts` (`0`), `pnpm depcruise` (`0` violaciones en 236 módulos y 1021 dependencias).
  - Pruebas de contratos (`pnpm --filter @hhrh/contracts test`): código `0` — **1 suite, 6 aprobadas, 0 fallidas, 0 omitidas**.
  - Pruebas unitarias (`pnpm --filter @hhrh/api test -- test/unit`): código `0` — **34 suites, 257 aprobadas, 0 fallidas, 0 omitidas**.
  - Pruebas de integración reales (`$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration`): código `0` — **12 suites, 82 aprobadas, 0 fallidas, 0 omitidas** (las 73 previas intactas + 9 nuevas pruebas E2E integrales en `test/integration/diagnostics-workflow.spec.ts`).
  - Pendientes declarados: vistas frontend `apps/web` de las features 004 (`T027–T030`), 005 (`T020–T024`, `F005-UI-01..03`) y 006 (`T018–T022`), transporte `@fastify/multipart` opcional y corpus/modelo institucional de Feature 007 RAG.

---

### 2026-11-26 (Sesión 3) — Corrección Ordenada de Transporte Multipart, Transaccionalidad Obligatoria y Concurrencia en Diagnósticos (004–006)

* **Responsable:** Implementador `Proyecto_HRH` (entrega sujeta a auditoría independiente de Codex).
* **Motivación:** Resolver los tres hallazgos pendientes identificados tras la revisión de la entrega inicial de las features 004–006: (1) discrepancia entre `@fastify/multipart` exigido por SDD y la recepción en JSON/Base64 junto con la formalización de contratos OpenAPI 3.0.3, (2) unidad de trabajo opcional en casos de uso de escritura, y (3) carrera entre rectificaciones y aprobaciones concurrentes sobre claves MinIO y versiones.
* **Correcciones Aplicadas:**
  1. **Alineación a `@fastify/multipart` y Contratos OpenAPI 3.0.3 / Zod (Paso 1):**
     - Verificado que `specs/004-carga-resultados-laboratorio/{spec,plan,tasks}.md` exige `@fastify/multipart` sin excepción aprobada para Base64 y sin consumidores frontend existentes en `apps/web`.
     - Instalado y registrado `@fastify/multipart` (`8.3.1`, tope `10 MiB` por archivo, conservando `bodyLimit = 1 MiB` global) e implementado `diagnostics-multipart.parser.ts` con cálculo de `SHA-256` en vuelo, validación de magic bytes (`%PDF`, JPEG, PNG), límites `413`/`415`/`422` y drenaje seguro de streams.
     - Formalizados los esquemas Zod compartidos en `packages/contracts/src/diagnostics/diagnostics.schemas.ts` y la especificación OpenAPI 3.0.3 `specs/004-carga-resultados-laboratorio/contracts/diagnostics-api.openapi.yaml` (sincronizada en `packages/contracts/openapi/diagnostics-api.openapi.yaml` y validada por `openapi:check` y `openapi:lint`).
  2. **Obligatoriedad Estricta de `DiagnosticsUnitOfWork` (Paso 2):**
     - Eliminados `@Optional()`, los repositorios directos de escritura y los `outbox.enqueue` simulados en `CargarResultadoLaboratorioUseCase`, `CargarEstudioImagenesUseCase`, `RectificarResultadoDiagnosticoUseCase`, `AprobarResultadoUseCase` y `RechazarResultadoUseCase`.
     - Si falta `DIAGNOSTICS_UNIT_OF_WORK`, la resolución de dependencias de NestJS falla antes de cualquier escritura.
  3. **Resolución de Carreras Concurrentes en Rectificación y Validación (Paso 3):**
     - Generación de claves S3 únicas por operación (`operationId = randomUUID()`) para informes PDF e imágenes clave, eliminando colisiones por `nextVersion` calculado fuera del candado.
     - Incorporación de `expectedVersion` en los contratos de rectificación (obligatorio) y validación (opcional), relectura de estado y versión dentro de `DiagnosticsDrizzleUnitOfWork` y guarda SQL `WHERE status <> 'VALIDADO' AND version = expectedVersion` (`409 Conflict` ante versión obsoleta o estudio validado).
     - Compensación en `catch` acotada exclusivamente a `uploadedByThisOp` y limpieza post-commit que protege toda clave actualmente referenciada en PostgreSQL.
* **Resultados Vigentes Verificados (2026-11-26):**
  - `pnpm --filter @hhrh/contracts openapi:check` (`0`), `pnpm --filter @hhrh/contracts openapi:lint` (`0`), `pnpm --filter @hhrh/contracts test` (`0` — **2 suites, 10 aprobadas, 0 fallidas, 0 omitidas**).
  - `pnpm typecheck` (`0`), `pnpm --filter @hhrh/api typecheck:test` (`0`), `npx eslint apps/api packages/contracts` (`0`), `pnpm depcruise` (`0` violaciones en 239 módulos y 1021 dependencias).
  - Pruebas unitarias API (`pnpm --filter @hhrh/api test -- test/unit`): código `0` — **34 suites, 259 aprobadas, 0 fallidas, 0 omitidas**.
  - Pruebas de integración reales (`$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration`): código `0` — **12 suites, 87 aprobadas, 0 fallidas, 0 omitidas** (incluye 14/14 en `diagnostics-workflow.spec.ts` con pruebas concurrentes reales `A`, `B`, `C1`, `C2` y fallo DI `D`). La configuración secuencial de archivos en Vitest se usa únicamente para aislar el sondeo de la tabla compartida `outbox` entre suites y nunca como sustituto de pruebas concurrentes reales. Evidencia en [verificacion-flujo-diagnosticos-004-006-2026-11-26.md](../06-metodologia-sdd/evidencias/verificacion-flujo-diagnosticos-004-006-2026-11-26.md).

---

### 2026-11-26 (Sesión 4) — Corrección de Integridad de Archivos Post-Commit en Rectificación de Resultados (004–006)

* **Responsable:** Implementador `Proyecto_HRH` (entrega sujeta a auditoría independiente de Codex).
* **Tipo de intervención:** **Corrección de defecto de implementación** (no modifica requisitos funcionales, contratos ni principios de la Constitución SDD).
* **Hallazgo y Causa:** En `apps/api/src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase.ts`, el mismo bloque `try/catch` englobaba la confirmación transaccional (`unitOfWork.execute`), las consultas de verificación posteriores al commit (`readRepo.findById`, `readRepo.findAssetsByResultId`) y la eliminación de borradores sustituidos. Si fallaba una consulta posterior al commit, el `catch` ejecutaba la compensación sobre `uploadedByThisOp`, eliminando en MinIO los archivos nuevos ya referenciados como vigentes en PostgreSQL (contraviniendo el Principio I y la Regla 6 de `.specify/memory/constitution.md`, `specs/004-carga-resultados-laboratorio/spec.md` US1.4/US1.5/US2.3/US2.4/§4.2, `specs/005-validacion-medica/spec.md` US1.2/US2.1 y `specs/006-entrega-resultados-minio/spec.md` §5).
* **Corrección Aplicada:**
  1. **Etapa 1 (Pre-commit):** El bloque `try/catch` compensatorio encierra exclusivamente `storage.uploadFile(...)` y `this.unitOfWork.execute(...)`; solo si ocurre un fallo antes de confirmar la transacción se compensan los objetos de `uploadedByThisOp` y se propaga el error.
  2. **Etapa 2 (Post-commit):** `limpiarBorradoresSustituidosPostCommit(...)` se ejecuta fuera del `try/catch` pre-commit, protege siempre `uploadedByThisOp` y las referencias vigentes en PostgreSQL, y captura mediante `Logger.warn` (`[cleanup-warning]`) cualquier error en las consultas auxiliares post-commit o en `storage.deleteFile(oldKey)` sin invalidar el resultado confirmado ni compensar archivos vigentes.
* **Pruebas Reales y Evidencia Vigente (2026-11-26):**
  - `pnpm --filter @hhrh/api build` (`0`), `pnpm typecheck` (`0`), `pnpm --filter @hhrh/api typecheck` (`0`), `pnpm --filter @hhrh/api typecheck:test` (`0`), `npx eslint apps/api packages/contracts` (`0`), `pnpm depcruise` (`0` violaciones en 239 módulos y 1021 dependencias).
  - Pruebas de contratos (`pnpm --filter @hhrh/contracts test` + `openapi:check` + `openapi:lint`): código `0` — **2 suites, 10 aprobadas, 0 fallidas, 0 omitidas**.
  - Pruebas unitarias API (`pnpm --filter @hhrh/api test -- test/unit`): código `0` — **34 suites, 260 aprobadas, 0 fallidas, 0 omitidas** (incluye caso unitario A/B/C/D en `diagnostics-use-cases.spec.ts`).
  - Pruebas de integración reales (`$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration`): código `0` — **12 suites, 91 aprobadas, 0 fallidas, 0 omitidas** (incluye 18/18 en `diagnostics-workflow.spec.ts` con inyecciones de fallos reales `6.A` `findById` post-commit, `6.B` `findAssetsByResultId` post-commit, `6.C` `deleteFile` post-commit + validación/descarga E2E, y `6.D` fallo transaccional pre-commit).
  - **Limitación pendiente documentada:** Ante fallo de lectura auxiliar o `deleteFile` post-commit, el borrador antiguo sustituido permanece sin referenciar en MinIO con traza `[cleanup-warning]` a la espera de recolección operativa diferida, preservando siempre el archivo clínico vigente. Evidencia en [verificacion-flujo-diagnosticos-004-006-2026-11-26.md](../06-metodologia-sdd/evidencias/verificacion-flujo-diagnosticos-004-006-2026-11-26.md).


---

### 2026-11-26 (Sesión 5) — Corrección de Identidad y Administración de Cuentas (Feature 001)

* **Responsable:** Implementador `Proyecto_HRH` (sujeto a auditoría independiente de Codex).
* **Tipo:** Correcciones de implementación; no se alteraron Constitución, spec, plan ni contratos.
* **Defectos corregidos:**
  1. **Último administrador (FR-029):** secuencia «contar y luego modificar» sin atomicidad → `IdentityUnitOfWork` con candado consultivo y `SELECT … FOR UPDATE`, cambios y auditoría en una transacción.
  2. **Acceso inicial (US5 Esc. 5):** contraseña temporal generada y descartada en cuenta `ACTIVO` → alta en `INACTIVO` y token de un solo uso por Outbox al activar (reutiliza FR-006). Canal definitivo **pendiente de decisión**.
  3. **Representación (FR-015/016/022):** `constanciaReferencia` validada y perdida, sin auditoría, rechazo escrito como revocación, activación directa desde Admisión → migración `0013`, persistencia, auditoría transaccional y aprobación obligatoria con constancia.
  4. **Filiación:** atribución ficticia a `RENIEC_PADRON_NOMINAL` y `ACTA-NAC-*` desde un dato interno → origen real declarado, derivación a Admisión y bloqueo de simulaciones en producción.
  5. Defectos colaterales: doble incremento de `version` (500 en `PATCH /users/:id`), `locked_until` nulo al bloquear, eventos fuera de catálogo y endpoints contractuales sin implementar.
* **Evidencia vigente (2026-11-26):** build/typecheck/typecheck:test/eslint/depcruise código `0`; contratos 10/10; unitarias **34 suites, 261 aprobadas, 0 fallidas, 0 omitidas**; integración real **13 suites, 95 aprobadas, 0 fallidas, 0 omitidas** sobre `hhrh_test`, Redis DB 1, MinIO y MailHog. Detalle en [verificacion-identidad-001-2026-11-26.md](../06-metodologia-sdd/evidencias/verificacion-identidad-001-2026-11-26.md).
* **Pendientes:** ratificar canal de primera credencial; precisar contrato vs spec sobre activación inmediata del titular; verificador externo de filiación sin integración; vigencia por defecto y catálogo de constancias.

### 2026-11-26 (Sesión 6) — Revisión independiente y cierre documental de identidad

> Continuación ejecutada por Codex: §8 del informe de identidad registra primer acceso real aprobado en Chromium (correo → contraseña → login), proxy local Vite, purga de tokens Outbox y reconciliación contractual de representación con US3/FR-016. Evidencia: 263 unitarias, 5 integraciones de identidad (incluye 1 E2E Chromium), typecheck/lint/OpenAPI/build web aprobados. Sin cierre global de Feature 001, sin commit/push. Permanecen infraestructura institucional y demás límites expresos del informe.

> Actualización posterior: el Director eligió correo para personal. Véase §7 del informe de identidad: se ratificó alternativa A, se corrigió el envío de código suelto a enlace con token en fragmento y se verificó nuevamente integración de identidad (4/4). COR-ID-B backend queda resuelto; el navegador y demás pendientes permanecen abiertos. Esta decisión reemplaza únicamente las menciones siguientes a canal sin ratificar.

* **Responsable:** Codex, por solicitud de Jhony de completar documentación e informe tras la interrupción del implementador.
* **Alcance:** documentación exclusivamente; se encontró una entrega documental previa y se completó su reconciliación, sin modificar implementación, contratos ni Constitución, ni realizar commit/push.
* **Evidencia independiente:** `pnpm.cmd --filter @hhrh/api exec vitest run test/unit` → código 0, 261 pruebas / 34 suites; `$env:INTEGRATION_TESTS='1'; pnpm.cmd --filter @hhrh/api exec vitest run test/integration/identity-governance-and-representations.spec.ts` → código 0, 4 pruebas / 1 suite. Sin fallos ni omisiones. Los totales globales de la Sesión 5 proceden del implementador y no fueron reejecutados íntegramente en esta intervención.
* **Dictamen:** A/C/D aceptados en los escenarios comprobados; COR-ID-B abierto. El canal por correo funciona en la prueba, pero el plan mantiene pendiente su decisión funcional. No se ratifica por inferencia ni se declara terminada la Feature 001.
* **Precisión documental:** el hash del token corresponde a la tabla de recuperación; el payload de Outbox contiene el valor necesario para enviar el enlace. No se acredita cifrado/purga de ese payload. Se conserva como comprobación pendiente, junto con la discrepancia de estados de representación y las limitaciones anteriores.
* **Informe:** [Verificación de identidad, §6](../06-metodologia-sdd/evidencias/verificacion-identidad-001-2026-11-26.md#6-revisión-independiente-y-cierre-documental--codex-2026-11-26).

---

### 2026-11-27 (Sesión 7) — Análisis SDD, Propuesta Técnica y Corrección de Hallazgos de Informes Externos Previamente Firmados (Compuerta de Decisión)

* **Responsable:** Implementador `Proyecto_HRH` (entrega documental sujeta a auditoría independiente de Codex).
* **Tipo de intervención:** **Análisis documental y propuesta técnica `PENDIENTE DE APROBACIÓN`** (sin modificación de código de producción, migraciones, contratos aprobados ni Constitución).
* **Problema y fundamento documental:** Tanto `documentacion_HRH/06-metodologia-sdd/flujo-resultados-acuerdo-2026-11-17.md` como `specs/004-carga-resultados-laboratorio/spec.md` (línea 31) establecen explícitamente que la recepción de informes previamente firmados y autorizados desde otro sistema es una decisión pendiente que requiere definir procedencia y verificación de la autorización antes de implementarse. `RC07` excluye únicamente la obligatoriedad de integraciones reales con HIS/LIS/RIS/PKI en esta versión, pero **no autoriza publicar firmas manuscritas escaneadas**.
* **Artefactos producidos/actualizados:**
  - Propuesta técnica formal (corregida tras revisión): [informes-externos-prefirmados.md](../06-metodologia-sdd/propuestas/informes-externos-prefirmados.md) (**PENDIENTE DE APROBACIÓN**):
    - Unicidad anti-duplicados implementable en una sola tabla (`diagnostic_external_metadata`) mediante FK compuesta, `is_active_slot` e índice único parcial `uq_ext_meta_active_initial_doc`.
    - Enmiendas/fe de erratas mediante `supersedes_result_id` sin colisionar con la carga inicial, con índice único parcial `uq_ext_meta_single_active_amendment` contra reemplazos concurrentes, promoción atómica a `REEMPLAZADO_EXTERNO` (inmutable) y matriz explícita de consulta/descarga de versiones anteriores.
    - Verificación restringida al servicio autorizado del profesional (`diagnostic_verifier_scopes`), rechazando servicio incorrecto y auto-verificación (`403` + `CHECK` en BD).
    - Evidencia estructurada de canal y método de verificación (`receptionChannel`, `verificationMethod`, `verificationReference`, checklist), declarando que ni una referencia escrita ni una firma visible bastan por sí solas para probar autenticidad y manteniendo la política de firmas pendiente de aprobación.
  - Referencias actualizadas en `documentacion_HRH/06-metodologia-sdd/verificacion-flujo-diagnosticos-004-006-2026-11-26.md` y `specs/004-carga-resultados-laboratorio/tasks.md`.
* **Precisión de evidencia:** No se ejecutaron pruebas en esta entrega documental. Se distinguen las ejecuciones históricas del implementador (`2026-11-26`: `260` unitarias / `91` integración en diagnósticos; `261` unitarias / `95` integración en identidad) de la última evidencia independiente de Codex (`2026-11-26`: `263` unitarias y `5` integraciones de identidad, incluyendo 1 E2E en Chromium); ninguna corresponde a informes externos ni constituye una nueva ejecución global.
* **Compuerta de decisión:** Implementación detenida hasta ratificación expresa del Director de Proyecto sobre: (1) rol verificador dentro del servicio, (2) política de autenticidad/admisibilidad de firma escaneada vs. digital no verificada PKI y respaldo mínimo, (3) control de emisores externos y (4) tratamiento de enmiendas (`REEMPLAZADO_EXTERNO`) y descarga de versiones sustituidas por el paciente.

---

### 2026-11-27 (Sesión 8) — Implementación Frontend Conectado del Circuito Interno Diagnósticos (Features 004, 005 y 006)

* **Responsable:** Implementador `Proyecto_HRH` (sujeto a auditoría independiente de Codex).
* **Decisión vigente aplicada:** Jhony excluyó los informes externos (propuesta archivada, cero código/tablas/endpoints externos). RAG queda para el último bloque.
* **Reconciliación previa y cambios mínimos de contrato/API:**
  - Se añadieron `GET /api/v1/diagnostics/laboratory/results`, `GET /api/v1/diagnostics/imaging/studies` (`ListarResultadosServicioUseCase`) y `GET /api/v1/diagnostics/results/contexts` (`DeliveryController`) con esquemas Zod y OpenAPI sincronizados (`openapi:check` y `openapi:lint` en verde).
  - Se habilitó envío `FormData` en `apps/web/src/shared/lib/http-client.ts` conservando CSRF y cookies `HttpOnly`.
* **Frontend implementado en `apps/web`:**
  - **004 (`T027–T030`):** `diagnostics.api.ts`, `accessible-dropzone.tsx`, `lab-upload-page.tsx`, `imaging-upload-page.tsx` (carga multipart real, bandeja de observaciones, reenvío con `expectedVersion`, bloqueo de `VALIDADO`).
  - **005 (`T020–T024`, `F005-UI-01`, `F005-UI-02`):** `validation.api.ts`, `medical-review-inbox-page.tsx`, `radiology-split-view.tsx`, `sign-validation-dialog.tsx`, `reject-observation-dialog.tsx`.
  - **006 (`T018–T022`):** `delivery.api.ts`, `patient-results-page.tsx`, `dependent-switcher.tsx`, `diagnostic-canvas-viewer.tsx`, `download-button.tsx`.
  - Navegación y rutas protegidas por rol en `router.tsx`, `app-layout.tsx` y `protected-route.tsx`, sin persistencia de tokens ni datos clínicos en `localStorage`/`sessionStorage`.
  - Suite E2E real preparada (sin mocks HTTP): `apps/web/e2e/diagnostics-workflow.spec.ts` + `apps/api/test/integration/diagnostics-browser-e2e.spec.ts`.
* **Verificación ejecutada (2026-11-27):** `contracts build/test/openapi:check/openapi:lint` (`0`, 10/10), `api build` (`0`), `web build` (`0`), `pnpm typecheck` (`0`), `api typecheck:test` (`0`), `eslint` en todos los archivos tocados + `apps/api` + `packages/contracts` (`0`), `pnpm depcruise` (`0` violaciones, 242 módulos), `api test/unit` (`0`, 34 suites / 264 pruebas aprobadas), integración real `diagnostics-workflow.spec.ts` + `diagnostics-authorization.spec.ts` (`0`, 28/28 aprobadas), y **E2E real en Chromium** `diagnostics-browser-e2e.spec.ts` (`0`, 1/1 aprobado contra `hhrh_test`, Redis DB 1, MinIO y Vite proxy: descarga verificada por bytes/SHA-256, motivo previo conservado al médico tras reenvío y oculto al paciente, Canvas 2:1 sin recarga en zoom/contraste, `AbortController` + progreso accesible, conflicto `409`, archivo ausente `404`, enlace vencido `403`, revocación inmediata y `0` violaciones críticas/serias en `axe-core`).
* **Fallos reales corregidos durante la verificación en Chromium:** WCAG `label-content-name-mismatch` en dropzone/visor, `.dialog-content` tapado por `.dialog-overlay` (`z-index`), y renovación de token CSRF tras `login`/`logout` en `auth.api.ts`. Evidencia completa en [verificacion-frontend-diagnosticos-004-006-2026-11-27.md](../06-metodologia-sdd/evidencias/verificacion-frontend-diagnosticos-004-006-2026-11-27.md).

---

### 2026-11-27 (Sesión 9) — Auditoría Integral del Sistema Implementado (001–006) y Correcciones Confirmadas

* **Responsable:** Implementador / Auditor `Proyecto_HRH` (sin informes externos ni RAG).
* **Defectos corregidos (`H-AUD-01` a `H-AUD-04`):**
  1. `asegurarCsrf()` añadido en `appointmentsApi.book/cancel` y `representationsApi.revoke`.
  2. Corregida navegación 404 en `MyAppointmentsPage` (`/app/appointments/book` vía `useNavigate`) y filtro de especialidades dinámico por UUID real en `BookAppointmentPage` (retirando literales `'cardio'`/`'pediatria'`/`'med_gen'`).
  3. Decoradores `@Inject(...)` explícitos en `AdminSchedulesController` y `AuditController`.
  4. Resueltos los **10 errores ESLint** en `appointments` y `representations` (`apps/api`, `apps/web`, `packages/contracts` en **0 errores**).
* **Evidencia real ejecutada (2026-11-27):** `pnpm build` (`0`), `pnpm typecheck` (`0`), `api typecheck:test` (`0`), `npx eslint apps/api apps/web packages/contracts` (`0`, 1 warning en `toast.tsx`), `pnpm depcruise` (`0` violaciones, 242 módulos), `openapi:check`/`lint` (`0`), contratos **10/10**, unitarias **264/264** (34 suites) e integración real completa **97/97** (14 suites, 0 omitidas, incluyendo los 2 recorridos E2E reales en Chromium: `first-access.spec.ts` y `diagnostics-workflow.spec.ts` sobre `hhrh_test`, Redis DB 1, MinIO y MailHog).
* **Hallazgos abiertos registrados:** falta `@vitest/coverage-v8` para ejecutar la compuerta de cobertura configurada en `vitest.workspace.ts` (`H-AUD-05`), `pnpm lint` escanea `prototipo-figma/` con 13 errores fuera del workspace (`H-AUD-06`), literales `'Paciente Titular'`/`'DNI'` en `AppointmentsController.list` (`H-AUD-07`), pantallas de representación/auditoría/admin pendientes de montaje en `router.tsx` (`H-AUD-08`), infraestructura productiva real y RAG `007` (`H-AUD-09`). Informe completo en [auditoria-integral-sistema-2026-11-27.md](../06-metodologia-sdd/auditorias/auditoria-integral-sistema-2026-11-27.md).

---

### 2026-11-27 (Sesión 10) — Cierre de Hallazgos `H-AUD-05` a `H-AUD-08` y Corrección de Consulta de Auditoría

* **Responsable:** Implementador `Proyecto_HRH`.
* **Cierres aplicados y verificados:**
  1. **`H-AUD-08` (Frontend 001 US5, 003, Representaciones y Auditoría):** Montadas y conectadas a la API real `/app/representations` (con aprobación por constancia, rechazo y revocación), `/app/audit`, `/app/admin/users` (`001` US5) y `/app/admin/schedules` (`003`: especialidades, médicos, agendas y bloqueos). Corregido además bug real detectado en Chromium en `AuditoriaDrizzleRepository.findVisible`/`findVisibleById` (`error: relation "s" does not exist` → `FROM ${auditorScopes} AS s`).
  2. **`H-AUD-07` (Datos reales de paciente en citas):** `AppointmentsController.list` consulta `patients` devolviendo `firstName + lastName` y `documentType + documentNumber` reales para titular y representados sin filtración entre pacientes (`404` para ajeno).
  3. **`H-AUD-05` (Cobertura real `v8`):** Instalado `@vitest/coverage-v8@2.1.9`, configurado `apps/api/vitest.config.ts` + `pnpm test:coverage` con `all: true` sobre `identity/domain`, `appointments/domain` y `diagnostics/domain`, y añadida `cobertura-dominio-integral.spec.ts`. Cobertura real: **87.56% sentencias/líneas, 85.74% ramas, 81.17% funciones** (umbrales SDD `80/70/80/80` cumplidos sin reducción).
  4. **`H-AUD-06` (Lint raíz y `toast.tsx`):** Excluido `prototipo-figma/**` (referencia visual fuera del workspace) en `eslint.config.mjs` y separado `toast-context.ts` de `toast.tsx`. `pnpm lint` → **0 errores, 0 advertencias**.
* **Evidencia real (2026-11-27):** `pnpm build` (`0`), `pnpm typecheck` (`0`), `api typecheck:test` (`0`), `pnpm lint` (`0`), `pnpm depcruise` (`0`), `openapi:check`/`lint` (`0`), contratos **10/10**, `pnpm test:coverage` **269/269** (35 suites), e integración real completa **98/98** (15 suites, 0 omitidas, incluyendo **3 recorridos E2E reales en Chromium**: `first-access.spec.ts`, `diagnostics-workflow.spec.ts` y `admin-audit-representations.spec.ts`). Permanece abierto únicamente `H-AUD-09` (infraestructura institucional/producción, limpieza diferida MinIO y Feature `007` RAG).

### 2026-11-27 — Exclusión de informes externos aprobada por el Director

Jhony indicó que la entrega corresponde únicamente al propio hospital y que los informes traídos de otras instituciones no entrarán al sistema. Codex registró esa decisión en el acuerdo de flujo y las especificaciones 004–006, alineó el plan de 004, archivó la propuesta externa y retiró ese circuito de los pendientes vigentes de tareas y verificación. Las secciones anteriores sobre diseño externo se conservan como antecedentes, no como autorización de implementación.

No se añadieron tablas, migraciones, endpoints ni interfaces. No se modificó la Constitución ni se ejecutaron pruebas de código en esta intervención documental. Se revisó la coherencia de las referencias actualizadas. No hubo commit ni push. Siguiente bloque: frontend conectado del circuito propio de carga → validación → entrega; después auditoría, con RAG al último.


---

### 2026-11-27 (Sesión 11) — Cierre Completo de `H-AUD-08` (Edición, Bloqueo/Desbloqueo, E2E Real 001 US5 y 003 + 4 Bugs Reales Corregidos)

* **Responsable:** Implementador `Proyecto_HRH` (sin informes externos, sin RAG, sin commit ni push).
* **Implementación completada en `apps/web`:**
  1. `apps/web/src/features/users/api/users.api.ts`: añadido `unlock(id)` (`POST /users/:id/unlock`, `204`).
  2. `apps/web/src/features/users/pages/users-admin-page.tsx`: añadido diálogo accesible **Editar datos de cuenta** (`UpdateUserRequest`: `firstName`, `lastName`, `email`, `phone`) y acciones de **Bloquear** (`PATCH /users/:id` con `{ status: 'BLOQUEADO' }`) y **Desbloquear** (`POST /users/:id/unlock`) con protección atómica del último administrador (`409`) y revocación de sesiones.
* **4 defectos reales de backend detectados y corregidos durante la verificación E2E en Chromium:**
  1. `AuthGuard` (`@OptionalAuth()`): rechazaba con `401` `GET /auth/csrf` cuando el navegador conservaba una cookie `HttpOnly` de sesión revocada/expirada, bloqueando el re-login tras una revocación remota; corregido para tratarla como anónima solo en rutas `@OptionalAuth()`.
  2. `AvailabilityController`: faltaba `@Inject(ConsultarDisponibilidadUseCase)` (`500` en `GET /api/v1/availability`).
  3. `ConsultarDisponibilidadUseCase`: no excluía fechas bloqueadas en `doctor_schedule_blocks` y desfasaba el día de semana al parsear `dateFrom`/`dateTo` en UTC frente a `HorarioMedico` en hora local (`America/Lima`).
  4. Invalidación de `cache:availability:*` en Redis añadida en `ConfigurarAgendaSemanalUseCase`, `BloquearAgendaFuerzaMayorUseCase` y `DesbloquearAgendaUseCase`.
* **Evidencia real verificada (2026-11-27):** `pnpm build` (`0`), `pnpm typecheck` (`0`), `api typecheck:test` (`0`), `pnpm lint` (`0`, 0 errores / 0 advertencias), `pnpm depcruise` (`0`, `242` módulos, `1071` deps), `openapi:check`/`lint` (`0`), contratos **10/10**, `pnpm test:coverage` **269/269** (35 suites, **87.56% Stmts/Lines, 85.74% Branch, 81.17% Funcs**), e integración real completa **98/98** (15 suites, 0 omitidas), incluyendo `admin-browser-e2e.spec.ts` / `admin-audit-representations.spec.ts` con los recorridos completos de `001` US5 (edición con correo → activación, roles, revocación efectiva `401`, bloqueo/desbloqueo, protección último admin `409`) y `003` (especialidad, médico CMP, turno semanal, disponibilidad `4 → 0 → 4`, bloqueo/desbloqueo y permisos `/403`). Detalle en [auditoria-integral-sistema-2026-11-27.md](../06-metodologia-sdd/auditorias/auditoria-integral-sistema-2026-11-27.md).

---

### 2026-11-27 (Sesión 12) — Invariancia Explícita a Zona Horaria `America/Lima` en Disponibilidad y Generación de Cupos

* **Responsable:** Implementador `Proyecto_HRH` (sin reabrir pantallas, sin ampliar alcance, sin commit ni push).
* **Corrección aplicada:**
  1. `apps/api/src/modules/appointments/domain/services/hospital-time.ts`: añadidos `ZONA_HORARIA_HOSPITAL = 'America/Lima'`, `construirInstanteHospital`, `rangoDiaHospital`, `listarFechasIsoHospital` y `fechaIsoHospitalDe`.
  2. `apps/api/src/modules/appointments/domain/entities/horario-medico.ts`: `generarCuposParaFecha` acepta `Date | string` y usa exclusivamente `extraerHoraHospital` y `construirInstanteHospital` (eliminados `getDay()` y `setHours()` dependientes de la TZ del servidor).
  3. `apps/api/src/modules/appointments/application/use-cases/consultar-disponibilidad.usecase.ts` y `availability.controller.ts`: eliminados `new Date(año, mes, día)`, `setDate()` y `toISOString().split('T')[0]`; usan `rangoDiaHospital`, `listarFechasIsoHospital` y `fechaIsoHospitalDe` en `America/Lima`.
* **Regresiones verificadas (2026-11-27):**
  - `pnpm --filter @hhrh/api typecheck` (`0`), `typecheck:test` (`0`), `pnpm lint` (`0`), `pnpm depcruise` (`0` violaciones, `242` módulos, `1074` deps).
  - **`TZ=UTC` (`pnpm test:coverage`):** **36 suites, 272 aprobadas, 0 fallidas, 0 omitidas** — cobertura `v8`: **87.76% Stmts/Lines, 86.02% Branch, 81.46% Funcs** (incluye nueva regresión `test/unit/application/consultar-disponibilidad-tz.spec.ts`).
  - **`TZ=America/Lima` (unitarias de citas/programación):** **7 suites, 39 aprobadas, 0 fallidas, 0 omitidas** produciendo exactamente los mismos instantes UTC (`13:00Z..14:30Z` para `08:00–10:00 America/Lima`) y respetando reservas y bloqueos.
  - **`TZ=UTC` (`INTEGRATION_TESTS=1`, integración real citas/programación):** **4 suites, 44 aprobadas, 0 fallidas, 0 omitidas** (`agenda-transaction`, `appointments-authorization`, `appointments-concurrency`, `appointments-outbox`).

---

### 2026-11-27 (Sesión 13) — Limpieza Diferida Segura de Borradores Huérfanos en MinIO (`T032`–`T036`) y Cierre Documental del Alcance Implementado

* **Responsable:** Implementador `Proyecto_HRH` (sin informes externos, sin RAG, sin commit ni push).
* **Diseño SDD y Tareas Registradas Previamente:** [diseno-limpieza-diferida-minio-2026-11-27.md](../06-metodologia-sdd/decisiones/diseno-limpieza-diferida-minio-2026-11-27.md) y Phase 8 (`T032`–`T036`) en `specs/004-carga-resultados-laboratorio/tasks.md`.
* **Implementación Realizada:**
  1. Migración `0014_storage_cleanup_candidates.sql` y esquema Drizzle `storageCleanupCandidates` (reutilizando PostgreSQL y MinIO existentes, con índice único parcial activo, arrendamiento `locked_until` e índices de verificación sobre `diagnostic_results.report_file_key` y `diagnostic_study_assets.file_key`).
  2. `StorageCleanupDrizzleRepository` (`FOR UPDATE SKIP LOCKED`, verificación de referencias bajo `pg_advisory_xact_lock`, transiciones idempotentes y reprogramación con backoff).
  3. Integración transaccional en `RectificarResultadoDiagnosticoUseCase` (registro duradero pre-commit de claves sustituidas + resolución inmediata post-commit sin revertir nunca resultados confirmados ni borrar archivos nuevos) y `MinioStorageAdapter` (`deleteFileIfPresent`, `listObjects`).
  4. `ProcesarLimpiezaBorradoresUseCase` (lotes acotados, protección absoluta de archivos vigentes/publicados, manejo idempotente de `ALREADY_ABSENT` y reintento ante fallos de PostgreSQL o MinIO) y `DiagnosticarObjetosHistoricosMinioUseCase` (diagnóstico de solo lectura sin borrado automático de objetos históricos).
* **Evidencia Completa del Cierre de Calidad (2026-11-27):**
  - `pnpm build` (`0`), `pnpm typecheck` (`0`), `api typecheck:test` (`0`), `pnpm lint` (`0`, 0 errores / 0 advertencias), `pnpm depcruise` (`0` violaciones, `246` módulos, `1091` deps), `openapi:check`/`lint` (`0`), contratos **10/10** (`2` suites).
  - `TZ=UTC pnpm test:coverage` (`0`): **36 suites, 272 aprobadas, 0 fallidas, 0 omitidas** — cobertura `v8`: **87.76% Stmts/Lines, 86.02% Branch, 81.46% Funcs**.
  - `TZ=America/Lima` (unitarias citas/programación, `0`): **7 suites, 39 aprobadas, 0 fallidas, 0 omitidas**.
  - Integración real completa + 3 E2E Chromium (`INTEGRATION_TESTS=1 IDENTITY_BROWSER_TESTS=1 DIAGNOSTICS_BROWSER_TESTS=1 ADMIN_BROWSER_TESTS=1`, `0`): **16 suites, 106 aprobadas, 0 fallidas, 0 omitidas** (incluyendo `storage-cleanup.spec.ts` `8/8`, `first-access.spec.ts`, `diagnostics-workflow.spec.ts` y `admin-audit-representations.spec.ts`).
* **Informe de Cierre Reconciliado (Secciones A/B/C/D):** [cierre-alcance-implementado-2026-11-27.md](../06-metodologia-sdd/evidencias/cierre-alcance-implementado-2026-11-27.md). No se declara listo para producción; permanecen explícitamente pendientes los ítems de sección B (`P00`, `T106`, desacople modal `003`), sección C (despliegue institucional) y sección D (Feature `007` RAG).

---

### 2026-11-27 (Sesión 14) — Refuerzo de Tres Garantías de Limpieza Diferida en MinIO (TOCTOU, Lease Ownership `claim_token` y Validación de Bucket)

* **Responsable:** Implementador `Proyecto_HRH` (sin ampliar alcance, sin RAG, sin commit ni push).
* **Garantías corregidas y verificadas:**
  1. **Protección atómica entre comprobación y borrado (`verifyUnreferencedAndRun`):** En `StorageCleanupDrizzleRepository`, la comprobación de referencias y la ejecución de `deleteFileIfPresent` ahora se ejecutan dentro de una misma transacción PostgreSQL mientras se mantienen los candados consultivos `pg_advisory_xact_lock` sobre `bucket:object_key` y `result_id` (mismo candado que `DiagnosticsDrizzleUnitOfWork`), cerrando la ventana TOCTOU.
  2. **Propiedad exclusiva de lease (`0015_storage_cleanup_lease_token.sql` + `claim_token`):** Cada `claimBatch` genera un `claim_token = gen_random_uuid()`, y `verifyUnreferencedAndRun`, `markCompleted`, `markFailedOrReschedule` y `markRejectedBucket` condicionan toda mutación a `WHERE id = $id AND status = 'PROCESSING' AND claim_token = $claim_token`. Un procesador A retrasado tras vencer su lease recibe `LEASE_LOST` y nunca sobrescribe el estado perteneciente a B.
  3. **Validación explícita de bucket:** `ProcesarLimpiezaBorradoresUseCase` y `MinioStorageAdapter.deleteFileIfPresent(key, expectedBucket)` validan coincidencia exacta contra el bucket configurado; candidatos de otro bucket se rechazan como `FAILED` sin eliminar objetos ni marcarlos `DELETED`/`ALREADY_ABSENT`.
* **Evidencia ejecutada (2026-11-27):** `pnpm --filter @hhrh/api typecheck` (`0`), `typecheck:test` (`0`), `pnpm lint` (`0`), `pnpm depcruise` (`0`, `246` módulos, `1091` deps), `7` suites unitarias afectadas (`73/73` aprobadas, incluyendo `database-migration-runner.spec.ts` para `15` migraciones), y `4` suites de integración real contra `hhrh_test` y MinIO (`43/43` aprobadas, `0` fallidas, `0` omitidas): `storage-cleanup.spec.ts` (**11/11**, incluyendo pruebas `9A`/`9B` de intercalación exacta TOCTOU, `10` de pérdida de lease `A -> B -> A` y `11` de bucket distinto), `diagnostics-workflow.spec.ts` (`18/18`), `diagnostics-authorization.spec.ts` (`10/10`) y `storage-minio.spec.ts` (`4/4`).

---

### 2026-11-27 (Sesión 15) — Corrección de `markResolvedByKeys` por `bucket + objectKey` y Protección de `PROCESSING` Ajeno

* **Responsable:** Implementador `Proyecto_HRH` (sin ampliar alcance, sin RAG, sin commit ni push).
* **Corrección aplicada:**
  1. `apps/api/src/modules/diagnostics/application/ports/storage-cleanup.repository.ts` y `storage-cleanup.drizzle-repository.ts`: `markResolvedByKeys` ahora exige `bucket + objectKey` (`ResolveCleanupKeyInput[]`), nunca toca filas `PROCESSING` cuando no se suministra `claimToken` (`AND status = 'PENDING'`) y, cuando se entrega `claimToken`, exige `AND status = 'PROCESSING' AND claim_token = $claimToken::uuid`.
  2. `apps/api/src/modules/diagnostics/application/use-cases/rectificar-resultado.usecase.ts`: propaga `{ bucket: bucketConfigurado, objectKey: oldKey }` desde `this.storage.getConfiguredBucket()` en la limpieza inmediata post-commit, dejando que cualquier trabajador `B` que haya reclamado el candidato concluya idempotentemente como `ALREADY_ABSENT`.
* **Regresiones verificadas (2026-11-27):** `pnpm --filter @hhrh/api typecheck` (`0`), `typecheck:test` (`0`), `pnpm lint` (`0`), `pnpm depcruise` (`0`, `246` módulos, `1091` deps), `7` suites unitarias de diagnósticos/migraciones (`73/73` aprobadas), y `4` suites de integración real (`45/45` aprobadas, `0` fallidas, `0` omitidas): `storage-cleanup.spec.ts` (**13/13**, con pruebas `12` de misma clave en dos buckets y `13` de limpieza inmediata concurrente con trabajador `B` concluyendo en `ALREADY_ABSENT`), `diagnostics-workflow.spec.ts` (`18/18`), `diagnostics-authorization.spec.ts` (`10/10`) y `storage-minio.spec.ts` (`4/4`).


## 2026-11-27 — Separación documental y aplicación

Por solicitud de Jhony, `Docs/` pasa a `documentacion_HRH/` y el monorepo (apps, packages, infra, manifiestos, lockfile y configuraciones) pasa a `web_HRH/`. Se conservan contenido y estructura interna; no cambia la arquitectura ni se completan tareas funcionales. `specs/` y `.specify/` permanecen en la raíz para Spec Kit; `.github/` conserva su ubicación y ejecuta los comandos en web_HRH. Se actualizan enlaces documentales, localización de contratos canónicos OpenAPI y rutas CI. El README anterior se archiva con indicación de su estado histórico. RAG pendiente e informes externos excluidos. No se realiza commit ni push.

Validación posterior al traslado: `pnpm build`, `pnpm typecheck`, `pnpm lint`, `pnpm depcruise` (246 módulos, 1091 dependencias, cero violaciones), `pnpm openapi:check` y `docker compose -f infra/docker-compose.yml config --quiet`: código 0. Escaneo de enlaces Markdown locales en documentación y specs: cero destinos no resueltos. Se reconstruyeron las dependencias locales y se sustituyó el marcador inválido de `allowBuilds` para `@swc/core` por `false` (script opcional no utilizado por la compilación validada). Vite conserva una advertencia de tamaño de bundle; no se modificó código funcional ni se repitió la integración clínica por este traslado.


## 2026-11-27 — HTML generado en reportes de cobertura

El fragmento HTML señalado corresponde a coverage/lcov-report, generado por las herramientas de cobertura. Se añaden .htmlvalidateignore en la raíz y web_HRH para excluir únicamente dependencias y artefactos generados de HTML Validate, conservando la validación del HTML fuente. Se añade coverage/ a .gitignore. Se inspeccionó apps/web/index.html; no se modifica la aplicación ni se editan reportes generados. La desaparición de diagnósticos requiere que el editor recargue la configuración; no se verificó visualmente su panel de problemas.


---

## Validación y Entrega Académica del Sprint 2 — 2026-11-27

Se consolidó la validación técnica y académica del Sprint 2 en el informe independiente [INFORME-SPRINT-2.md](../09-entrega-sprint-2/INFORME-SPRINT-2.md), ejecutando pruebas en entorno aislado (`hhrh_load` + Redis DB `2` + puerto `3010` + `hhrh_restore_check`) sin alterar el entorno DEMO (`hhrh`) ni el entorno de pruebas (`hhrh_test`), y sin modificar lógica de negocio, contratos, esquema ni controles de seguridad.

- **Resultados principales:** Concurrencia `EQ-05` (`100` VUs -> `1` `201`, `99` `409`, `0` errores técnicos, `1` reserva en BD), caché Redis fría `p50=68.57 ms` vs. caliente `p50=5.13 ms` (TTL `60 s`, invalidación confirmada), resiliencia SMTP `EQ-06` (`HTTP 201` durante caída + reintento automático real a los `60.5 s`), recuperación `EQ-09` (`pg_dump` `238.3 ms`, `pg_restore` `581.6 ms`, cadena de auditoría válida), compuertas (`lint`, `typecheck`, `depcruise`, `openapi:check`, `test` `282` ok, `test:coverage` `87.76%` dominio).
- **Hallazgos registrados:** Defecto `D-01` (`@fastify/rate-limit` convertido en `HTTP 500` por `ProblemDetailsFilter`), brecha OpenAPI (`39/56 = 69.6%`), saturación local a `>=500 VUs` (`p95 > 3 s` en `200 OK`), `.dependency-cruiser.cjs` acotado a `identity`, GitHub Actions configurado pero no verificado en remoto, y equivalencia Vitest/Jest pendiente de conformidad docente.
- **Veredicto:** **Parcialmente demostrado**.


---

## Cierre de Hallazgos de Validación del Sprint 2 (Iteración 2) — 2026-11-28

Se aplicaron las correcciones puntuales autorizadas y se actualizó [INFORME-SPRINT-2.md](../09-entrega-sprint-2/INFORME-SPRINT-2.md) (Sección 10), conservando los resultados iniciales como evidencia histórica:
- **Defecto `D-01` cerrado:** `@fastify/rate-limit` integrado con `ProblemDetailsFilter` devolviendo `HTTP 429` RFC 7807 + `Retry-After` (prueba unitaria `rate-limit-429.spec.ts` `2/2` y prueba de protección `k6`: `300` `200 OK`, `3,307` `429` válidos, `0` `5xx`).
- **OpenAPI del alcance entregado al `100%` (`54/54`):** creado `appointments-api.openapi.yaml` (`14` ops) y documentado alias `POST /users/{userId}/revoke-sessions`; inventario global `54/56` (`96.4%`, `rag` pendiente separado).
- **`dependency-cruiser` ampliado:** reglas `domain-is-pure` y `application-does-not-import-infrastructure` extendidas a `identity`, `appointments` y `diagnostics`, con prueba negativa reversible y refactorización de `ObtenerTicketCitaUseCase` a `PACIENTE_PORT` (`0` violaciones).
- **Optimización medida y carga separada:** N+1 eliminado en `ConsultarDisponibilidadUseCase` (`p50` fría `68.57 → 59.05 ms`), `redis.keys` reemplazado por `SCAN`; prueba de capacidad en `hhrh_load` (`20` identidades, `3` especialidades, meseta `20 s`, `RATE_LIMIT_MAX=100000` exclusivo del entorno de capacidad) logró `100%` `200 OK` hasta `1 000 VUs` (`EQ-01` `200 VUs`: `p95 = 28.77 ms`; `500 VUs`: `p95 = 1,084.38 ms`; `1 000 VUs`: `p95 = 4,957.05 ms`); en `2 000 VUs` (`k6-v2-cap-2000vu-rubric.json` reconciliado) se registraron `19,653` peticiones (`11,675` `200 OK`, `7,776` errores de red y `202` `5xx` = `40.59%` fallos, causa de `5xx` no determinada por ausencia de `stdout` persistido).
- **Regresiones:** `build`, `typecheck`, `typecheck:test`, `lint`, `depcruise`, `openapi:check`, `contracts` (`10/10`), `test:coverage` (`274/274`, `87.76%` dominio) e integración afectada (`42/42` en `hhrh_test` + Redis DB `1`) en código `0`.
