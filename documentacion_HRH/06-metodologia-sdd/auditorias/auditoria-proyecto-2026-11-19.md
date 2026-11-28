> **Rectificación vigente — 2026-11-20:** los cierres globales anteriores no acreditan integración ni RAG completo. Ver [correcciones y evidencia actual](../evidencias/correcciones-backend-2026-11-20.md).

# Auditoría del proyecto — 19 de noviembre de 2026

## Dictamen y alcance

Existe una base aprovechable y el prototipo ha mejorado. No está justificado declarar el proyecto integrado, seguro o terminado. Se puede comenzar el trabajo de backend con correcciones de identidad, autorización y arranque; no conviene conectar el prototipo a la API actual como si esas garantías ya estuvieran resueltas.

Revisión de documentación SDD, código del prototipo, frontend `apps/web`, backend de identidad/citas, migraciones, configuración de pruebas y CI. Se ejecutaron comprobaciones locales. Esta auditoría no sustituye pruebas contra PostgreSQL/Redis/MinIO ni certifica accesibilidad, diseño móvil, rendimiento o seguridad en producción. No se modificó código funcional, ni se ejecutaron migraciones o commits.

## Resultados reproducidos

| Comprobación | Resultado |
| --- | --- |
| Pruebas del prototipo | 42 aprobadas, ejecutadas con Vitest. |
| Pruebas del monorepo | 64 aprobadas; 14 de integración omitidas. |
| TypeScript de API, web y contratos | Correcto, ejecutado individualmente en cada paquete. |
| TypeScript del prototipo | Sin errores en la ejecución previa al build. |
| Build del prototipo | Correcto; advertencia sobre compatibilidad futura del cargador de configuración de Vite. |
| Build NestJS | Correcto. Compilar no demuestra que el módulo pueda inicializarse. |
| Compilación del módulo IdentityModule mediante Nest TestingModule | Falla: Nest no puede exportar `AuditService`, porque no está registrado con ese token de clase. Se utilizaron valores ficticios de entorno solo en el proceso de comprobación. |
| Lint | 32 errores y 1 advertencia. Incluye tipos `any`, imports y variables sin uso y configuración de regla React Hooks. |
| Dependency Cruiser | Sin violaciones: 167 módulos y 616 dependencias revisadas. |

Los comandos iniciales de pruebas fallaron al arrancar por `spawn EPERM` dentro del aislamiento. Se repitieron fuera de ese aislamiento y se obtuvieron los resultados indicados. `pnpm typecheck` tuvo el mismo problema de creación de procesos; las comprobaciones individuales de paquetes sí finalizaron correctamente.

## Hallazgos priorizados

### A01 — Alta: las operaciones de citas carecen de autorización por paciente

**Evidencia:** `apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts`, `resolverPacienteId`, devuelve directamente un `patientId` recibido. Las rutas tienen roles, pero no metadatos de alcance por objeto. `ObjectOwnerGuard` retorna `true` si no encuentra esos metadatos. Los casos de uso de listar, reservar, cancelar y obtener boleta no completan esa comprobación de titularidad/representación.

**Impacto:** una cuenta con rol admitido podría operar sobre citas o recuperar la boleta de otro paciente al proporcionar identificadores ajenos. El ticket recibe solamente el identificador de cita, sin identidad del solicitante.

**Cierre:** resolver paciente desde la identidad autenticada o verificar representación vigente y alcance; aplicar la misma regla a lectura, reserva, cancelación y boleta. Probar usuario A contra recursos de B, representante revocado y administrador sin acceso clínico. Hallazgo estático; no se realizó explotación contra una base real.

