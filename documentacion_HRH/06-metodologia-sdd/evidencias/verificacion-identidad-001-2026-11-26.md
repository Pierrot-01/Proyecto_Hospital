# Verificación y Corrección de Identidad y Administración de Cuentas — Feature 001 (2026-11-26)

**Proyecto:** `Proyecto_HRH` — Hospital Regional Docente de Las Mercedes  
**Fecha de verificación vigente:** 2026-11-26  
**Última ejecución (§8):** primer acceso probado en Chromium, retención Outbox corregida y descripción de representación reconciliada. Las limitaciones históricas de esas tres acciones quedan reemplazadas por el alcance y límites de §8.
**Actualización posterior (§7):** Jhony ratificó el correo para personal. COR-ID-B backend y COR-ID-B-LINK verificados; las menciones a ratificación pendiente en §§1–6 son antecedentes. Feature 001 sigue abierta por los demás pendientes.
**Alcance:** Hallazgos A–D de identidad (último administrador, acceso inicial, evidencia de representación, atribuciones externas de filiación).  
**Estado:** Revisión documental y verificación independiente focalizada completadas por Codex el 2026-11-26 (§6). A, C y D verificados en los escenarios indicados; B permanece abierto por decisión funcional pendiente. **No** declara cerrada la Feature 001 ni el backend completo.

> [!IMPORTANT]
> Esta revisión documental no modifica la Constitución, `spec.md`, `plan.md`, `data-model.md` ni contratos OpenAPI/Zod. A, C y D corrigen implementación; B incluye una elección de canal que el plan mantenía pendiente antes de implementar. Que sus pruebas aprueben no ratifica esa elección. Las decisiones abiertas se listan en §5.

---

## 1. Matriz de reconciliación (inicial → final)

| Hallazgo | Requisito / documento | Evidencia en código (antes) | Estado inicial | Corrección aplicada | Estado final |
| :-- | :-- | :-- | :-- | :-- | :-- |
| **A. Último administrador ante concurrencia** | FR-029; US5 Esc. 4; `data-model.md` §2.5 y §5.7 (transacción con `SELECT … FOR UPDATE`, no trigger); `plan.md` («incluso ante cambios simultáneos») | `AsignarRolesUseCase` y `ActualizarUsuarioUseCase` ejecutaban `countActiveAdmins()` y luego modificaban en sentencias separadas (TOCTOU). `RolDrizzleRepository.assignRoles` abría su propia transacción; auditoría fuera de ella. | **Defecto confirmado** | Nuevo puerto `IdentityUnitOfWork` + `IdentityDrizzleUnitOfWork`: candado consultivo `pg_advisory_xact_lock(748295)` + `SELECT … FOR UPDATE` sobre filas `ADMINISTRADOR` activas; verificación, cambio de roles/estado, revocación de sesiones en BD y auditoría en **una sola transacción**. Redis se publica solo tras el commit. Cubre `PUT /users/:id/roles`, `DELETE /users/:id/roles/:roleCode`, `PATCH /users/:id` (`INACTIVO`/`BLOQUEADO`). | **Corregido y verificado** (unitario + integración concurrente real) |
| **B. Acceso inicial de cuentas creadas por administración** | US5 Esc. 5; FR-001, FR-006, FR-007, FR-028; C-009; contrato `POST /users` («se crea en estado `INACTIVO`»); quickstart V-07; `plan.md` (diferencia pendiente de primer acceso) | `CrearUsuarioUseCase` generaba `Temp#xxxxxxxxA1!`, lo hasheaba y **descartaba** el valor; creaba la cuenta en `ACTIVO` sin canal de entrega → cuenta activa inaccesible. Además el patrón de clave era predecible. | **Defecto confirmado** | Alta en `INACTIVO` (conforme al contrato) con hash de entropía inerte de 32 bytes (no es contraseña utilizable). Al **activar** una cuenta sin contraseña establecida se emite, en la misma transacción, un token de un solo uso (SHA‑256 en reposo, TTL `PASSWORD_RESET_TTL_MINUTES` ≤ 30) y se encola en `outbox` reutilizando el mecanismo FR-006. Sin correo registrado la activación se rechaza (422). El token nunca aparece en respuesta ni auditoría. | **Corregido parcialmente**: flujo técnico verificado; el canal definitivo de primera credencial sigue **pendiente de decisión** (§5.1) |
| **C. Persistencia y trazabilidad de evidencia de representación** | FR-015, FR-016, FR-017, FR-018, FR-021, FR-022; `data-model.md` §2.9 (`verification_reference`) y §2.11 (transacción única); contrato `ApproveRepresentationRequest`; quickstart V-06 | `aprobar()` validaba `constanciaReferencia` y luego la **descartaba** (no había columna). Sin auditoría de solicitud/aprobación/rechazo/revocación. `rechazar()` escribía `revocadoPor/revocadaEn`. Admisión activaba directamente desde `POST /representations`. `hasEvidence` siempre `false`. | **Defecto confirmado** | Migración `0013` (aditiva, sin datos inventados para históricos): `verification_reference`, `verification_source`, `rejected_by`, `rejected_at` + CHECK de no‑vacío. Entidad, repositorio y casos de uso persisten y recuperan la referencia; cada transición se audita en la misma transacción (`REPRESENTATION_REQUESTED/APPROVED/REJECTED/REVOKED`, `ACCESS_DENIED`). Admisión registra en `PENDIENTE` y activa solo vía `POST /:id/approve` con constancia; se impide autoaprobación; revocación publica en Redis tras commit. | **Corregido y verificado** |
| **D. Atribuciones a RENIEC sin verificación real** | `spec.md` Assumptions («No se presupone acceso real a datos familiares de RENIEC»; distinguir confirmación, no concluyente, indisponibilidad); FR-016 («La coincidencia de datos de identidad por sí sola no concede permisos») | `ValidadorFiliacionAdapter` devolvía `fuente: 'RENIEC_PADRON_NOMINAL'` y `referencia: 'ACTA-NAC-<doc>'` a partir de la columna interna `patients.legal_guardian_user_id`, y con ello activaba la representación. | **Defecto confirmado** | El adaptador ya no atribuye fuentes externas ni fabrica actas: reporta `SERVICIO_NO_DISPONIBLE` con origen real (`FICHA_INTERNA_SIN_VERIFICACION_EXTERNA` / `VERIFICADOR_EXTERNO_NO_INTEGRADO`) y deriva a Admisión. El puerto distingue `CONFIRMADA`, `IDENTIDAD_SIN_FILIACION`, `NO_CONCLUYENTE`, `SERVICIO_NO_DISPONIBLE` y marca `esSimulacion`; una simulación nunca concede permisos con `NODE_ENV=production`. | **Corregido y verificado**; integración externa real **bloqueada** (sin convenio ni credenciales) |

