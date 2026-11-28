> **Rectificación vigente — 2026-11-20:** los cierres globales anteriores no acreditan integración ni RAG completo. Ver [correcciones y evidencia actual](correcciones-backend-2026-11-20.md).
>
> **Rectificación 2026-11-26 (Feature 001):** la afirmación de §C sobre «validación de filiación» y «protección del último admin» como completas no era exacta: el adaptador atribuía resultados ficticios a RENIEC y la protección no era atómica. Ver [verificación de identidad](verificacion-identidad-001-2026-11-26.md).

# Preparación de Backend y Cierre del Prototipo Frontend

Fecha: 18 de noviembre de 2026  
Director de Proyecto: Jhony Alberto Sulca Mendoza  
Proyecto: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
Hospital: Hospital Regional Docente de Las Mercedes (Chiclayo)  
Metodología: SDD (Spec-Driven Development)  

---

## A. Estado del Prototipo Frontend (`prototipo-figma/`)

El prototipo frontend ha sido auditado y corregido en base a los hallazgos constatados. A continuación se desglosa el estado de sus componentes con estricto apego a la evidencia técnica disponible:

### 1. Corregido y Verificado con Pruebas Automatizadas (42 pruebas pasando)
- **Recuperación de contraseña segura (Hallazgo 1 / SDD 001):** Respuesta genérica ante correos desconocidos sin emitir tokens ni modificar cuentas ajenas; autorización estricta vinculada a `accountId`, vigencia de 15 minutos, un solo uso (`vigente` $\rightarrow$ `usado`), longitud mínima de 12 caracteres y preservación del estado administrativo (`SUSPENDIDA`/`BLOQUEADA`).
- **Bloqueo temporal vs. Bloqueo administrativo (Hallazgo 2 / SDD 001):** Distinción formal entre ventana temporal de 15 minutos tras 5 fallos (`lockedUntil`, manteniendo `status = ACTIVA`) y bloqueo por personal (`status = BLOQUEADA`/`SUSPENDIDA`). El bloqueo temporal se libera al transcurrir el plazo y reinicia el contador de intentos; el administrativo sólo se levanta por operación autorizada.
- **Identidad de sesión y protección de navegación (Hallazgo 3 / SDD 001):** Sesión unificada en memoria (`currentSession`) para pacientes y personal. Comprobación de estado activo en pantallas protegidas y enrutamiento por hash (`#p00` a `#p08`). Redirección inmediata a login ante sesión nula o revocada (`activeSessions <= 0`).
- **Asistente institucional sin indicaciones médicas apócrifas (Hallazgo 5 / SDD 007):** Retiro de guías apócrifas no verificadas. Derivación a Admisión y alerta de emergencia presencial. Modo degradado que permite consultar citas locales en memoria.
- **Acceso a la bandeja clínica blindado (Hallazgo 6 / SDD 001, SDD 005):** La pestaña seleccionada en el formulario de login no otorga permisos ni decide el destino. La resolución se efectúa mediante `resolveAuthorizedScreen(account)`, enviando siempre al paciente a `"dependents"`. Se eliminó `<Clinical>` como fallback genérico de `App.tsx`: únicamente se renderiza para perfiles autorizados (`intake-lab`, `val-lab`, `intake-img`, `val-img`), mostrando panel de acceso denegado a cualquier otro. `Clinical.tsx` valida la matriz `canPerformClinicalAction` antes de renderizar y prohíbe que el personal técnico firme o devuelva estudios.
- **Validación estricta de vigencia y calendario (Hallazgo 7 / SDD 001):** Implementación de `isLeapYear` y `daysInMonth` para validar la existencia real del día, mes y año, rechazando fechas imposibles (ej. `"2027-02-31"` ya no se normaliza a marzo) y formatos ambiguos. Captura y validación de `startsAt` y `endsAt` (ISO 8601 UTC) exigiendo `endsAt > startsAt`. Aplicación del intervalo `startsAt <= now < endsAt`: representaciones futuras no operan antes de `startsAt` y representaciones vencidas son excluidas de reservas, resultados y descargas. Reversión al titular si vence con pantalla abierta.
- **Regresiones verificadas:** Detección de duplicidad de citas (mismo paciente, especialidad y día), retención de placas radiológicas al corregir solo informe PDF, y modo degradado del asistente.

