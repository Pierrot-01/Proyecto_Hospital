# Informe de Validación y Entrega Académica — Sprint 2

**Proyecto:** Sistema Web Hospitalario — Hospital Regional Docente de Las Mercedes (`Proyecto_HRH`)  
**Asignatura:** Arquitectura de Software (IS-488) — UNSCH  
**Última actualización / reconciliación:** `2026-11-28` (conservando evidencia histórica de `2026-11-27`)  
**Veredicto vigente del Sprint 2:** **Parcialmente demostrado** (5 criterios **Demostrados**, 3 criterios **Parcialmente demostrados**; ver [Sección 10.4](#104-dictamen-final-actualizado-por-criterio-de-rúbrica-2026-11-28)).

---

## Síntesis Vigente del Sprint 2 (`2026-11-28`)

> **Lectura rápida para evaluación:** Esta síntesis refleja el estado actual tras cerrar los hallazgos iniciales (`D-01`, brecha OpenAPI, reglas `dependency-cruiser` y N+1 en disponibilidad). Las secciones 2–9 permanecen como **evidencia histórica de la Corrida 1 (`2026-11-27`)**; los resultados definitivos y su reconciliación están en la [Sección 10](#10-cierre-de-hallazgos-de-validación--iteración-2-2026-11-28).

### Resultados vigentes de carga y capacidad (`hhrh_load`, Redis DB `2`, puerto `3010`)
- **Condiciones de la prueba de capacidad (`Parte B`):** meseta de **`20 s`** por etapa (`5 s` rampa + `20 s` meseta + `5 s` descenso + `5 s` drenado), **`20` identidades sintéticas** distintas (`88000101`–`120`), **`3` especialidades**, mezcla `70% GET /availability` + `30% GET /appointments`, y **`RATE_LIMIT_MAX=100000` exclusivamente en el entorno aislado de capacidad** (en DEMO `hhrh` y producción rige el límite normal de `300 req/min` por IP, verificado por separado en la `Parte A` de protección con `300` `200 OK`, `3,307` `HTTP 429` RFC 7807 válidos y `0` `5xx`).
- **`200 VUs` (`EQ-01`) y `500 VUs` — Objetivo alcanzado en las condiciones ensayadas:**
  - `200 VUs`: `10,044/10,044` `200 OK` (`330.08 req/s`, **`p95 = 28.77 ms`**, `0` errores).
  - `500 VUs`: `16,548/16,548` `200 OK` (`544.04 req/s`, **`p95 = 1,084.38 ms`**, `0` errores).
- **`1 000 VUs` (`EQ-02`) — Sin errores, pero objetivo de latencia no alcanzado:**
  - `15,129/15,129` `200 OK` (`496.22 req/s`, `0` errores técnicos ni de red), pero **`p95 = 4,957.05 ms`** (`> 3 000 ms`).
- **`2 000 VUs` (evaluación adicional de rúbrica) — Reconciliado con [k6-v2-cap-2000vu-rubric.json](./evidencias/k6-v2-cap-2000vu-rubric.json):**
  - Misma ejecución (`2026-11-28T05:12:55Z–05:16:02Z`): **`19,653` solicitudes totales** (`561.51 req/s`), de las cuales **`11,675` fueron `200 OK`** (`333.57 req/s`, `p50 = 253.61 ms`, **`p95 = 13,565.00 ms`**, `p99 = 18,045.93 ms`), **`7,776` errores de red (`status = 0`)** y **`202` respuestas `HTTP 5xx`** (**`40.59%` de fallos**).
  - El orquestador abortó prematuramente a las `05:15:55Z` (~31 s tras iniciar la etapa, no por timeout de `180 s`) y detuvo la API en su bloque `finally`, mientras el contenedor `k6` terminó de escribir el JSON a las `05:16:02Z`. La causa específica de las **`202` respuestas `5xx` es *no determinada*** porque el `stdout` de la API de carga no fue persistido en disco.

### Estado vigente de los demás pilares cerrados
- **Concurrencia (`EQ-05`), Resiliencia (`EQ-06`) y Recuperación (`EQ-09`):** `1/100` reserva sin duplicados (`99` `409`, `0` errores); reserva `HTTP 201` durante caída de SMTP con reintento automático real a los `60.5 s`; `pg_dump` (`238.3 ms`) y `pg_restore` (`581.6 ms`) en `hhrh_restore_check` con cadena de auditoría válida (`143` eventos).
- **Contratos, Arquitectura y Compuertas:** OpenAPI **`54/54` (`100%`)** del alcance entregado (`54/56` = `96.4%` global con `rag` fuera de alcance); `dependency-cruiser` **`0` violaciones** en `identity`, `appointments` y `diagnostics` (con prueba negativa reversible); `build`, `typecheck`, `typecheck:test`, `lint`, `openapi:check`, contratos (`10/10`), unitarias (`274/274`, cobertura `87.76%` sobre `domain/` de 3 módulos) e integración afectada (`42/42` en `hhrh_test` + Redis DB `1`) en código `0`.
- **Frontera del alcance acordado:** **RAG (`specs/007`) e informes externos permanecen fuera del cierre del Sprint 2.** Asimismo, la **certificación WCAG 2.2 AA**, la **disponibilidad mensual (`EQ-03`)** y la **preparación productiva** se registran como limitaciones del entorno local, **no como nuevas condiciones de cierre del Sprint 2**.

> **Propósito de este documento:** Consolidar en un único entregable revisable el contraste entre la rúbrica, la Constitución y las especificaciones SDD frente a la implementación real, las pruebas ejecutadas en entorno aislado, los hallazgos técnicos y el guion de demostración, enlazando las fuentes SDD originales sin duplicarlas ni sustituirlas.

---

## 1. Alcance Entregado, Exclusiones y Fuentes SDD

### Alcance validado en Sprint 2
- **Módulos funcionales implementados y verificados:**
  - `identity` (autenticación con cookies `HttpOnly; SameSite=Strict`, CSRF, RBAC, sesiones, usuarios, representaciones legales con constancia y auditoría inmutable encadenada por hash).
  - `appointments` (especialidades, médicos, programación semanal, bloqueos por fuerza mayor, consulta de disponibilidad con caché Redis, reserva concurrente con candado distribuido + transacción PostgreSQL + Outbox, cancelación y ticket).
  - `diagnostics` (carga de laboratorio e imágenes con binarios en MinIO S3, validación/rechazo/rectificación médica y entrega/visor HTML5 Canvas + descarga segura con URLs pre-firmadas).
  - Frontend SPA (`web_HRH/apps/web`) con rediseño visual integral basado en tokens CSS y primitivas accesibles (Radix UI), más entorno DEMO persistente (`hhrh`).
- **Exclusiones explícitas:**
  - **Módulo RAG (`specs/007-asistente-rag`):** sigue **pendiente** de cierre funcional/productivo (existe infraestructura base y 2 endpoints experimentales sin OpenAPI ni corpus productivo habilitado).
  - **Informes externos:** excluidos del alcance.
  - **No certificación productiva ni WCAG:** este informe **no certifica preparación productiva** ni cumplimiento integral WCAG 2.2 AA; reporta estrictamente lo verificado en entorno local.
  - **Coherencia institucional documentada:** el portal y la Constitución (`v1.1.0`) identifican al **Hospital Regional Docente de Las Mercedes (Chiclayo)**, mientras que el catálogo ampliado de especialidades de demostración referencia fuentes públicas del **Hospital Regional de Ayacucho** (`gob.pe/hrayacucho`). La discrepancia se documenta explícitamente en [diseno-visual-integral-web-2026-11-27.md](../06-metodologia-sdd/decisiones/diseno-visual-integral-web-2026-11-27.md) sin renombrar unilateralmente la aplicación.

### Fuentes SDD enlazadas
- Constitución oficial: [.specify/memory/constitution.md](../../.specify/memory/constitution.md) (`v1.1.0`)
- Escenarios de atributos de calidad (Sprint 1): [08-escenarios-atributos-calidad.md](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md)
- Estilo arquitectónico: [estilo-arquitectonico.md](../02-arquitectura-software/estilo-arquitectonico.md)
- Patrones de diseño: [patrones-de-diseño.md](../03-diseño-de-software/diseño-interno/patrones-de-diseño.md)
- Rediseño visual, StitchMCP, entorno DEMO y fixtures: [diseno-visual-integral-web-2026-11-27.md](../06-metodologia-sdd/decisiones/diseno-visual-integral-web-2026-11-27.md)
- Bitácora de cambios y decisiones: [04-bitacora-de-cambios-y-decisiones.md](../00-contexto-y-aprendizaje/04-bitacora-de-cambios-y-decisiones.md)

---

## 2. Arquitectura Documentada frente a Implementación Real *(Evidencia Histórica — Corrida 1 · `2026-11-27`)*

> **Nota histórica:** Esta sección y la Sección 3 reflejan la línea base auditada el `2026-11-27` **antes** de las correcciones de cierre. Los hallazgos `D-01` (`429` vs. `500`), cobertura OpenAPI de `appointments`/alias `identity`, extensión de `.dependency-cruiser.cjs` y `redis.keys` -> `SCAN` **ya fueron corregidos** en la [Sección 10](#10-cierre-de-hallazgos-de-validación--iteración-2-2026-11-28).

| Dimensión | Documentado en SDD / Constitución | Implementación verificada en código | Brecha o matiz detectado |
| :--- | :--- | :--- | :--- |
| **Estilo arquitectónico** | Monolito modular con workers asíncronos (`NestJS + Fastify`). | 4 módulos en `web_HRH/apps/api/src/modules/` (`identity`, `appointments`, `diagnostics`, `rag`) + `OutboxWorker` (`outbox.worker.ts`) con polling cada `5 s` y `FOR UPDATE SKIP LOCKED`. | `OutboxWorker` corre **in-process** dentro del mismo proceso Node.js de la API (no como contenedor/proceso worker independiente). Válido para monolito modular inicial, pero debe declararse explícitamente. |
| **Clean Architecture y dependencias** | Dominio puro en TS sin imports de framework/ORM; enforcement automático con `dependency-cruiser`. | Inspección estática de `src/modules/*/domain/**/*.ts` confirma **0 imports** de `@nestjs/*`, `drizzle-orm`, `fastify`, `ioredis` o `minio` en los 4 módulos. | `.dependency-cruiser.cjs` solo aplica `domain-is-pure` y `application-does-not-import-infrastructure` al módulo `identity` (no a `appointments`, `diagnostics` ni `rag`); solo `no-circular` es global. |
| **Concurrencia de citas** | Constraint SQL `UNIQUE` parcial + ACID en PostgreSQL 16 + Redlock en Redis 7. | Constraint `uq_appointments_doctor_slot_active` + `AgendaDrizzleUnitOfWork` (`pg_advisory_xact_lock` por médico + lock global `748292` de cadena de auditoría) + `RedisDistributedLockAdapter` (`SET key token PX 5000 NX` + script Lua). | Con una sola instancia Redis 7 se implementa lock atómico `SET NX PX` + Lua (no Redlock multi-nodo). Además, el lock global `748292` serializa escrituras auditadas entre médicos distintos. |
| **Estrategia de caché** | Patrón Decorator `CachedDisponibilidadRepository` envolviendo al repositorio Drizzle (`patrones-de-diseño.md`). | Caché Redis implementada directamente dentro de `ConsultarDisponibilidadUseCase` (`cache:availability:*`, TTL `60 s`) e invalidación en `ReservarCitaUseCase` vía `redis.keys('cache:availability:*')` + `del`. | No existe la clase Decorator `CachedDisponibilidadRepository`; la lógica de caché vive en el caso de uso e inyecta `REDIS` en `application/`. Uso de `KEYS` (O(N)) en lugar de `SCAN` o prefijo versionado. |
| **Contratos OpenAPI** | Contract-First: OpenAPI 3.0 + Zod en `@hhrh/contracts`. | `auth-api.openapi.yaml` (`identity`) y `diagnostics-api.openapi.yaml` (`diagnostics`) validados con `pnpm openapi:check`. | Faltan archivos OpenAPI para `appointments` (`14` endpoints) y `rag` (`2` endpoints), además de 1 alias en `identity`. Cobertura OpenAPI real: **39 / 56 (69.6%)**. |
| **Seguridad y rate-limit** | Cookies `HttpOnly; SameSite=Strict`, CSRF, Helmet, `@fastify/rate-limit` (`300 req/min` por IP en Redis). | Registrados en `security.plugins.ts`. | **Defecto D-01 detectado en k6:** al exceder `300 req/min`, `@fastify/rate-limit` devuelve un objeto plano que `ProblemDetailsFilter` no reconoce como `HttpException`/`AppException` y lo transforma en **`HTTP 500 INTERNAL_ERROR`** en lugar de `HTTP 429 RATE_LIMITED`. |

---

## 3. Matriz de Cumplimiento de la Rúbrica — Línea Base *(Evidencia Histórica — Corrida 1 · `2026-11-27`)*

> **Nota histórica:** Matriz original previa a las correcciones. Para el dictamen vigente por criterio tras el cierre de hallazgos, consultar la [Sección 10.4](#104-dictamen-final-actualizado-por-criterio-de-rúbrica-2026-11-28).

| # | Criterio | Requisito / Escenario SDD | Implementación | Prueba | Evidencia | Resultado | Pendiente |
| :-: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | **Monolito modular con workers** | `estilo-arquitectonico.md`, Regla 10 (Outbox). | 4 módulos (`identity`, `appointments`, `diagnostics`, `rag`) + `OutboxWorker` (`FOR UPDATE SKIP LOCKED`, backoff `[60,300,900,3600,21600] s`). | Unitaria `outbox-worker.spec.ts` (`17/17`) + prueba real de caída SMTP (`EQ-06`). | [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json) | **Cumplido con observación** | Evaluar extracción de `OutboxWorker` a proceso separado si escala el volumen SMTP. |
| 2 | **Enfoque arquitectónico y dependencias** | Constitución Principio II, `EQ-07`, `.dependency-cruiser.cjs`. | Capas `domain/`, `application/`, `infrastructure/`, `presentation/`. `0` imports prohibidos en `domain/` de los 4 módulos. | `pnpm depcruise` (`246` módulos, `1091` deps, `0` violaciones) + inspección estática de `domain/`. | Salida `pnpm depcruise` (`2026-11-27`, exit `0`). | **Parcialmente cumplido** | Extender reglas `domain-is-pure` y `application-does-not-import-infrastructure` en `.dependency-cruiser.cjs` a `appointments`, `diagnostics` y `rag`. |
| 3 | **Especificaciones y criterios de aceptación** | `specs/001`–`007`, Reglas 1–10 de Constitución. | Features `001` a `006` implementadas end-to-end; `007` (RAG) parcial/pendiente. | `pnpm test` (`282` aprobadas), E2E browser y recorrido DEMO persistente. | `specs/001`..`006` + [diseno-visual-integral-web-2026-11-27.md](../06-metodologia-sdd/decisiones/diseno-visual-integral-web-2026-11-27.md). | **Parcialmente cumplido** | Completar `007-asistente-rag` y aprobar formalmente metas cuantitativas pendientes de `EQ-01`..`EQ-09`. |
| 4 | **Endpoints REST y cobertura OpenAPI** | Constitución Principio III (*Contract-First*). | `16` controladores, `56` endpoints REST. OpenAPI cubre `13/13` en `diagnostics` y `26/27` en `identity`. | `pnpm openapi:check` (exit `0`) + auditoría automatizada [audit-openapi.mjs](./scripts/audit-openapi.mjs). | [openapi-audit.json](./evidencias/openapi-audit.json) (`39/56 = 69.6%`). | **Parcialmente cumplido** | Generar `appointments-api.openapi.yaml` (`14` ops), documentar alias `POST /users/:id/revoke-sessions` y `rag` (`2` ops). |
| 5 | **PostgreSQL y estrategia de caché** | Constitución Principio V, `patrones-de-diseño.md`, `EQ-01`, `EQ-05`. | PostgreSQL 16 (`pgvector`), índices B-tree + `uq_appointments_doctor_slot_active`; caché Redis `EX 60` + invalidación al reservar. | `EXPLAIN (ANALYZE, BUFFERS)` (3 consultas), frío vs. caliente (`20`+`20`), TTL, invalidación y `EQ-05` (`100` VUs). | [sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json), [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json). | **Cumplido con observaciones** | Corregir patrón N+1 en `ConsultarDisponibilidadUseCase`, sustituir `redis.keys()` por `SCAN`/versión y alinear patrón Decorator con doc. |
| 6 | **SOLID y patrones aplicados** | `patrones-de-diseño.md`, `principios-de-diseño.md`. | **Repository** (`CitaDrizzleRepository`, `HorarioDrizzleRepository`), **Adapter** (`MinioStorageAdapter`, `RedisDistributedLockAdapter`, `OutboxNotificador`), **Unit of Work** (`AgendaDrizzleUnitOfWork`), **Outbox** (`OutboxWorker`). | Revisión de código + pruebas unitarias con puertos/dobles inyectables (`36` archivos). | Código fuente en `web_HRH/apps/api/src/modules/`. | **Cumplido con observación** | `CachedDisponibilidadRepository` (Decorator) y `Strategy` documentados no están materializados como clases separadas en código. |
| 7 | **Pruebas automatizadas y cobertura** | Constitución Compuerta 4 (`>=80%` dominio); rúbrica menciona Jest. | Vitest `2.1.9` + `@vitest/coverage-v8` + Playwright/Axe. Cobertura configurada exclusivamente sobre `domain/` de 3 módulos. | `pnpm test` (`282` ok, `111` integr. omitidas sin flag), `pnpm test:coverage` (`272/272`, `87.76%` líneas). | Salidas de `2026-11-27` (Sección 6). | **Parcialmente cumplido** | Confirmar aceptación docente de Vitest frente a Jest; ampliar cobertura reportada a `application/`/`web`; verificar CI en GitHub remoto. |
| 8 | **Escenarios de atributos de calidad (Sprint 1)** | `EQ-01` a `EQ-09` en `08-escenarios-atributos-calidad.md`. | `EQ-04`, `EQ-05`, `EQ-06`, `EQ-07` verificados; `EQ-01`/`EQ-02` afectados por defecto `D-01` y saturación local; `EQ-03` no medible en prueba breve; `EQ-08` verificado sin certificación WCAG; `EQ-09` medido localmente sin RPO/RTO aprobados. | k6 progresivo + k6 `EQ-05` + caída SMTP `EQ-06` + `pg_dump`/`pg_restore` `EQ-09` + pruebas previas de seguridad/accesibilidad. | [sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json), [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json). | **Parcialmente cumplido** | Corregir `D-01` (`429` vs `500`), optimizar N+1/pool PG para `>=500 VUs`, aprobar metas `EQ-01/02/03/09` y habilitar monitoreo continuo (`EQ-03`). |

---

## 4. Plan de Medición, Aislamiento y Entorno Reproducible

### Distinción entre metas aprobadas y propuestas por validar
- En [08-escenarios-atributos-calidad.md](../01-analisis-de-sistema/08-escenarios-atributos-calidad.md), las medidas cuantitativas de `EQ-01` (`200 VUs`, `p95 <= 3 s`, `< 1%` error), `EQ-02` (`100 → 500 → 1 000 VUs`, `p95 <= 3 s`, `< 1%` error), `EQ-03` (`99%` mensual) y `EQ-09` (RPO/RTO) figuran explícitamente como **«Propuesta por validar» / «Pendiente de aprobación»**.
- La rúbrica propone escalar progresivamente hasta **2 000 usuarios virtuales**. Esta etapa (`2 000 VUs`) se ejecutó como **evaluación adicional de estrés**, sin modificar silenciosamente el escenario original del Sprint 1 (`1 000 VUs`).
- Condición de parada definida antes de ejecutar: detener escalamiento si los errores de red/socket (`status === 0`) superan el `50%` o el contenedor/API colapsa. **No se desactivó el rate-limiting ni se relajaron controles de seguridad.**

### Equipo, versiones y aislamiento estricto
- **Hardware y SO local:** Windows 10 Pro (`10.0.19045`), Intel Core i5-13400F (`10` núcleos / `16` hilos), `31.84 GB` RAM.
- **Software:** Node.js `v22.18.0`, `pnpm 11.9.0`, Docker `29.5.3`, `grafana/k6:latest` (contenedor), PostgreSQL 16 (`pgvector/pgvector:pg16`), Redis 7 (`redis:7-alpine`), MinIO (`RELEASE.2025-10-15T17-29-55Z`), MailHog (`v1.0.1`).
- **Aislamiento de entornos (cero interferencia con DEMO y suites):**
  - `hhrh` + Redis DB `0` + puerto `3000`: **entorno DEMO persistente** (intacto; verificación posterior confirma `15` usuarios `9000*` y `0` usuarios `8800*`).
  - `hhrh_test` + Redis DB `1`: **entorno exclusivo de pruebas automatizadas**.
  - `hhrh_load` + Redis DB `2` + bucket `hhrh-load` + puerto `3010` (`node dist/main.js`): **entorno aislado de carga y validación Sprint 2** con `23` cuentas sintéticas (`88000001`–`03`, `88000101`–`120`), provisionadas con [provision-load-env.mjs](./scripts/provision-load-env.mjs).
  - `hhrh_restore_check`: **base nueva aislada** para validar `pg_restore` (`EQ-09`).
- **Límite del entorno local:** Generador `k6` (Docker), API compilada (`node dist/main.js`), PostgreSQL y Redis comparten el mismo host Windows/WSL2 y una única IP origen para el rate-limiter; por ello, las mediciones a `1 000–2 000 VUs` reflejan contención combinada de host, red loopback Docker y API.

---

## 5. Resultados Medidos y Análisis Técnico *(Evidencia Histórica — Corrida 1 · `2026-11-27`)*

> **Nota histórica:** La subsección `5.1` corresponde a la corrida inicial previa a corregir `D-01` (`HTTP 500` tras 300 reqs) y previa a separar las pruebas de Protección y Capacidad; las subsecciones `5.2` (`EQ-05`), `5.3` (planes SQL) y `5.4` (`EQ-06`/`EQ-09`) siguen vigentes y se complementan con la comparación antes/después en la [Sección 10.2](#102-metodología-de-carga-separada-y-comparación-antes--después-hhrh_load-redis-db-2).

### 5.1 Pruebas de carga progresivas con `k6` (`50 → 200 → 500 → 1 000 → 2 000 VUs`)
- **Script:** [k6-load-progressive.js](./scripts/k6-load-progressive.js) y orquestador [run-sprint2-benchmarks.mjs](./scripts/run-sprint2-benchmarks.mjs).
- **Mezcla de carga:** `70%` `GET /api/v1/availability` + `30%` `GET /api/v1/appointments`, pausa `0.5 s` por iteración, rampa `5 s` + meseta `20 s` + descenso `5 s`.
- **Evidencias JSON:** [sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json) y resúmenes por etapa (`evidencias/k6-stage-*.json`).

| Etapa (`VUs`, meseta) | Reqs totales | RPS (`req/s`) | Latencia global `p50 / p95 / p99` (ms) | Latencia `200 OK` `p50 / p95 / p99` (ms) | `200 OK` | `429` | `5xx` (por `D-01`) | Errores red (`0`) | Conex. PG (`hhrh_load`) |
| :--- | ---: | ---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: |
| `50 VUs` (`20 s`) | 2,550 | 83.75 | 4.05 / 12.43 / 33.72 | 10.94 / 52.52 / 172.36 | 300 | 0 | 2,250 | 0 | 4 |
| `200 VUs` (`EQ-01`, `20 s`) | 10,077 | 332.21 | 4.92 / 8.53 / 62.68 | 27.39 / **1,119.47** / 1,144.88 | 300 | 0 | 9,777 | 0 | 2 |
| `500 VUs` (`20 s`) | 23,085 | 758.70 | 10.03 / 116.69 / 2,770.86 | 3,211.35 / **3,867.86** / 3,962.05 | 300 | 0 | 22,785 | 0 | 21 |
| `1 000 VUs` (`EQ-02`, `20 s`) | 41,619 | 1,370.07 | 76.56 / 228.29 / 593.05 | 3,611.94 / **4,493.04** / 4,650.15 | 300 | 0 | 41,319 | 0 | 21 |
| `2 000 VUs` (Rúbrica, `20 s`) | 51,543 | 1,689.58 | 392.92 / 660.77 / 1,645.84 | 21,766.76 / **22,959.43** / 23,341.35 | 300 | 0 | 50,622 | 621 | 21 |

**Hallazgos clave de carga (distinguiendo VUs de RPS y controles de seguridad de fallos técnicos):**
1. **Defecto D-01 (`@fastify/rate-limit` -> `HTTP 500`):** En todas las etapas exactamente **300 solicitudes** obtuvieron `HTTP 200` (el tope `max: 300` por minuto por IP en `security.plugins.ts`), y a partir de la solicitud `301` la API devolvió **`HTTP 500`** en lugar de `HTTP 429`.
   - **Causa raíz verificada en código:** `errorResponseBuilder` en `web_HRH/apps/api/src/shared/http/security.plugins.ts` (líneas `79–85`) retorna un objeto plano `{ status: 429, code: 'RATE_LIMITED', ... }` sin instancia `AppException`/`HttpException`. `ProblemDetailsFilter` (`problem-details.filter.ts`, líneas `79–93`) captura excepciones no reconocidas como `500 INTERNAL_ERROR` y las registra como `Error no controlado`.
   - **Impacto:** Cualquier cliente que alcance el rate-limit recibe `500` (inflando falsamente la tasa de errores técnicos y ensuciando logs/alertas) en lugar de `429 Too Many Requests`.
   - **Corrección propuesta (no aplicada en este encargo):** Construir/lanzar `AppException(ERRORES.RATE_LIMITED, HttpStatus.TOO_MANY_REQUESTS, ...)` o reconocer explícitamente objetos con `status === 429 || statusCode === 429` dentro de `ProblemDetailsFilter`.
2. **Comportamiento real bajo `200 OK`:** A `200 VUs` (`EQ-01`), las respuestas válidas `200 OK` mantuvieron `p95 = 1,119.47 ms` (`< 3 000 ms`). A partir de `500 VUs`, las conexiones activas en PostgreSQL alcanzaron `21` (saturación del pool por defecto) y el `p95` de las respuestas `200 OK` superó el umbral propuesto (`3,867.86 ms` a `500 VUs`, `4,493.04 ms` a `1 000 VUs` y `22,959.43 ms` a `2 000 VUs`), registrándose `621` cortes de socket (`netErr`) a `2 000 VUs` por contención del host local (generador + API + BD en la misma máquina).
3. **Conclusión sobre `EQ-01` / `EQ-02`:** No se pueden marcar como plenamente aprobados mientras exista el defecto `D-01` (`500` en rate-limit) y mientras `p95` en `200 OK` exceda `3 s` desde `500 VUs`.

### 5.2 Prueba de concurrencia controlada `EQ-05` (`100` VUs simultáneos -> mismo cupo)
- **Script:** [k6-concurrency-eq05.js](./scripts/k6-concurrency-eq05.js) (`20` pacientes sintéticos distintos autenticados, `100` solicitudes simultáneas `POST /api/v1/appointments` sobre el mismo médico y horario `2026-11-30T13:40:00.000Z`).
- **Resultado medido ([sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json)):**
  - **`HTTP 201 Created`:** **`1`** (exactamente una reserva confirmada).
  - **`HTTP 409 Conflict` (esperado):** **`99`** (rechazo coherente por colisión de candado Redis o verificación transaccional).
  - **`HTTP 429` / `5xx` / errores técnicos:** **`0`**.
  - **Latencia:** `p50 = 241.34 ms`, `p95 = 250.77 ms`, `p99 = 251.95 ms`.
  - **Verificación en PostgreSQL (`hhrh_load`):** `SELECT count(*) FROM appointments WHERE doctor_id=... AND date_time=... AND status NOT IN ('CANCELADA','CANCELADA_HOSPITAL')` = **`1`** (cero duplicados).

### 5.3 Análisis de PostgreSQL y estrategia de caché Redis
- **Planes `EXPLAIN (ANALYZE, BUFFERS)` en `hhrh_load` ([sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json)):**
  - `findSchedules_by_specialty`: `Index Scan` en `ix_doctors_specialty`, `ix_doctor_schedules_doctor_day` y `specialties_pkey` (`Execution Time: 0.111 ms`, `shared hit=19`).
  - `findOccupiedSlots_by_doctor_range`: **`Index Only Scan`** usando el índice único parcial `uq_appointments_doctor_slot_active` (`Execution Time: 0.033 ms`, `shared hit=2`).
  - `listAppointments_by_patient`: **`Index Scan Backward`** usando `ix_appointments_patient_time` (`Execution Time: 0.025 ms`, `shared hit=3`).
- **Disponibilidad con caché vacía vs. caliente (`20` iteraciones frías con `DEL` vs. `20` calientes, mismo endpoint y proceso):**
  - **Caché fría (miss):** `min = 61.63 ms`, `avg = 68.57 ms`, **`p50 = 68.57 ms`**, `p95 = 79.95 ms`.
  - **Caché caliente (hit):** `min = 3.81 ms`, `avg = 4.93 ms`, **`p50 = 5.13 ms`**, `p95 = 5.95 ms` (~**13.4×** menor mediana).
  - **TTL e invalidación verificados:** `TTL = 60 s` (`EX 60`); al reservar un cupo (`HTTP 201`), la clave `cache:availability:*` pasó de `EXISTS = 1` a **`EXISTS = 0`** (`invalidated: true` en [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json)).
- **Control de variables (por qué fría tarda `68.57 ms` si SQL tarda `< 0.2 ms`):** La mejora no se debe solo a evitar disco en PostgreSQL; `ConsultarDisponibilidadUseCase` ejecuta `findOccupiedSlots` + `findActiveScheduleBlocks` **por cada fila de horario** (patrón N+1 en bucle) y calcula los cupos en zona `America/Lima` usando `Intl.DateTimeFormat` para cada día del rango. El caché caliente evita tanto las consultas N+1 como el cómputo repetitivo en Node.js.
- **Separación de responsabilidades:**
  - **PostgreSQL** garantiza la **integridad definitiva** mediante el índice único parcial `uq_appointments_doctor_slot_active`, llaves foráneas `RESTRICT` y transacciones ACID serializadas con `pg_advisory_xact_lock`.
  - **Redis** cumple funciones de **aceleración y contención temprana**: caché temporal (`60 s`) de disponibilidad, candado distribuido rápido (`SET NX PX 5000` + Lua) que rechaza colisiones antes de saturar PostgreSQL, y estado del rate-limiter.

### 5.4 Resiliencia (`EQ-06`) y Recuperación desde Respaldo (`EQ-09`)
- **Script:** [test-resilience-and-recovery.mjs](./scripts/test-resilience-and-recovery.mjs) y [verify-restore-and-demo.mjs](./scripts/verify-restore-and-demo.mjs).
- **Evidencia:** [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json).
- **`EQ-06` (Caída de SMTP sin pérdida de reserva + reintento real):**
  1. Se detuvo `hhrh-mailhog` (`docker stop hhrh-mailhog`).
  2. `POST /api/v1/appointments` respondió **`HTTP 201`** (`CIT-2026-000004`) en **`36.08 ms`**, persistiendo la cita y el evento `APPOINTMENT_CONFIRMED` en `outbox` en la misma transacción.
  3. Tras el primer intento fallido del `OutboxWorker`, `outbox` registró `status='PENDING'`, `attempts=1`, `last_error='connect ECONNREFUSED ::1:1025'` y `next_attempt_at` con backoff real de `60 s`.
  4. Al reiniciar `hhrh-mailhog`, el `OutboxWorker` reintentó **automáticamente** a los **`60.5 s`**, pasando el evento a `status='SENT'`, `attempts=2`, `last_error=NULL`, y se verificó la llegada del correo de `CIT-2026-000004` en la API de MailHog (`eq06MailHogConfirmedForCIT2026000004: true`).
- **`EQ-09` (Respaldo `pg_dump` -> restauración en base nueva `hhrh_restore_check`):**
  - `pg_dump -Fc -d hhrh_load`: **`238.3 ms`**, tamaño `121,086 bytes` ([hhrh_load_backup.dump](./evidencias/hhrh_load_backup.dump), `SHA-256: bb4a30851da273ad...`).
  - `pg_restore` en `hhrh_restore_check`: **`581.6 ms`** (tiempo de recuperación medido localmente sobre volumen de prueba).
  - **Integridad verificada:** conteo íntegro en todas las tablas (`users=24`, `roles=9`, `patients=20`, `specialties=3`, `doctors=3`, `doctor_schedules=15`, `appointments=4`, `outbox=27`, `audit_events=143`) y verificación criptográfica `pnpm --filter @hhrh/api audit:verify-chain` -> **`Cadena de auditoría válida (143 eventos).`**
  - **Consistencia MinIO y límites de interpretación:**
    - Los archivos binarios (PDFs y radiografías) residen en MinIO S3 (no en `pg_dump`); en el entorno DEMO `hhrh` se verificó previamente coincidencia exacta de SHA-256 al descargar `DEMO-CXR-01..03` desde MinIO. Una estrategia productiva completa de `EQ-09` requiere respaldo coordinado de buckets MinIO (`mc mirror` / snapshots).
    - El tiempo medido (`581.6 ms`) corresponde a un simulacro local pequeño y **no sustituye** la aprobación formal de objetivos institucionales RPO/RTO. Igualmente, estas pruebas breves **no demuestran** la disponibilidad mensual del `99%` propuesta en `EQ-03`.

---

## 6. Pruebas Automatizadas, Cobertura, OpenAPI, Seguridad, Accesibilidad y CI

### 6.1 Justificación de Vitest frente a Jest
El proyecto conserva **Vitest `2.1.9`** (con `@vitest/coverage-v8`) en todo el monorepo `web_HRH` por compatibilidad nativa con **Vite 6**, ESM/TypeScript estricto y velocidad de compilación/ejecución compartida entre `apps/api`, `packages/contracts` y `apps/web`. **Se reconoce expresamente que la rúbrica menciona Jest y no se afirma que la docente haya aprobado aún esta equivalencia**; la adopción de Vitest queda expuesta aquí para evaluación y conformidad docente.

### 6.2 Compuertas y pruebas ejecutadas (`2026-11-27`)

| Comando (en `web_HRH/`) | Código salida | Resultado exacto | Alcance / Notas |
| :--- | :---: | :--- | :--- |
| `pnpm lint` | `0` | 0 errores, 0 advertencias | Monorepo completo (incluye `jsx-a11y` y `@typescript-eslint/no-explicit-any`). |
| `pnpm typecheck` | `0` | `@hhrh/contracts`, `@hhrh/api`, `@hhrh/web` OK | TypeScript strict sin `any`. |
| `pnpm depcruise` | `0` | `0` violaciones (`246` módulos, `1091` deps) | Nota: reglas `domain-is-pure` solo cubren `identity` actualmente. |
| `pnpm openapi:check` | `0` | `openapi:check OK` | Valida `auth-api.openapi.yaml` y `diagnostics-api.openapi.yaml`. |
| `pnpm test` | `0` | **38** archivos aprobados, **16** omitidos; **282** tests aprobados, **111** omitidos, **0** fallidos (`9.33 s`) | Ejecuta unitarias (`api` + `contracts`); los 16 archivos de integración requieren `INTEGRATION_TESTS=1` sobre `hhrh_test`. |
| `pnpm test:coverage` | `0` | **36/36** archivos, **272/272** tests aprobados (`8.93 s`); **Stmts `87.76%` · Branch `86.02%` · Funcs `81.46%` · Lines `87.76%`** | **Alcance exacto (`vitest.config.ts`):** únicamente `src/modules/{identity,appointments,diagnostics}/domain/**/*.ts`. **No** representa cobertura total de la aplicación (excluye `application/`, `infrastructure/`, `presentation/`, `rag` y `apps/web`). |

- **Pruebas E2E/integración previas registradas en SDD (no re-ejecutadas en este turno para preservar foco en carga/resiliencia):** `diagnostics-browser-e2e.spec.ts` (incluye Axe WCAG), `admin-browser-e2e.spec.ts`, `auth-password-reset.spec.ts`, y revisión responsive por rol (`360–1440 px`, zoom `200%`, teclado y foco) documentadas en [diseno-visual-integral-web-2026-11-27.md](../06-metodologia-sdd/decisiones/diseno-visual-integral-web-2026-11-27.md).
- **Seguridad y accesibilidad:** Cookies `HttpOnly`, CSRF, aislamiento entre pacientes (`HTTP 403 FORBIDDEN_SCOPE` verificado) y cadena de auditoría verificada (`audit:verify-chain`); accesibilidad comprobada con Axe en flujos críticos y revisión de teclado/viewport, **sin declarar certificación WCAG 2.2 AA** (queda pendiente auditoría manual con lector de pantalla y verificación dinámica de `prefers-reduced-motion`).
- **GitHub Actions (`.github/workflows/ci.yml`):** Archivo configurado con 2 jobs (`quality` y `e2e`). Al no existir ejecución remota comprobable y respetando la restricción de no hacer `push`, su estado oficial es: **«configurado, no verificado en GitHub»**.

### 6.3 Contraste de endpoints REST vs. OpenAPI ([openapi-audit.json](./evidencias/openapi-audit.json))
- **Implementados:** `56` endpoints en `16` controladores.
- **Documentados en OpenAPI (`packages/contracts/openapi/`):** `39` (`69.6%`):
  - `diagnostics`: **13 / 13 (`100%`)**
  - `identity`: **26 / 27 (`96.3%`)** — falta alias `POST /api/v1/users/:id/revoke-sessions`
  - `appointments`: **0 / 14 (`0%`)** — faltan todos los endpoints de disponibilidad, citas, especialidades, médicos y horarios
  - `rag`: **0 / 2 (`0%`)** — `POST /api/v1/rag/query`, `GET /api/v1/rag/citas`

---

## 7. Guion de Demostración End-to-End (Entorno DEMO `hhrh`)

El entorno DEMO persistente (`hhrh` + Redis DB `0` + MinIO + API en `http://localhost:3000` + Web en `http://localhost:5173`) está completamente aislado de `hhrh_load` (`0` usuarios sintéticos `8800*` en `hhrh`; `15` cuentas DEMO `9000*`, `14` especialidades, `8` médicos, `5` citas, `10` resultados diagnósticos, `5` placas, `1` representación activa y `231` eventos de auditoría).

> **Credenciales:** almacenadas exclusivamente en el archivo local excluido de Git `web_HRH/.env.demo.local` (`git check-ignore -v` -> `.gitignore:17:.env.*`). **Nunca se publican contraseñas en este informe.**

| Paso | Flujo | Rol / Cuenta DEMO (DNI) | Ruta web | Resultado esperado |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Reserva multi-especialidad** | Paciente Titular (`90000003`) | `/app/appointments/book` -> `/app/appointments` | Filtra entre especialidades (`Cardiologia DEMO`, `Medicina Interna`, `Pediatría`, `Ginecología`, `Oftalmología`, etc.), selecciona horario simulado y confirma reserva (`HTTP 201` + correo en MailHog). |
| 2 | **Carga clínica** | Personal Laboratorio (`90000005`) / Imágenes (`90000006`) | `/app/diagnostics/laboratory` y `/app/diagnostics/imaging` | Sube informe PDF (y placa opcional) a MinIO S3; muestra estado `PENDIENTE_VALIDACION` y permite rectificar el caso `DEMO-LAB-E` (`RECHAZADO`). |
| 3 | **Revisión médica** | Médico Validador (`90000007`) | `/app/diagnostics/validation` | Visualiza en bandeja pendiente `DEMO-LAB-D`, `DEMO-LAB-F` (v3) y `DEMO-CXR-04` (radiografía auténtica de tórax CC BY 4.0 + ficha académica en `RadiologySplitView`). |
| 4 | **Aprobación y firma** | Médico Validador (`90000007`) | `/app/diagnostics/validation` | Aprueba `DEMO-CXR-04` (o `DEMO-LAB-D`); cambia a `VALIDADO`, registra firma facultativa en auditoría y encola notificación `DIAGNOSTIC_RESULT_PUBLISHED`. |
| 5 | **Visualización y descarga** | Paciente Titular (`90000003`) y Representante (`90000004`) | `/app/results` | Paciente abre `DEMO-CXR-01..03` en visor `<canvas>` y descarga PDF/placa desde MinIO (SHA-256 íntegro). Representante consulta `DEMO-LAB-DEP` de su representado (`90000009`), mientras `90000003` recibe `403` si intenta acceder a un tercero. |
| 6 | **Auditoría forense** | Auditor (`90000008`) o Admin (`00000000`) | `/app/audit` | Lista trazas inmutables de reserva, carga, validación y descarga con `usuario_id`, timestamp UTC e `ip_origen`. |

---

## 8. Evidencias y Scripts Reproducibles Generados

- [audit-openapi.mjs](./scripts/audit-openapi.mjs) -> [openapi-audit.json](./evidencias/openapi-audit.json)
- [provision-load-env.mjs](./scripts/provision-load-env.mjs) -> [load-fixtures.json](./evidencias/load-fixtures.json)
- [k6-load-progressive.js](./scripts/k6-load-progressive.js), [k6-concurrency-eq05.js](./scripts/k6-concurrency-eq05.js), [run-sprint2-benchmarks.mjs](./scripts/run-sprint2-benchmarks.mjs) -> [sprint2-benchmarks.json](./evidencias/sprint2-benchmarks.json) y `evidencias/k6-*.json`
- [test-resilience-and-recovery.mjs](./scripts/test-resilience-and-recovery.mjs), [verify-restore-and-demo.mjs](./scripts/verify-restore-and-demo.mjs) -> [sprint2-resilience-recovery.json](./evidencias/sprint2-resilience-recovery.json) y [hhrh_load_backup.dump](./evidencias/hhrh_load_backup.dump)

---

## 9. Pendientes y Conclusión Inicial *(Evidencia Histórica — Corrida 1 · `2026-11-27`)*

> **Nota histórica:** Los impedimentos `1` (`D-01`), `2` (N+1 y `500 VUs`), `3` (brecha OpenAPI del alcance entregado) y `4` (`.dependency-cruiser.cjs`) de esta sección **fueron resueltos** en la Iteración 2 (`2026-11-28`). Consultar la [Sección 10.4](#104-dictamen-final-actualizado-por-criterio-de-rúbrica-2026-11-28) para el estado y limitaciones vigentes.

### Conclusión: **Parcialmente demostrado**

El núcleo transaccional, de concurrencia (`EQ-05`), resiliencia Outbox (`EQ-06`), caché Redis (`13.4×` mejora con invalidación verificada), respaldo/restauración relacional (`EQ-09`) y flujo funcional completo en entorno DEMO están **demostrados con evidencia reproducible**. Sin embargo, el Sprint 2 queda **parcialmente demostrado** y **no puede certificarse aún como acreditado al 100%** debido a los siguientes impedimentos concretos:

1. **Defecto D-01 en rate-limiting (`HTTP 500` en lugar de `HTTP 429`):** `ProblemDetailsFilter` convierte los rechazos de `@fastify/rate-limit` (`>300 req/min` por IP) en errores internos `500`, invalidando el criterio `< 1%` de errores técnicos en pruebas de carga (`EQ-01`/`EQ-02`).
2. **Latencia `p95 > 3 s` desde `500 VUs` en respuestas `200 OK`:** En entorno local, el patrón N+1 de `ConsultarDisponibilidadUseCase` (en miss), el cómputo horario repetitivo y la saturación del pool de conexiones PostgreSQL (`21` conexiones) elevan el `p95` de `200 OK` a `3.87 s` (`500 VUs`), `4.49 s` (`1 000 VUs`) y `22.96 s` (`2 000 VUs`, con `621` errores de red).
3. **Brecha documental OpenAPI (`30.4%` sin especificar):** Faltan `14` endpoints de `appointments`, `2` de `rag` y `1` alias de `identity` en `packages/contracts/openapi/`.
4. **Cobertura parcial de reglas arquitectónicas y de código:** `.dependency-cruiser.cjs` solo valida `domain-is-pure` en `identity` (no en `appointments`/`diagnostics`/`rag`), y `pnpm test:coverage` solo mide `domain/` de 3 módulos (excluyendo `application/`, `infrastructure/` y `apps/web`).
5. **Validaciones pendientes de gobernanza y operación:** Confirmación docente de **Vitest** frente a Jest; ejecución remota de **GitHub Actions** (actualmente «configurado, no verificado en GitHub»); aprobación formal de metas cuantitativas de `EQ-01`, `EQ-02`, `EQ-03` (monitoreo mensual) y `EQ-09` (RPO/RTO + respaldo coordinado de MinIO); resolución de la discrepancia institucional (Hospital Las Mercedes vs. catálogo HRA); y cierre del módulo **RAG** (`specs/007`).


---

## 10. Cierre de Hallazgos de Validación — Iteración 2 (`2026-11-28`)

> **Conservación de evidencia histórica:** Las secciones 1–9 conservan intactos los resultados de la primera corrida (`2026-11-27`). Esta sección documenta las correcciones puntuales autorizadas, la nueva metodología de carga separada (Protección vs. Capacidad), la comparación antes/después bajo condiciones comparables y el dictamen final por criterio.

### 10.1 Correcciones Puntuales Aplicadas
1. **Cierre del Defecto `D-01` (`@fastify/rate-limit` -> `HTTP 429` RFC 7807):**
   - `web_HRH/apps/api/src/shared/http/security.plugins.ts`: `errorResponseBuilder` retorna `AppException(ERRORES.RATE_LIMITED, 429, ...)` con `statusCode: 429` y cabeceras `x-ratelimit-limit`, `x-ratelimit-remaining`, `x-ratelimit-reset`, `retry-after`.
   - `web_HRH/apps/api/src/shared/http/problem-details.filter.ts`: reconoce explícitamente `AppException` y errores Fastify con `statusCode === 429` y código `RATE_LIMITED`/`FST_ERR_RATE_LIMIT` (sin convertir otros errores en `429`).
   - `web_HRH/apps/api/src/shared/config/env.schema.ts` y `main.ts`: `RATE_LIMIT_MAX` con valor por defecto `300` (prohibido superar `300` en `NODE_ENV=production`; usado exclusivamente en entorno aislado `hhrh_load` para separar pruebas de protección y capacidad).
   - **Regresión añadida:** `web_HRH/apps/api/test/unit/presentation/rate-limit-429.spec.ts` (`2/2` aprobadas: verifica `200 → 429` RFC 7807 + cabeceras + recuperación tras expirar ventana, y confirma que un `Error` inesperado sigue devolviendo `HTTP 500 INTERNAL_ERROR`).
2. **Cierre de Cobertura OpenAPI del Alcance Entregado (`54/54` = `100%`):**
   - Se creó el contrato canónico `specs/002-reserva-citas/contracts/appointments-api.openapi.yaml` (`14` operaciones reales con esquemas, roles, cookies/CSRF y errores RFC 7807).
   - Se documentó el alias `POST /users/{userId}/revoke-sessions` en `specs/001-autenticacion-y-rbac/contracts/auth-api.openapi.yaml`.
   - Se sincronizó `web_HRH/packages/contracts/scripts/generate-openapi.ts` (`pnpm openapi:generate` + `pnpm openapi:check` = `OK`).
   - **Auditoría actualizada ([openapi-audit.json](./evidencias/openapi-audit.json)):**
     - **Alcance entregado (`identity` `27/27` + `appointments` `14/14` + `diagnostics` `13/13`):** **`54 / 54` (`100.0%`)**.
     - **Inventario global (incluyendo `rag` pendiente `0/2`):** **`54 / 56` (`96.4%`)**.
3. **Ampliación y Verificación de Reglas Arquitectónicas (`.dependency-cruiser.cjs`):**
   - Se extendieron `domain-is-pure` y `application-does-not-import-infrastructure` a `identity`, `appointments` y `diagnostics`.
   - **Violación real detectada y corregida:** `ObtenerTicketCitaUseCase` importaba `patients` desde `identity/infrastructure/persistence/schema.ts`; se refactorizó para inyectar `PACIENTE_PORT` (`PacientePort`) respetando Clean Architecture.
   - **Verificación negativa controlada (reversible):** se inyectó un archivo temporal en `appointments/domain/` importando `@nestjs/common`; `pnpm depcruise` lo bloqueó con `error domain-is-pure` (código de salida `2`). Tras eliminarlo, `pnpm depcruise` finalizó con **`0` violaciones (`246` módulos, `1,092` dependencias)**.
4. **Optimización Quirúrgica Basada en Medición (`ConsultarDisponibilidadUseCase` + `SCAN`):**
   - Se eliminó el patrón N+1 en `ConsultarDisponibilidadUseCase` (deduplicando `findOccupiedSlots` y `findActiveScheduleBlocks` por `doctorId` único con `Promise.all`, reduciendo de `10` a `2` consultas por médico con 5 turnos semanales).
   - Se reemplazó `redis.keys('cache:availability:*')` por `redis.scan(...)` no bloqueante en `ReservarCitaUseCase` y `CancelarCitaUseCase`, preservando la invalidación inmediata.

---

### 10.2 Metodología de Carga Separada y Comparación Antes / Después (`hhrh_load`, Redis DB `2`)

**Evidencia:** [sprint2-v2-load-validation.json](./evidencias/sprint2-v2-load-validation.json) y `evidencias/k6-v2-*.json`.

#### A. Prueba de Protección (`RATE_LIMIT_MAX=300` por defecto, configuración normal intacta)
- **Script:** [k6-protection-429.js](./scripts/k6-protection-429.js) (`50 VUs`, `12 s` meseta).
- **Resultado:** `3,607` solicitudes (`211.62 req/s`), **`300` `200 OK`**, **`3,307` `HTTP 429`** (**`3,307/3,307` válidos RFC 7807 con `Retry-After` y código `RATE_LIMITED`**), **`0` otros `4xx`**, **`0` `5xx`**, **`0` errores de red**, latencia `p50 = 3.98 ms / p95 = 12.61 ms / p99 = 24.87 ms`.
- **Antes vs. Después:** Antes (`2026-11-27`) devolvía `2,250` errores `500` y `0` `429`; después (`2026-11-28`) devuelve **`3,307` `429` válidos y `0` `5xx`**.

#### B. Prueba de Capacidad (exclusivo entorno aislado `hhrh_load`: `RATE_LIMIT_MAX=100000`, `20` identidades sintéticas, `3` especialidades)
- **Diseño y transparencia:** No se falsificó `X-Forwarded-For` ni se alteró DEMO (`hhrh`, puerto `3000`) ni producción (`env.schema.ts` prohíbe `RATE_LIMIT_MAX > 300` en `production`). Este ajuste permite aislar y medir la capacidad real de API + PostgreSQL + Redis sin el cuello artificial de una sola IP loopback Docker; **no** sustituye una prueba distribuida desde múltiples IPs reales.
- **Caché fría vs. caliente comparable (`20` + `20` iteraciones en `GET /availability`):**
  - Antes del fix N+1: fría `p50 = 68.57 ms / p95 = 79.95 ms`; caliente `p50 = 5.13 ms`.
  - Después del fix N+1: fría **`p50 = 59.05 ms / p95 = 65.93 ms / min = 24.97 ms`** (`-14%` mediana, `-18%` `p95`, `-59%` mínimo); caliente **`p50 = 3.61 ms`**.

| Etapa (`VUs`, `20 s`) | `200 OK` / Total | RPS exitoso / total | `429` | `409` | `4xx` / `5xx` / Red | Latencia `200 OK` `p50 / p95 / p99` (ms) | Conex. PG | Estado frente a meta (`p95 <= 3 s`, `<1%` err) |
| :--- | ---: | :---: | :-: | :-: | :---: | :---: | :-: | :--- |
| `50 VUs` | 2,529 / 2,529 | 83.60 / 83.60 | 0 | 0 | 0 / 0 / 0 | 8.42 / **19.84** / 32.21 | 7 | **Objetivo alcanzado** (`100%` ok) |
| `200 VUs` (`EQ-01`) | 10,044 / 10,044 | 330.08 / 330.08 | 0 | 0 | 0 / 0 / 0 | 12.17 / **28.77** / 68.64 | 19 | **Objetivo alcanzado** (`EQ-01` cumplido: `p95 = 28.77 ms`, `0%` err) |
| `500 VUs` | 16,548 / 16,548 | 544.04 / 544.04 | 0 | 0 | 0 / 0 / 0 | 46.05 / **1,084.38** / 1,369.65 | 21 | **Objetivo alcanzado** (antes `p95 = 3,867.86 ms` -> ahora `1,084.38 ms`) |
| `1 000 VUs` (`EQ-02`) | 15,129 / 15,129 | 496.22 / 496.22 | 0 | 0 | 0 / 0 / 0 | 71.19 / **4,957.05** / 6,069.02 | 21 | **Prueba ejecutada — objetivo `p95 <= 3 s` NO alcanzado** (`0%` errores, meseta de throughput ~500–544 req/s) |
| `2 000 VUs` (Rúbrica) | 11,675 / 19,653 | 333.57 / 561.51 | 0 | 0 | 0 / **202** / **7,776** | 253.61 / **13,565.00** / 18,045.93 | N/D | **Prueba ejecutada — objetivo NO alcanzado** (`40.59%` fallos: `39.57%` red + `1.03%` `5xx`; ver reconciliación) |

**Reconciliación forense de la etapa `2 000 VUs` (`k6-v2-cap-2000vu-rubric.json` vs. orquestador):**
- **Misma ejecución (`task-724`, `2026-11-28`):** Las 5 etapas de capacidad (`50`, `200`, `500`, `1 000` y `2 000 VUs`) pertenecen a la misma corrida (`hhrh_load`, Redis DB `2`, `RATE_LIMIT_MAX=100000`, `20` identidades sintéticas, `3` especialidades, meseta `20 s`). Las marcas de tiempo UTC de los archivos confirman la secuencia continua: `cap-50vu` (`05:13:36Z`), `cap-200vu` (`05:14:11Z`), `cap-500vu` (`05:14:46Z`), `cap-1000vu` (`05:15:22Z`) y `cap-2000vu` (`05:16:02Z`).
- **Relación entre el fallo del orquestador y el JSON disponible:** El orquestador `run-sprint2-v2-validation.mjs` abortó a las `05:15:55Z` (~31 s después de finalizar `1 000 VUs`, por lo que **no** se alcanzó el timeout de `180 s`, sino una terminación anticipada de `execSync(..., { stdio: 'pipe' })`, consistente con desbordamiento del buffer por defecto de `1 MiB` ante los miles de advertencias de red de k6 en `stderr`). Al intentar leer `k6-v2-cap-2000vu-rubric.json` de inmediato lanzó `ENOENT` y ejecutó `finally { stopLoadApi(api) }` a las `05:15:55Z`. El contenedor `grafana/k6` finalizó el drenado y escribió el archivo JSON **7 segundos después (`05:16:02Z`)**, por lo que una fracción de los `7,776` errores de red (`status = 0`) puede incluir el cierre anticipado de la API en el bloque `finally`, además de la degradación observada durante la carga.
- **Investigación de las `202` respuestas `HTTP 5xx` (`1.03%`):** En `run-sprint2-v2-validation.mjs`, el proceso hijo de la API de carga se lanzó con `stdio: ['ignore', 'ignore', 'pipe']`, descartando los logs estructurados de `stdout` (Pino) y sin escribir errores en `stderr` (`task-724.log` no registra trazas de error de la API). En consecuencia, **la causa específica de las `202` respuestas `5xx` queda registrada como *no determinada*** con la evidencia conservada y no se atribuye automáticamente a saturación del host.
- **Diagnóstico del límite de capacidad y propuesta futura (sin nuevas optimizaciones en este cierre):** El sistema sostiene `100%` de respuestas exitosas hasta `500 VUs` (`544.04 req/s`, `p95 = 1,084.38 ms`) y `0` errores a `1 000 VUs` (`496.22 req/s`), donde la latencia `p95` alcanza `4,957.05 ms` por cola en el único event loop Node.js, pool de `20` conexiones PG y consultas no cacheadas de `GET /appointments`. Como mejora futura se propone despliegue multi-réplica detrás de balanceador, generador de carga en host separado, proyección/caché corto para `GET /appointments`, persistencia de logs `stdout` en carga y captura explícita del motivo de cualquier `5xx`.

---

### 10.3 Compuertas y Regresiones de Cierre (`2026-11-28`, secuenciales)

| Comando (`web_HRH/`) | Código salida | Resultado exacto |
| :--- | :---: | :--- |
| `pnpm build` | `0` | `@hhrh/contracts`, `@hhrh/api` (`nest build`) y `@hhrh/web` (`vite build`) OK |
| `pnpm typecheck` | `0` | 3 paquetes OK (`0` errores) |
| `pnpm --filter @hhrh/api typecheck:test` | `0` | `0` errores |
| `pnpm lint` | `0` | `0` errores, `0` advertencias |
| `pnpm depcruise` | `0` | `0` violaciones (`246` módulos, `1,092` deps; reglas activas en `identity`, `appointments`, `diagnostics`) |
| `pnpm openapi:check` | `0` | `openapi:check OK` (`3` contratos sincronizados: `auth`, `appointments`, `diagnostics`) |
| `pnpm --filter @hhrh/contracts test` | `0` | `2/2` archivos, `10/10` pruebas aprobadas |
| `pnpm test:coverage` | `0` | **`37/37` archivos, `274/274` unitarias aprobadas** (`87.76%` Stmts · `86.02%` Branch · `81.46%` Funcs · `87.76%` Lines; alcance exacto: `domain/` de 3 módulos) |
| Regresiones integración (`hhrh_test` + Redis DB `1`) | `0` | **`4/4` archivos, `42/42` pruebas aprobadas** (`appointments-authorization`, `appointments-concurrency`, `appointments-outbox`, `redis-isolation`) |

---

### 10.4 Dictamen Final Actualizado por Criterio de Rúbrica (`2026-11-28`)

| # | Criterio | Dictamen final | Sustento resumido |
| :-: | :--- | :--- | :--- |
| 1 | Monolito modular con workers | **Demostrado** | 4 módulos delimitados + `OutboxWorker` verificado ante caída SMTP real (`EQ-06`), documentando ejecución in-process. |
| 2 | Enfoque arquitectónico y dependencias | **Demostrado** | `dependency-cruiser` cubre `identity`, `appointments` y `diagnostics` (`0` violaciones), validado con prueba negativa reversible y corrección real en `ObtenerTicketCitaUseCase`. |
| 3 | Especificaciones y criterios de aceptación | **Parcialmente demostrado** | Features `001`–`006` implementadas y verificadas; metas cuantitativas `EQ-01/02/03/09` siguen pendientes de aprobación formal (`RAG` queda explícitamente fuera del cierre acordado). |
| 4 | Endpoints REST y cobertura OpenAPI | **Demostrado (alcance entregado)** | **`54/54` (`100%`)** del alcance entregado sincronizado con `openapi:check`; `54/56` (`96.4%`) en inventario global al excluir `rag` fuera de alcance. |
| 5 | PostgreSQL y estrategia de caché | **Demostrado** | Planes `Index Scan`/`Index Only Scan`, restricción única parcial, N+1 eliminado (`p50` fría `68.57 → 59.05 ms`), caché caliente `3.61 ms`, TTL `60 s`, invalidación con `SCAN` no bloqueante y `EQ-05` `1/100` sin duplicados. |
| 6 | SOLID y patrones realmente aplicados | **Demostrado** | Repository, Adapter, Unit of Work, Outbox y puertos de aplicación verificados (`PacientePort` en `ObtenerTicketCitaUseCase`); se documentan con transparencia los patrones no materializados como clases separadas (`Decorator`/`Strategy`). |
| 7 | Pruebas automatizadas y cobertura | **Parcialmente demostrado** | `274` unitarias + `10` contratos + `42` integración en verde, `87.76%` en `domain/` de 3 módulos; **Vitest** conservado y justificado sin afirmar aprobación docente frente a Jest; GitHub Actions **«configurado, no verificado en GitHub»**. |
| 8 | Escenarios de atributos de calidad (`EQ-01`–`EQ-09`) | **Parcialmente demostrado** | **Demostrados:** `EQ-01` (`200 VUs`, `p95 = 28.77 ms`, `0%` err) y `500 VUs` (`p95 = 1,084.38 ms`, `0%` err), protección `429`, `EQ-04`, `EQ-05`, `EQ-06`, `EQ-07`, respaldo/restauración local `EQ-09` (`581.6 ms`, cadena de auditoría válida). **Limitaciones vigentes:** `EQ-02` (`1 000 VUs` sin errores pero `p95 = 4.96 s > 3 s`; `2 000 VUs` con `40.59%` de fallos incluyendo `202` `5xx` de causa no determinada y cierre anticipado del orquestador). *(Disponibilidad mensual `EQ-03`, certificación WCAG y preparación productiva no son condiciones de cierre de este Sprint 2.)* |

### 10.5 Listado Final de Limitaciones Vigentes del Sprint 2
1. **Escalabilidad a `1 000` y `2 000 VUs` (`EQ-02` y evaluación adicional):** En `1 000 VUs` (`0` errores) el `p95` fue `4,957.05 ms` (`> 3 s`); en `2 000 VUs` se registraron `40.59%` de fallos (`7,776` errores de red y `202` `5xx`), con desfase de cierre del orquestador (`05:15:55Z` vs. `05:16:02Z`) y **causa no determinada** para los `202` `5xx` por no haberse persistido `stdout` de la API de carga.
2. **Condiciones del ensayo de capacidad:** Se empleó `RATE_LIMIT_MAX=100000` exclusivamente en el entorno aislado `hhrh_load` (20 identidades, 3 especialidades, 20 s de meseta, generador y API en el mismo host), lo cual mide capacidad de servicio sin bloqueo artificial de una sola IP, pero no sustituye una prueba distribuida multi-IP.
3. **Gobernanza y verificación externa pendiente:** Conformidad docente sobre **Vitest** frente a Jest; ejecución remota comprobable de **GitHub Actions** (actualmente «configurado, no verificado en GitHub»); aprobación formal de metas cuantitativas de `EQ-01`, `EQ-02`, `EQ-03` y RPO/RTO (`EQ-09`, incluyendo estrategia de respaldo para buckets MinIO); y definición institucional sobre la discrepancia Las Mercedes vs. catálogo HRA.
4. **Exclusiones explícitas fuera del alcance del Sprint 2:** Módulo **RAG** (`specs/007`), informes externos, certificación formal WCAG 2.2 AA, medición de disponibilidad mensual (`EQ-03`) y certificación de preparación productiva.