---

## 2. Defectos adicionales detectados durante la verificación real

| Defecto | Causa | Corrección |
| :-- | :-- | :-- |
| `PATCH /users/:id` devolvía 500 al cambiar estado | `conDatosActualizados()` y `conEstado()` incrementaban `version` dos veces; el `UPDATE … WHERE version = v-1` no coincidía. | El cambio de estado se aplica en una sola transición (`conDatosActualizados({ estado })`); un conflicto real de versión ahora responde `409` y no `500`. |
| Bloqueo administrativo violaba `ck_users_locked` | `conEstado('BLOQUEADO')` conservaba `locked_until = null`. | Se fija `locked_until` (indefinido hasta desbloqueo administrativo); reactivar limpia contador y bloqueo. |
| `save()` no persistía `password_changed_at` | Campo omitido en el `UPDATE`. | Se persiste. |
| Eventos de auditoría fuera de catálogo | `USER_CREATED`/`USER_UPDATED` no existen en `AuditEventTypeSchema`. | Se usan `ACCOUNT_CREATED` y `ACCOUNT_STATUS_CHANGED` del catálogo aprobado. |
| Endpoints contractuales sin implementar | `DELETE /users/{id}/roles/{roleCode}`, `POST /users/{id}/unlock`, `POST /users/{id}/sessions/revoke`, `GET /representations/{id}` existían en el contrato pero no en el controlador. | Implementados conforme al contrato (sin modificarlo); se conserva la ruta previa `POST /users/:id/revoke-sessions`. |
| Controladores sin validación Zod | `users`/`representations` recibían cuerpos sin validar. | `ZodValidationPipe` con los esquemas compartidos. |

---

## 3. Archivos afectados