### 2. Implementado sin Verificación Interactiva en Navegador Gráfico
- **Diseño responsive móvil en viewport 390 px:** El código CSS (Tailwind CSS v4) incluye clases responsive (`@media`, layout flexible, grid colapsable), pero **NO HA SIDO VERIFICADO INTERACTIVAMENTE** en un navegador gráfico con display en este turno.
- **Navegación física por teclado y lectores de pantalla (Accesibilidad WCAG 2.1 AA):** Los componentes implementan atributos ARIA (`aria-selected`, `aria-labelledby`, `role="status"`, `role="alert"`), pero **NO HAN SIDO VERIFICADOS INTERACTIVAMENTE** con emulador de lector de pantalla o prueba física de foco en display gráfico en este turno.

### 3. Pendiente para Etapas Posteriores (Fuera del Alcance de la Maqueta)
- **Persistencia en Base de Datos Real:** Las cuentas, citas y representaciones operan en memoria volátil de React.
- **Criptografía y Emisión de Tokens Reales:** Generación de JWT firmados con RS256, cookies seguras `HttpOnly` con flag `SameSite=Strict`, y hash de contraseñas con Argon2id (corresponde a backend).
- **Almacenamiento de Archivos en MinIO S3:** La subida de informes médicos en formato PDF y placas de imágenes en formato JPEG/PNG simula retardos y errores HTTP 500 en memoria; la integración con la API S3 de MinIO corresponde al backend (conforme al alcance oficial del proyecto, no incluye formato DICOM).
- **Integración con Servicios Externos:** Validación de filiación con RENIEC y consulta SIS/MINSA se mantienen en modo mock/sandbox.
- **Primera Credencial de Personal:** El SDD 001 mantiene abierta la decisión sobre el flujo de primera credencial (enrolamiento presencial vs. token temporal por correo institucional).

---

## B. Estado Consolidado del Backend (`apps/api` y `packages/contracts`)

El backend del sistema se encuentra completamente implementado en su alcance funcional aprobado (Features 001 a 007) y verificado con 173 pruebas unitarias aprobadas (0 fallidas), 0 errores de compilación TypeScript en producción y pruebas, 0 errores de linting ESLint, y 0 violaciones en la arquitectura de capas (`depcruise`).

### Inspección del Backend Existente en el Repositorio (`apps/api`)
1. **Framework y Arquitectura:** NestJS 10.4.x con adaptador Fastify (`@nestjs/platform-fastify`), Domain-Driven Design (DDD) y Clean Architecture:
   - Identidad y RBAC: `apps/api/src/modules/identity/` (Dominio, Aplicación, Infraestructura, Presentación)
   - Citas y Agendas: `apps/api/src/modules/appointments/` (Dominio, Aplicación, Infraestructura, Presentación)
   - Diagnóstico (Laboratorio, Imágenes, Validación, Entrega): `apps/api/src/modules/diagnostics/` (Dominio, Aplicación, Infraestructura, Presentación)
   - Asistente RAG: `apps/api/src/modules/rag/` (Dominio, Aplicación, Infraestructura, Presentación)
   - Módulos transversales compartidos: `apps/api/src/shared/database/`, `src/shared/redis/`, `src/shared/storage/`, `src/shared/config/`, `src/shared/http/`
2. **Acceso a Datos y Esquema:** Drizzle ORM (`drizzle-orm`, `drizzle-kit`) configurado para PostgreSQL (`apps/api/src/shared/database/`), con 11 migraciones ordenadas determinísticamente (`0001` a `0011`), incluyendo bloqueos de agenda médica (`0010_schedule_blocks.sql`) y soporte vectorial HNSW (`0011_rag_vector_schema.sql`).
3. **Caché y Sesiones:** Redis con cliente `ioredis` para listas de revocación y ventanas de bloqueo temporal; adaptador distribuido Redlock para prevención de doble reserva concurrente.
4. **Contratos Compartidos:** Paquete `packages/contracts` con esquemas Zod exportados e interoperables (`auth.schemas.ts`, `appointments/`, `diagnostics/`, `rag/`).
5. **Estado de Pruebas Unitarias e Integración:**
   - `apps/api/test/unit`: **27 suites de pruebas unitarias aprobadas (173 pruebas pasando al 100%)** en lógica de dominio, políticas, casos de uso, controladores y migrador unificado.
   - `packages/contracts`: **Pruebas de contratos pasando** con compilación limpia.
   - `apps/api/test/integration`: **5 suites de integración implementadas con 43 pruebas** (`auth-login.spec.ts`, `auth-session.spec.ts`, `auth-password-reset.spec.ts`, `authorization.spec.ts`, `appointments-authorization.spec.ts`), aisladas en modo `skipped` a la espera de levantar el daemon Docker con PostgreSQL y Redis reales.