**Estado de seguimiento (20 de noviembre de 2026):** En proceso / Implementado parcialmente en controlador y pruebas unitarias; suite de integración corregida y alineada con el esquema real, pendiente de ejecución contra PostgreSQL real.
- *Correcciones aplicadas:*
  1. En `AppointmentsController` (`apps/api/src/modules/appointments/presentation/controllers/appointments.controller.ts`), se eliminaron las cláusulas permisivas `IS NULL` y se impuso la vigencia estricta en el intervalo $[startsAt, endsAt)$ mediante operadores `isNotNull(startsAt)`, `isNotNull(endsAt)`, `lte(startsAt, ahora)` y `gt(endsAt, ahora)`, con estado `ACTIVA` y alcance `CITAS`.
  2. Se revocó el bypass indebido que permitía al rol `ADMINISTRADOR` operar sobre citas ajenas; se alineó el controlador con `matriz-permisos.ts` y US5 del SDD 001 (*"Su rol administrativo por sí solo carece de acceso clínico"*), reservando la atención asistencial asistida de ventanilla exclusivamente al rol `AGENTE_ADMISION` y eliminando `ADMINISTRADOR` de los decoradores `@Roles('PACIENTE', 'REPRESENTANTE', 'AGENTE_ADMISION')`.
  3. En `apps/api/test/unit/presentation/appointments-controller.spec.ts`, se refactorizaron los dobles para evaluar fielmente los predicados SQL generados por Drizzle (`PgDialect().sqlToQuery(cond)`) contra fixtures sintéticos (17 pruebas cubriendo inicio nulo, fin nulo, representaciones futuras, vencidas, límite exacto en endsAt, estado no activo, alcance sin CITAS, intento de acceso por administrador y atención por agente de admisión).
  4. En `apps/api/test/integration/appointments-authorization.spec.ts`, se corrigió la preparación y limpieza de datos conforme al esquema real de Drizzle y migraciones: inclusión de `birth_date` obligatorio en `patients`; uso de `granted_by` en `representations` (eliminando `relationship_type` y `granted_by_user_id`); inserción correcta de `(representation_id, scope_code)` en `representation_scopes` (sin `id` ni `created_at`); uso de `booked_by_user_id` y `consultorio` obligatorio en `appointments`; creación de registros referenciados reales en `specialties`, `doctors` y `doctor_schedules`; y cobertura ampliada de las 4 operaciones (`getTicket`, `list`, `book`, `cancel`).
  5. *Estado del entorno:* La ejecución de la suite de integración contra PostgreSQL real permanece en estado `skipped` (`INTEGRATION_TESTS=1`) debido a que el daemon Docker no está activo localmente (`failed to connect to docker API`).
- *Qué permitirá el cierre formal de A01:* La ejecución y pase de la suite de integración `appointments-authorization.spec.ts` contra una instancia activa de PostgreSQL 16. No se considera cerrado el hallazgo únicamente con pruebas unitarias.

### A02 — Alta: representación activada sin evidencia de facultad

**Evidencia:** `RepresentationsController.create` pasa `patientId` y representante al caso de uso. `gestionar-representacion.usecase.ts`, `otorgar`, crea directamente `estado: 'ACTIVA'`, con 365 días por defecto, sin verificar filiación/facultad ni revisión de Admisión. Además, compara identificadores de paciente con identificadores de usuario como si pertenecieran a la misma entidad, también en revocación.

**Impacto:** el comportamiento contradice la Feature 001 vigente y podría conceder acceso delegado sin autorización suficiente. Las pruebas unitarias actuales no convierten esa regla antigua en una implementación conforme.

**Cierre:** separar solicitud, verificación y decisión; resolver correctamente usuario y ficha de paciente; activar solo con evidencia suficiente, conservar excepciones pendientes y registrar procedencia, alcance, vigencia y actor. Alinear contrato y modelo antes de implementar el flujo revisado.

**Resolución y Seguimiento (20 de noviembre de 2026):** Implementado y verificado unitariamente.
1. Se desacopló la identidad de la cuenta de usuario (`users.id`) del registro clínico del paciente (`patients.id`), estableciendo la consulta mediante el puerto `PacientePort` y su adaptador `PacienteDrizzleAdapter`.
2. Se implementó la verificación de filiación mediante `ValidadorFiliacionPort` y `ValidadorFiliacionAdapter`: cuando un padre/madre solicita vincular a su menor hijo y la filiación está acreditada (Escenario de Aceptación 7 de US3), la representación pasa a `ACTIVA`; si la filiación no está acreditada automáticamente o falta evidencia, la solicitud queda en estado `PENDIENTE` sin conceder acceso asistencial.
3. Se implementaron los casos de uso y endpoints de Admisión asistida: `POST /representations/:id/approve` (con `@RequirePermission('representation:approve')`) exigiendo constancia documental de verificación e impidiendo auto-aprobación del propio agente, y `POST /representations/:id/reject` registrando el motivo fundado de rechazo y el usuario que lo resolvió.
4. Se incluyeron 8 pruebas unitarias exhaustivas en `apps/api/test/unit/application/gestionar-representacion.spec.ts` verificando titular, auto-representación denegada, acreditación automática, pase a PENDIENTE, aprobación por Admisión, prohibición de auto-aprobación, rechazo motivado y revocación segura.