- **Dominio:** `identity/domain/entities/usuario.ts`, `identity/domain/entities/representacion.ts`.
- **Puertos:** `application/ports/identity-unit-of-work.port.ts` (nuevo), `application/ports/validador-filiacion.port.ts`, `application/ports/tokens.ts`.
- **Casos de uso:** `crear-usuario.usecase.ts`, `asignar-roles.usecase.ts`, `actualizar-usuario.usecase.ts`, `gestionar-representacion.usecase.ts`.
- **Infraestructura:** `persistence/identity-unit-of-work.ts` (nuevo), `persistence/usuario.drizzle-repository.ts`, `persistence/representacion.drizzle-repository.ts`, `persistence/schema.ts`, `persistence/migrations/0013_representation_verification_traceability.sql` (nuevo), `services/validador-filiacion.adapter.ts`.
- **Presentación / módulo:** `controllers/users.controller.ts`, `controllers/representations.controller.ts`, `identity.module.ts`.
- **Pruebas:** `test/unit/application/gestion-usuarios-us5.spec.ts`, `test/unit/application/gestionar-representacion.spec.ts`, `test/unit/modules/database-migration-runner.spec.ts`, `test/integration/identity-governance-and-representations.spec.ts` (nuevo).
- Contratos OpenAPI/Zod: **sin cambios**.

---

## 4. Verificación reportada por el implementador (2026-11-26)

Esta sección conserva la entrega previa del implementador. Sus cifras globales y comandos no constituyen una nueva ejecución independiente de Codex; la comprobación independiente de esta intervención se delimita en §6.

**Aislamiento confirmado antes de integración:** `ISOLATION_OK {"database":"hhrh_test","host":"localhost","port":5432}` y Redis `dbIndex: 1`. Servicios `hhrh-postgres`, `hhrh-redis`, `hhrh-minio` (healthy) y `hhrh-mailhog` activos. Sin borrado de volúmenes. Migración `0013` aplicada solo a `hhrh_test` (`0001`–`0012` ya aplicadas).

> [!NOTE]
> La suite `identity-governance-and-representations.spec.ts` inactiva temporalmente los administradores activos preexistentes **de `hhrh_test`** para medir con exactitud el umbral del último administrador y los restaura en `afterAll`. Los datos creados por la suite se eliminan al finalizar.

| Verificación | Comando | Salida | Resultado |
| :-- | :-- | :-: | :-- |
| Migración | `pnpm --filter @hhrh/api db:migrate` | `0` | `+ 0013_representation_verification_traceability.sql` |
| Build | `pnpm --filter @hhrh/api build` | `0` | 0 errores |
| Typecheck monorepo | `pnpm typecheck` | `0` | contracts, api, web |
| Typecheck pruebas | `pnpm --filter @hhrh/api typecheck:test` | `0` | 0 errores |
| Lint | `npx eslint apps/api packages/contracts` | `0` | 0 errores / 0 advertencias |
| Arquitectura | `pnpm depcruise` | `0` | 0 violaciones (241 módulos, 1057 dependencias) |
| Contratos | `openapi:check`, `openapi:lint`, `pnpm --filter @hhrh/contracts test` | `0` | OK / OK / **10 aprobadas, 0 fallidas, 0 omitidas** (no modificados) |
| Unitarias | `pnpm --filter @hhrh/api test -- test/unit` | `0` | **34 suites, 261 aprobadas, 0 fallidas, 0 omitidas** |
| Integración real | `$env:INTEGRATION_TESTS="1"; pnpm --filter @hhrh/api test -- test/integration` | `0` | **13 suites, 95 aprobadas, 0 fallidas, 0 omitidas** (91 previas + 4 nuevas de identidad) |

**Evidencia por hallazgo (integración real):**
- **A — 1.1:** dos `PUT /users/:id/roles` simultáneos (barrera determinista sin `sleep`) sobre los dos únicos administradores → `[200, 409]`; queda exactamente un administrador activo; el rechazado no tiene `ROLE_ASSIGNED/ROLE_REVOKED` de éxito.
- **A — 1.2:** `DELETE /users/:id/roles/ADMINISTRADOR` vs `PATCH /users/:id {status:'BLOQUEADO'}` simultáneos → un éxito y un `409`; la sesión del administrador preservado sigue válida (o la del bloqueado queda revocada, según el ganador); con un tercer administrador la operación legítima responde `200`.
- **B:** `POST /users` → `201 INACTIVO` sin contraseña ni token en el cuerpo; activación sin correo → `422`; activación con correo → token en `outbox`; fallo SMTP deja `PENDING` con `last_error` y la cuenta sigue activa; reintento entrega en MailHog; token caducado → `410`; nuevo token → `204`; reutilización → `410`; inicio de sesión `200` con rol `LABORATORIO` y `403` en `/users`.
- **C/D:** padre con `legal_guardian_user_id` interno → solicitud `PENDIENTE` con `verification_source = FICHA_INTERNA_SIN_VERIFICACION_EXTERNA` y sin acceso; aprobación sin constancia → `422`; por paciente → `403`; por `AGENTE_ADMISION` → `ACTIVA`, `verification_reference` recuperada de PostgreSQL y del repositorio, `hasEvidence = true`; alcance `CITAS` permitido y `RESULTADOS` denegado; rechazo registra `rejected_by` sin tocar `revoked_by`; revocación por intruso → `403` auditado; revocación legítima publica en Redis y deniega de inmediato; ningún registro de auditoría contiene `RENIEC`, `PADRON` ni `ACTA-NAC`.