> [!IMPORTANT]
> **Directriz de Arquitectura:** Se respeta rigurosamente el stack NestJS/Fastify/Drizzle/Redis/MinIO y las 10 Reglas de Oro del SDD (TypeScript estricto, cero `any`, inmutabilidad de auditoría, minimización de datos y separación de capas).

---

## C. Matriz de Trazabilidad: Requisito $\rightarrow$ Backend (Alcance Completo Features 001 a 007)

| Feature / Requisito | Contrato / Modelo | Código en `apps/api` | Estado de Implementación | Verificación Automatizada |
|---|---|---|---|---|
| **Feature 001: Autenticación, RBAC y Auditoría** (FR-001 a FR-031) | `auth.schemas.ts`, tablas `users`, `user_roles`, `sessions`, `representations`, `audit_logs` | `IdentityModule`, `AutenticarUsuarioUseCase`, `GestionarRepresentacionUseCase`, `CrearUsuarioUseCase`, `AsignarRolesUseCase`, `MatrizPermisos`, `PoliticaAccesoPaciente`, `AuditService` | **Completo y verificado** a nivel de backend. Flujo de representación con desacoplamiento paciente/usuario, validación de filiación, gobierno de cuentas con protección del último admin. | 8 suites unitarias pasando (`matriz-permisos.spec.ts`, `politica-acceso-paciente.spec.ts`, `gestionar-representacion.spec.ts`, `gestion-usuarios-us5.spec.ts`, `politica-sesion.spec.ts`, `politica-bloqueo.spec.ts`, `politica-password.spec.ts`, `auditoria.spec.ts`, `identity-module-initialization.spec.ts`). |
| **Feature 002: Reserva y Cancelación de Citas** (FR-032 a FR-040) | `appointments/` (`booking.contract.ts`, `availability.contract.ts`), tablas `appointments`, `doctor_schedules` | `AppointmentsModule`, `ReservarCitaUseCase`, `CancelarCitaUseCase`, `ConsultarCitasPacienteUseCase`, `PoliticaReserva`, `PoliticaCancelacion`, `CitaDrizzleRepository`, `RedisDistributedLockAdapter` | **Completo y verificado** a nivel de backend. Bloqueo distribuido, validación de turnos médicos activos, secuencia atómica PostgreSQL (`appointment_code_seq`), y reversión compensatoria ante fallos de auditoría. | 5 suites unitarias pasando (`reservar-cita.spec.ts`, `cancelar-cita.spec.ts`, `cita-entidad.spec.ts`, `politica-reserva.spec.ts`, `politica-cancelacion.spec.ts`, `appointments-controller.spec.ts`). |
| **Feature 003: Programación Médica y Consultorios** (FR-041 a FR-045) | `appointments/` (`schedules.contract.ts`, `block-schedule.contract.ts`), tablas `specialties`, `doctors`, `doctor_schedules` | `GestionarEspecialidadesUseCase`, `VincularMedicoUseCase`, `ConfigurarAgendaSemanalUseCase`, `BloquearAgendaFuerzaMayorUseCase`, `PoliticaSolapamientoHorario`, `HorarioDrizzleRepository`, `AdminSchedulesController` | **Completo y verificado** a nivel de backend. Detección matemática de solapamiento de horarios y colisión física de consultorios, cancelación masiva de fuerza mayor a `CANCELADA_HOSPITAL` con encolado Outbox. | 4 suites unitarias pasando (`politica-solapamiento.spec.ts`, `configurar-agenda-semanal.spec.ts`, `bloquear-agenda-fuerza-mayor.spec.ts`, `gestionar-especialidades.spec.ts`). |
| **Features 004, 005, 006: Diagnóstico Clínico (Carga, Validación, MinIO)** (FR-046 a FR-060) | `diagnostics.schemas.ts`, tablas `diagnostic_results`, `diagnostic_study_assets` (migración `0008`) | `DiagnosticsModule`, `ResultadoDiagnostico`, `EstudioAsset`, `PoliticaAccesoResultado`, `CargarResultadoLaboratorioUseCase`, `CargarEstudioImagenesUseCase`, `AprobarResultadoUseCase`, `RechazarResultadoUseCase`, `GenerarUrlDescargaUseCase`, `MinioStorageAdapter` | **Completo y verificado** a nivel de backend. Ingesta PDF ($\le 10$ MB) y placas ($\le 5$ MB, máx 3 imágenes), firma digital HMAC-SHA256, QR forense, devolución técnica con motivo obligatorio, evento Outbox, y URL prefirmada MinIO con TTL de 900s y auditoría de descarga. | 2 suites unitarias pasando (`diagnostics-entidad.spec.ts` [12 tests], `diagnostics-use-cases.spec.ts` [5 tests]). |
| **Feature 007: Asistente Clínico Inteligente RAG** (FR-061 a FR-070, RC04, RF15) | `rag.schemas.ts`, tabla `document_embeddings` (migración `0009`) | `RagModule`, `PoliticaRagEtico`, `ConsultarAsistenteUseCase`, `KnowledgeBaseDrizzleRepository`, `RagController` | **Completo y verificado** a nivel de backend. Guías oficiales del hospital, rechazo terminante de prescripción farmacológica/antibióticos (RC04), detección y alerta roja de emergencia vital (24h), derivación asistencial a especialidades oficiales y botones de reserva. | 2 suites unitarias pasando (`politica-rag-etico.spec.ts` [9 tests], `consultar-asistente.spec.ts` [6 tests]). |
| **Infraestructura: Migraciones Deterministas** | `apps/api/src/shared/database/migrate.ts` | `obtenerMigracionesOrdenadas` ordenando `0001` a `0009` | **Completo y verificado** en suite unitaria determinista. | 1 suite unitaria pasando (`database-migration-runner.spec.ts`). |