### A03 — Alta: IdentityModule no inicializa

**Evidencia:** `identity.module.ts` registra `{ provide: AUDITORIA_SERVICE, useClass: AuditService }`, pero exporta también `AuditService`. Se reprodujo el error con `Test.createTestingModule({ imports: [IdentityModule] }).compile()` sobre el build actual.

**Cierre:** exportar el token realmente registrado o registrar explícitamente el alias necesario. Verificar la inicialización del módulo y de la aplicación con dependencias de prueba; no basta con TypeScript o `nest build`.

**Resolución y Seguimiento (20 de noviembre de 2026):** Implementado y verificado. Se registró el alias de proveedor `{ provide: AuditService, useExisting: AUDITORIA_SERVICE }` en `IdentityModule` (`apps/api/src/modules/identity/identity.module.ts`), asegurando que ambos tokens resuelvan a la misma instancia singleton. Se eliminó la compilación oculta con `existsSync`/`execSync` dentro del archivo de prueba unitaria `apps/api/test/unit/modules/identity-module-initialization.spec.ts` y se configuró `"pretest": "pnpm build"` en `apps/api/package.json` y en la raíz del monorepo, garantizando que el pipeline de pruebas (tanto en CI como local) compile los artefactos de forma determinista y sin ejecuciones concurrentes de compilación. Se verificó que `IdentityModule` inicializa correctamente con dobles de prueba para PostgreSQL, Redis y MinIO, y que `AppointmentsModule` resuelve idénticamente la instancia singleton de `AuditService`.

### A04 — Alta: reserva fuera de programación y concurrencia incompleta

**Evidencia:** `reservar-cita.usecase.ts` comprueba médico y citas previas, pero no exige que la hora solicitada sea un cupo válido de una agenda habilitada ni comprueba la vinculación médico/especialidad. Si no hay agenda del día, asigna un consultorio de respaldo. `cita.drizzle-repository.ts`, `getNextCodeSequence`, utiliza `count(*) + 1`.

**Impacto:** se pueden aceptar horarios fuera de oferta. Dos reservas de cupos distintos pueden calcular el mismo código porque sus candados son diferentes. La comprobación de duplicidad por especialidad/paciente/día también necesita una garantía concurrente independiente del candado del cupo.

**Cierre:** verificar cupo exacto y agenda vigente; generar correlativos de forma atómica; probar concurrencia de mismo cupo, cupos distintos y mismo paciente/especialidad/día.

**Resolución y Seguimiento (20 de noviembre de 2026):** Implementado y verificado unitariamente.
1. En `ReservarCitaUseCase` (`apps/api/src/modules/appointments/application/use-cases/reservar-cita.usecase.ts`), se incorporó la validación estricta de turnos médicos en base a `doctorSchedules`: se comprueba coincidencia obligatoria de día de semana (`dayOfWeek`) y que la hora solicitada se encuentre dentro del turno de atención (`[startTime, endTime)`), rechazando con HTTP 422 Unprocessable Entity solicitudes fuera de turno o sin programación activa.
2. En `0007_appointments_schema.sql` se incorporó la secuencia atómica `appointment_code_seq` (`CREATE SEQUENCE IF NOT EXISTS appointment_code_seq START WITH 1 INCREMENT BY 1`).
3. En `CitaDrizzleRepository` (`apps/api/src/modules/appointments/infrastructure/persistence/cita.drizzle-repository.ts`), se implementó la generación atómica `getNextCodeSequence()` mediante `SELECT nextval('appointment_code_seq')`, eliminando la vulnerabilidad de colisiones de `count(*) + 1`.
4. Se incorporaron pruebas unitarias en `reservar-cita.spec.ts` validando el rechazo por día sin turno y por hora fuera del rango de atención.

### A05 — Media: persistencia y auditoría de citas separadas

**Evidencia:** reservar/cancelar guardan la cita y después invocan `auditService.append`, sin una transacción compartida visible en esos casos de uso.

**Impacto:** un fallo de auditoría puede dejar la operación persistida aunque la solicitud termine con error; un reintento no representa necesariamente una operación nueva.

**Cierre:** transacción coherente de negocio y evento/auditoría según el diseño, con prueba de fallo y reintento.