Búsqueda de control reportada por el implementador: retirada de las fuentes ficticias `RENIEC_PADRON_NOMINAL` y referencias fabricadas `ACTA-NAC-*` del comportamiento del adaptador. Los comentarios explicativos pueden mencionar RENIEC; su presencia textual no constituye una consulta externa.

---

## 5. Pendientes y limitaciones (no cerrados)

1. **Canal de primera credencial del personal — decisión pendiente.** `plan.md` y la [propuesta 1](../propuestas/decisiones-identidad-representacion-y-citas.md) mantienen abierta la elección entre enlace por correo institucional (A) o credencial temporal presencial con cambio obligatorio (B). Lo implementado reutiliza el mecanismo aprobado de FR-006 (sin inventar contraseñas) y no habilita la alternativa B. **Se requiere ratificación del Director**; si se aprueba B, hará falta `must_change_password` y un flujo de entrega presencial.
2. **Discrepancia contrato ↔ spec en representación:** el contrato indica que toda solicitud «nace en estado `PENDIENTE`», mientras US3 Esc. 1/7 y FR-016 permiten activación inmediata del titular adulto o con verificación automática suficiente. Se conservó la activación del titular adulto ya existente y se aplicó `PENDIENTE` a Admisión. Requiere precisión documental.
3. **Verificador externo de filiación:** sin convenio, credenciales ni endpoint oficial; la activación automática de menores queda bloqueada y deriva a Admisión.
4. **Vigencia por defecto y catálogo de constancias admisibles** (propuesta 2): siguen pendientes; hoy se exige intervalo explícito y referencia en texto libre.
5. **Registros históricos:** las representaciones previas a `0013` conservan `verification_reference = NULL`; no se fabricó evidencia.
6. **Tareas aún abiertas:** T106 (E2E de login en navegador), Fase P00/F001-UI-03…07, cobertura ≥ 80 % de dominio no medida en esta entrega, y vencimiento programado (`expireDue`) sin job verificado.

## 6. Revisión independiente y cierre documental — Codex, 2026-11-26

**Intervención autorizada:** completar documentación SDD e informe sobre cambios existentes. No se modificó implementación, contratos, migraciones ni pruebas; no se hizo commit ni push. Se preservaron los cambios previos del repositorio.

### 6.1 Evidencia ejecutada en esta revisión

Comandos ejecutados desde la raíz del repositorio con PowerShell:

| Comando | Código | Resultado observado |
| :-- | :--: | :-- |
| `pnpm.cmd --filter @hhrh/api exec vitest run test/unit` | 0 | 34 suites, 261 aprobadas, 0 fallidas, 0 omitidas |
| `$env:INTEGRATION_TESTS='1'; pnpm.cmd --filter @hhrh/api exec vitest run test/integration/identity-governance-and-representations.spec.ts` | 0 | 1 suite, 4 aprobadas, 0 fallidas, 0 omitidas |

Se revisaron los casos de integración y su preparación/restauración de administradores del entorno de pruebas. El error SMTP mostrado durante el caso B es una inyección deliberada: el caso comprueba el reintento y termina aprobado. No se volvió a ejecutar aquí la suite global de 95 integraciones, build, lint, contratos ni medición de cobertura. Los resultados reportados de §4 conservan esa procedencia.

### 6.2 Resultado por hallazgo y alcance de aceptación