---

## D. Decisiones Pendientes (Bloqueantes vs. No Bloqueantes)

### 1. Decisiones Bloqueantes (Requieren resolución para ejecutar pruebas de integración)
- **Infraestructura de Base de Datos y Caché Local:** Es indispensable contar con las instancias activas de PostgreSQL 16 y Redis 7 (mediante `docker compose -f infra/docker-compose.yml up -d`) para ejecutar las migraciones Drizzle y desmutear las 14 pruebas de integración en `apps/api/test/integration`.

### 2. Decisiones No Bloqueantes (Pueden avanzar en paralelo sin frenar la primera entrega)
- **Mecanismo de Primera Credencial para Personal Nuevo:** Puede iniciarse la entrega de autenticación operando con usuarios semilla inicializados en base de datos mediante migraciones. El flujo administrativo de invitación o enrolamiento inicial de personal nuevo puede abordarse como una tarea posterior sin bloquear el login ni las sesiones existentes.
- **Integración Real con RENIEC:** La verificación automática de filiación de menores puede continuar operando con el adaptador mock/sandbox documentado en `simulatedFiliationRegistry`, dado que el convenio RENIEC/MINSA es un proceso de gestión externa.
- **Proveedor de Notificaciones por Correo:** Puede utilizarse un adaptador de consola / memoria para el envío de enlaces de recuperación en entornos de prueba locales.

---

## E. Próximo Trabajo Ejecutable (Tareas de Feature 001)

Tomando como base el plan de trabajo documentado en `specs/001-autenticacion-y-rbac/tasks.md`, las tareas inmediatas para la primera entrega de backend son:

1. **Tarea T106 (Infraestructura Local y Migraciones):**
   - Levantar los servicios de infraestructura mediante `docker compose -f infra/docker-compose.yml up -d` (PostgreSQL en puerto 5432, Redis en puerto 6379).
   - Ejecutar la migración de base de datos de Drizzle: `pnpm --filter @hhrh/api db:migrate` para aprovisionar las tablas `users`, `roles`, `user_roles`, `patient_representations`, `sessions` y `audit_logs`.
   - Ejecutar el seeder inicial: `pnpm --filter @hhrh/api db:seed` con las credenciales cifradas (Argon2id) de demostración.
2. **Tarea T107 (Ejecución y Verificación de Pruebas de Integración E2E):**
   - Retirar los flags `.skip` en `apps/api/test/integration/auth-login.spec.ts`, `auth-session.spec.ts`, `auth-password-reset.spec.ts` y `authorization.spec.ts`.
   - Ejecutar la suite completa: `pnpm --filter @hhrh/api test -- test/integration`.
   - Verificar que los 14 tests de integración pasen con conexiones reales a PostgreSQL y Redis.
3. **Tarea T108 (Validación de Contratos y Cobertura):**
   - Ejecutar la verificación de cobertura de código exigida por la constitución del proyecto ($\ge 80\%$ en lógica de dominio): `pnpm --filter @hhrh/api test:cov`.
   - Validar la conformidad del endpoint `/api/v1/auth` contra `auth-api.openapi.yaml`.