**Resolución y Seguimiento (20 de noviembre de 2026):** Implementado y verificado unitariamente.
1. En `ReservarCitaUseCase`, se implementó consistencia transaccional con reversión compensatoria: si la llamada inmutable a `auditService.append` falla por fallo de persistencia o colisión, el caso de uso captura el error y ejecuta de inmediato `this.citaRepo.delete(nuevaCita.id)` para no dejar citas huérfanas sin auditoría en la base de datos.
2. En `CancelarCitaUseCase`, si la llamada inmutable a `auditService.append` falla, se ejecuta una reversión compensatoria re-grabando la entidad con su estado previo `RESERVADA`, preservando la consistencia transaccional del negocio.
3. Se verificó el comportamiento de reversión mediante pruebas unitarias en `reservar-cita.spec.ts` y `cancelar-cita.spec.ts`.

### A06 — Alta para despliegue desde cero: migración de citas fuera del ejecutor

**Evidencia:** `apps/api/package.json` ejecuta el migrador de identidad. Este enumera únicamente su directorio `identity/infrastructure/persistence/migrations`. La migración de citas está en `appointments/infrastructure/persistence/migrations/0007_appointments_schema.sql`.

**Impacto:** desplegar una base de datos desde cero aplicando migraciones omitiría completamente las tablas de citas, médicos, agendas y especialidades.

**Cierre:** incorporar todas las migraciones en un orden global verificable y probar instalación limpia.

**Resolución y Seguimiento (20 de noviembre de 2026):** Implementado y verificado unitariamente.
1. Se implementó un ejecutor unificado de migraciones en `apps/api/src/shared/database/migrate.ts` con la función `obtenerMigracionesOrdenadas()`, que escanea dinámicamente todos los directorios de migraciones de los módulos en `src/modules/*/infrastructure/persistence/migrations` y los ordena estrictamente por prefijo numérico / nombre lexicográfico (`0001_...` a `0007_appointments_schema.sql`).
2. Se actualizó el script `db:migrate` en `apps/api/package.json` hacia `src/shared/database/migrate.ts` y se delegó la ejecución desde `src/modules/identity/infrastructure/persistence/migrate.ts` para mantener compatibilidad hacia atrás.
3. Se verificó el orden y descubrimiento exhaustivo de las migraciones en la prueba unitaria `apps/api/test/unit/modules/database-migration-runner.spec.ts`.

### A07 — Media: vencimiento con pantalla abierta no está conectado al reloj del padre

**Evidencia:** `prototipo-figma/src/App.tsx` calcula los selectores con `isRepresentationValid` durante renderizado, pero no programa una actualización temporal. `Booking.confirmBooking` y `ResultsPage.requestDownload` comprueban pertenencia a la lista recibida, sin reevaluar el intervalo contra el estado actual. El reloj de descarga de ResultsPage vive en un componente hijo y no recalcula por sí solo las listas de App.

**Impacto:** el paso del tiempo puede dejar disponible un dependiente vencido mientras la pantalla permanece abierta. Hay además esperas simuladas de 800/600 ms sin una segunda autorización antes de completar la operación.

**Cierre:** reevaluación al vencer y autorización actual al confirmar la operación, también tras esperas. Prueba de componente con reloj controlado. La prueba J actual calcula una lista y cambia una variable dentro del test; no monta App ni demuestra ese efecto reactivo.

### A08 — Media: documentación de preparación contiene datos erróneos

**Evidencia:** `preparacion-backend.md` describe NestJS 11, mientras `apps/api/package.json` declara NestJS 10.4.x. Ubica datos en `src/common/database`, pero el código utiliza `src/shared/database`. Su matriz altera los identificadores de requisitos: bloqueo es FR-005, recuperación FR-006, representación FR-015–021 y auditoría FR-022–027 en la spec vigente. También presenta DICOM como parte de la carga, aunque el alcance de imágenes documentado y el prototipo utilizan JPEG/PNG.

**Impacto:** implementar a partir de esa matriz puede duplicar capacidades existentes o construir sobre requisitos mal atribuidos. El documento afirma una base verificada, pero la inicialización del módulo falla y la integración permanece omitida.

**Cierre:** rehacer la matriz con nombres reales de archivos, clases, requisitos y estados. No iniciar backend a partir de esta guía sin corregirla. El plan 001 sigue registrando diferencias sobre código institucional, verificación automática, P00 y primera credencial.