- **A:** se constató `IdentityDrizzleUnitOfWork`, bloqueo transaccional de administradores y los dos escenarios concurrentes reales (cambio de roles y retiro de rol frente a bloqueo). Aceptado para las operaciones administrativas probadas; no es una garantía sobre cualquier camino posible de autenticación o fallo operativo.
- **B:** alta inactiva y emisión transaccional del enlace al activar verificadas; el escenario prueba ausencia de correo, fallo/reintento SMTP, caducidad, uso único y login. **No cerrado:** `plan.md` exige resolver el primer acceso y la propuesta 1 sigue sin ratificar. Reutilizar recuperación no sustituye esa aprobación ni demuestra el flujo presencial de pacientes.
- **C:** referencia y origen de verificación, actores de rechazo y auditoría comprobados por código, migración `0013` y prueba real. Se preserva la discrepancia de activación indicada en §5.2 en vez de modificar unilateralmente el contrato.
- **D:** el adaptador observado declara indisponibilidad externa y deriva a Admisión. La coincidencia interna no activa representación en el escenario probado. Esto no equivale a disponer de integración oficial de filiación.

**Precisión sobre secretos:** la expresión «SHA-256 en reposo» de la matriz se refiere a la tabla de tokens de recuperación. `ActualizarUsuarioUseCase` también coloca el token utilizable en el payload de Outbox para entregarlo por correo. Por tanto, no debe afirmarse que el token está hasheado en todo almacenamiento. Esta revisión no acredita cifrado ni purga del payload de Outbox; su protección y retención quedan como comprobación pendiente, sin reproducir valores sensibles en la evidencia.

### 6.3 Orden de continuación

1. Resolver con el Director el canal de primera credencial del personal (propuesta 1); mantener `COR-ID-B` abierto hasta reconciliar la decisión en diseño, contratos y pruebas correspondientes.
2. Precisar por el procedimiento SDD el estado inicial de representación frente a los supuestos de activación inmediata; no presentar la discrepancia como resuelta por las pruebas.
3. Verificar los pendientes operativos de §5, incluida la protección/retención del token en Outbox, y completar pruebas de navegador/cobertura antes de cerrar la Feature 001.

**Dictamen:** cierre de esta intervención documental y aceptación focalizada de A/C/D; primer acceso parcialmente implementado, Feature 001 y backend completo aún abiertos.

## 7. Ratificación del canal y corrección del correo — 2026-11-26

Jhony eligió expresamente «por correo es lo mejor» tras explicar las alternativas de primer acceso del personal. Se actualizaron US5.5, resolución del plan, propuesta 1, V-07, descripción contractual de actualización de cuenta y tareas. No se modifica el procedimiento de pacientes ni la Constitución.

La revisión adicional encontró que el worker enviaba un **código suelto**, aunque el informe anterior hablaba de enlace. La prueba anterior comprobaba presencia del token, pero no una URL utilizable. Se corrigió el correo para incluir `/reset-password#token=...`, compatible con `ResetPasswordPage`, y el origen configurable `WEB_PUBLIC_ORIGIN` (localhost:5173 por defecto en desarrollo; HTTPS obligatorio en producción). El correo no contiene contraseña y muestra el TTL configurado desde la solicitud.

Se reforzó el caso de integración B para comprobar URL, origen, ruta, ausencia de query y token en fragmento. La primera ejecución detectó que MailHog expone MIME quoted-printable; se adaptó su lectura de prueba, sin debilitar las aserciones. La ejecución final de `INTEGRATION_TESTS=1` con `pnpm.cmd --filter @hhrh/api exec vitest run test/integration/identity-governance-and-representations.spec.ts` terminó en código 0, 4/4 pruebas aprobadas, ninguna omitida. Typecheck de pruebas y lint del alcance modificado también aprobaron.

**Alcance de cierre:** canal y recorrido backend de primer acceso resueltos. Siguen pendientes el recorrido completo en navegador, SMTP institucional, protección/retención de secretos del Outbox y los demás puntos de identidad. No se declara terminado todo el sistema.

Comprobaciones complementarias de esta corrección: `pnpm.cmd --filter @hhrh/api exec vitest run test/unit/application/outbox-worker.spec.ts` → 15/15, código 0; `pnpm.cmd --filter @hhrh/contracts openapi:check` → OK, código 0; `pnpm.cmd --filter @hhrh/api typecheck:test` → código 0.

## 8. Navegador, retención Outbox y coherencia contractual — 2026-11-26

**Autorización:** Jhony solicitó ejecutar los tres pendientes. Cambios acotados a identidad, configuración de desarrollo/pruebas y documentación. RAG e informes externos no se implementan en esta intervención.

### Cambios y resultado

1. **Primer acceso real:** `apps/web/e2e/first-access.spec.ts` abre el enlace recibido en MailHog, establece contraseña, inicia sesión por teclado y comprueba cookie HttpOnly/SameSite Strict y almacenamiento local/de sesión vacío. La suite de identidad crea y activa la cuenta mediante API real, invoca Playwright de forma asíncrona y mantiene Nest/PostgreSQL/Redis disponibles durante el navegador. No se simulan respuestas HTTP. Se valida además que el fragmento desaparece de la barra de dirección. La suite no sustituye una auditoría completa WCAG.
2. **Conexión local:** Vite incorpora proxy `/api` hacia backend local; la prueba usa puerto web 5187 y API en puerto efímero con `E2E_API_TARGET`, sin reutilizar un servidor de desarrollo ajeno. Playwright se instaló con Chromium. Se desactivan trazas en este recorrido para no guardar credenciales; `test-results` y `playwright-report` se excluyen de Git. Se ajustaron selectores a etiquetas con indicador de obligatoriedad, sin cambiar la interfaz para acomodar la prueba.
3. **Outbox:** `markSent` y fallo definitivo eliminan el token del payload de recuperación. `claimBatch` limpia secretos terminales históricos y de mensajes con 30 minutos de antigüedad. El worker no envía enlaces vencidos o sin caducidad válida: marca FAILED y elimina el secreto. Los errores SMTP de recuperación se registran de forma genérica para evitar filtrar el enlace. La integración comprueba token presente tras fallo recuperable, ausente tras envío real y ausente tras descartar un enlace vencido. Dos pruebas unitarias adicionales cubren caducidad y error SMTP que contiene un secreto.
4. **Representación:** se alineó la descripción de `POST /representations` con US3/FR-016: titular adulto autenticado o filiación suficiente con evidencia permiten ACTIVA; los casos derivados a Admisión quedan PENDIENTE. Se regeneró la copia ejecutable OpenAPI. No se modificaron permisos ni reglas de dominio.

### Evidencia ejecutada

| Comando / alcance | Resultado |
| :-- | :-- |
| `$env:INTEGRATION_TESTS='1'; $env:IDENTITY_BROWSER_TESTS='1'; pnpm.cmd --filter @hhrh/api exec vitest run test/integration/identity-governance-and-representations.spec.ts` | Código 0; 5 casos de integración aprobados; el caso B exige salida de Playwright con 1 prueba aprobada |
| `pnpm.cmd --filter @hhrh/api exec vitest run test/unit` | Código 0; 263 pruebas, 34 suites, ninguna fallida/omitida |
| `pnpm.cmd --filter @hhrh/api exec vitest run test/unit/application/outbox-worker.spec.ts` | Código 0; 17 pruebas, repetidas después del ajuste de tipado de caducidad |
| `pnpm.cmd --filter @hhrh/api typecheck:test` y `pnpm.cmd --filter @hhrh/web typecheck` | Código 0 |
| ESLint de worker/repositorio Outbox, pruebas modificadas y configuración Vite/Playwright | Código 0 tras corregir conversión de un valor desconocido a fecha |
| `pnpm.cmd --filter @hhrh/contracts openapi:check` y `openapi:lint` | Código 0 / OK |
| `pnpm.cmd --filter @hhrh/web build` | Código 0; advertencia de bundle mayor a 500 kB, optimización pendiente |

Los primeros intentos detectaron Chromium ausente y un selector exacto que incluía el asterisco de campo obligatorio. Se resolvieron y se repitió el recorrido completo. El primer build de Vite falló por restricción de creación de procesos (`EPERM`); al autorizar la ejecución terminó correctamente. No se presenta ninguna ejecución fallida como evidencia de aprobación.

### Límites pendientes

- SMTP institucional, HTTPS y cookies Secure en despliegue real no se acreditan con MailHog/HTTP local.
- El secreto sigue utilizable en Outbox mientras espera envío. No se afirma cifrado en reposo; la purga depende de que se ejecute el worker y no borra backups ni correos recibidos.
- T106 conserva su alcance adicional de prueba de login/accesibilidad existente; este E2E demuestra el primer acceso, sin certificar WCAG ni cobertura mínima global.
- Verificación externa de filiación, catálogo de constancias, vencimiento programado de representaciones y otras tareas abiertas no se cierran por esta entrega.
- Se comprobaron cinco integraciones de identidad; no se reejecutó la totalidad de integraciones de otros módulos.

**Dictamen:** completadas COR-ID-E2E, COR-ID-OUTBOX y COR-ID-CONTRACT con el alcance anterior. Feature 001 y sistema completo permanecen abiertos.