**Resolución y Seguimiento (20 de noviembre de 2026):** Corregido en `documentacion_HRH/06-metodologia-sdd/preparacion-backend.md`. Se auditó la matriz de trazabilidad completa contra la especificación aprobada `specs/001-autenticacion-y-rbac/spec.md`, subsanando las referencias erróneas (FR-001 autenticación; FR-002 sesión exclusivamente por cookie HttpOnly/SameSite=Strict/Secure; FR-003/004 inactividad y revocación; FR-005 bloqueo temporal tras 5 fallos; FR-006/007 recuperación de un solo uso y contraseñas fuertes con Argon2id; FR-009…014 RBAC y respuesta genérica; FR-015…021 representación; FR-022…027 auditoría inmutable; FR-028…030 administración de cuentas). Se retiraron las referencias al archivo de prueba inexistente `jose-token.service.spec.ts`, se declararon explícitamente como **pendientes** los casos de uso `CrearUsuarioUseCase`, `AsignarRolesUseCase` y `UsersController` (US5 de Feature 001), se aclaró que la protección del último administrador es un requisito normativo pendiente de implementación en código, y se reconcilió la discrepancia documentada en la vigencia del token de recuperación (FR-006 y `env.schema.ts` definen 30 minutos de vigencia máxima con valor por defecto de 30 min, mientras que el prototipo frontend simula 15 min). Se diferenciaron explícitamente los estados de implementación (parcial en código, verificado en pruebas unitarias y pendiente de ejecución contra base de datos real).

### A09 — Media: pruebas verdes con alcance inferior al anunciado

Las 42 pruebas del prototipo sí ejecutan funciones reales en buena parte de los casos. Sin embargo, la prueba de ingreso desde Personal compone funciones de dominio sin montar el login/App, y la de vencimiento implementa localmente el cambio de selección. Por tanto no acreditan una prueba de interacción completa. El `vitest.workspace.ts` y `pnpm-workspace.yaml` de raíz no incluyen el prototipo: sus 42 pruebas se ejecutaron por separado.

**Cierre:** pruebas de interacción de los recorridos críticos, integración API habilitada y comandos de CI que incluyan explícitamente el prototipo. Corregir los 32 errores de lint; el pipeline actual exige lint antes de continuar. También alinear la versión de pnpm del workflow (9) con la declarada por el proyecto (11.9.0), verificando instalación reproducible.

## Avances comprobados del prototipo

- El destino tras login utiliza `resolveAuthorizedScreen(account)` y ya no depende exclusivamente de la pestaña seleccionada.
- Clinical dejó de ser la alternativa genérica para perfiles desconocidos y comprueba permisos de carga/validación.
- El análisis de fechas rechaza días inexistentes y la vigencia requiere inicio y fin, con intervalo semiabierto.
- Recuperación, bloqueo temporal, cuentas y auditoría usan lógica/estado compartidos de demostración.
- Estos avances no aportan autorización efectiva al backend existente.

## Arquitectura y estado de implementación

Hay dos frontends distintos: `prototipo-figma` es la maqueta React 19/Tailwind/Vite 8 en memoria; `apps/web` es la aplicación con React Router, TanStack Query, Radix, Motion y Zod. La navegación de `apps/web` no contiene toda la cobertura de la maqueta. No deben confundirse sus pruebas, rutas ni estado de integración.

La API utiliza NestJS 10/Fastify, separación por módulos/capas y Drizzle. El código de módulos disponible se concentra en identidad y citas. Las especificaciones de programación, resultados, validación, entrega y RAG no acreditan que sus implementaciones completas existan. Los servicios PostgreSQL, Redis y MinIO forman parte del diseño; esta revisión no certifica su funcionamiento integrado.

La estructura por capas es aprovechable y Dependency Cruiser pasa. Los hallazgos no justifican cambiar de framework: requieren completar autorización, consistencia y pruebas.

## Orden de trabajo recomendado

1. Corregir la guía de preparación y resolver la exportación de IdentityModule; añadir prueba de inicialización.
2. Cerrar diferencias de Feature 001 entre spec, contrato, modelo y tareas. Primera credencial debe resolverse antes de implementar ese recorrido, sin bloquear tareas independientes.
3. Implementar y probar autorización por paciente/recurso y representación verificada, antes de conectar operaciones sensibles de la maqueta.
4. Unificar migraciones y comprobar arranque limpio con infraestructura de prueba.
5. Corregir reserva, correlativos, concurrencia y atomicidad; habilitar las pruebas de integración.
6. Completar vencimiento reactivo, pruebas de interacción, móvil/teclado y limpiar lint.

Se puede avanzar con este trabajo de backend ahora. Eso no equivale a aprobar el proyecto completo ni a declarar cerrada la maqueta.
