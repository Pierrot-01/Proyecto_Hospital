# Research: Autenticación, Autorización por Roles y Representación de Pacientes

**Feature**: `001-autenticacion-y-rbac`  
**Date**: 2026-11-07  
**Status**: Completo — sin `NEEDS CLARIFICATION`

Este documento resuelve las decisiones técnicas de Fase 0. Cada decisión respeta la Constitución
v1.1.0 y el `spec.md` aprobado.

---

## R-001. Estrategia de sesión

- **Decisión**: JWT de acceso de 15 minutos + refresh token rotativo de 8 horas, ambos en cookies
  `HttpOnly; SameSite=Strict; Secure`. El refresh token se almacena hasheado en PostgreSQL y su
  identificador se registra en Redis para revocación inmediata. El JWT de acceso incluye
  `sub`, `roles`, `session_id`, `iat`, `exp` y `jti`.
- **Rationale**: Cumple la Regla 9 (nada de tokens en `localStorage`), permite revocación
  server-side y separa la vida corta del acceso de la vida larga del refresh. La rotación detecta
  reutilización de refresh tokens robados.
- **Alternativas consideradas**:
  - Sesión opaca en base de datos: simple y revocable, pero cada request golpea la BD.
  - JWT de larga duración: menos requests, pero revocación difícil y mayor ventana de riesgo.
  - Tokens en `localStorage`: rechazado por la Constitución (XSS).

## R-002. Hash de contraseñas

- **Decisión**: Argon2id con parámetros OWASP (memoria 64 MiB, iteraciones 3, paralelismo 1 como
  línea base, ajustables por benchmark). Política de mínimo 12 caracteres y rechazo de
  contraseñas comunes con `zxcvbn` local.
- **Rationale**: Argon2id es el estándar actual para almacenamiento de contraseñas y resiste
  ataques con GPU. `zxcvbn` local evita enviar contraseñas o hashes a servicios externos.
- **Alternativas consideradas**:
  - bcrypt: maduro, pero limitado a 72 bytes y menos resistente a GPU.
  - scrypt: válido, pero Argon2id tiene mejor perfil y soporte en Node.js.
  - Verificación contra HaveIBeenPwned: rechazada por dependencia externa y privacidad.

## R-003. Modelo RBAC

- **Decisión**: Matriz fija Rol–Permiso definida en el dominio (`matriz-permisos.ts`) y sembrada en
  PostgreSQL (`roles`, `permissions`, `role_permissions`). El administrador solo asigna o retira
  roles a usuarios; no crea roles ni edita permisos en v1.
- **Rationale**: Decisión de la Compuerta 1. Reduce el riesgo de configuración incorrecta, facilita
  la auditoría y hace deterministas las pruebas de autorización.
- **Alternativas consideradas**:
  - Permisos ajustables por rol: más flexible, pero requiere auditar cada cambio de matriz y
    aumenta el riesgo de escalamiento.
  - Permisos directos por usuario: máxima flexibilidad, pero difícil de auditar y propenso a
    errores.

## R-004. Autorización por objeto

- **Decisión**: Guard de roles + guard de objeto. Las consultas de datos clínicos se filtran en la
  capa de persistencia por `paciente_id` y por representación activa; nunca se confía solo en el
  rol. Un representante solo accede a pacientes con representación `ACTIVA` y dentro de su alcance.
- **Rationale**: Evita escalamiento horizontal. La verificación en la consulta SQL impide que un
  error de controlador exponga datos de otro paciente.
- **Alternativas consideradas**:
  - Solo guard de roles: insuficiente para datos clínicos.
  - Filtrado en memoria: rechazado por riesgo de fugas y por la Regla 4 (no validar solo en
    memoria).

## R-005. Auditoría inmutable

- **Decisión**: Tabla `audit_events` append-only con cadena de hash SHA-256: cada evento guarda
  `prev_hash` y `hash = SHA256(canonical_event + prev_hash)`. El usuario de aplicación de la BD
  solo tiene `INSERT` y `SELECT` sobre la tabla; no tiene `UPDATE` ni `DELETE`. Índices por
  `(actor_user_id, created_at)`, `(resource_type, resource_id, created_at)` y
  `(event_type, created_at)`.
- **Rationale**: La cadena de hash permite detectar alteraciones; los permisos de BD impiden
  borrados accidentales o maliciosos desde la aplicación. Cumple FR-024 y ADR-011.
- **Alternativas consideradas**:
  - Tabla simple sin hash: no detecta manipulación directa en BD.
  - WORM externo: más robusto, pero fuera del alcance y del stack aprobado.
  - Logs de aplicación: no son consultables ni inmutables por sí solos.

## R-006. Evidencia de representación

- **Decisión**: Los documentos de evidencia (PDF, JPG, PNG) se suben a MinIO mediante URL
  prefirmada `PUT` de 15 minutos. La BD guarda `object_key`, `mime_type`, `sha256` y `size_bytes`.
  La descarga usa URL prefirmada `GET` de 15 minutos y se audita.
- **Rationale**: Cumple la Regla 6 (binarios fuera de la BD) y la Ley N° 29733. El hash permite
  verificar integridad.
- **Alternativas consideradas**:
  - Guardar el PDF como `bytea`: prohibido por la Constitución.
  - Servir archivos desde el backend: consume ancho de banda y complica la autorización.

## R-007. Rate limiting y bloqueo de cuenta

- **Decisión**: `@fastify/rate-limit` con almacenamiento Redis para límites por IP y por cuenta.
  Contador de intentos fallidos en PostgreSQL (`failed_attempts`, `locked_until`) y espejo en
  Redis para respuestas rápidas. Bloqueo de 15 minutos tras 5 fallos en 15 minutos.
- **Rationale**: Mitiga fuerza bruta y *credential stuffing* (FR-005, C-006). Redis evita golpear
  la BD en cada intento; PostgreSQL conserva el estado durable.
- **Alternativas consideradas**:
  - Solo en memoria: no sirve con múltiples instancias.
  - Solo en BD: correcto pero más lento bajo ataque.

## R-008. Protección CSRF

- **Decisión**: `SameSite=Strict` en las cookies + token *double-submit* en solicitudes que cambian
  estado (`POST`, `PUT`, `PATCH`, `DELETE`) mediante `@fastify/csrf-protection`.
- **Rationale**: `SameSite=Strict` ya bloquea la mayoría de CSRF; el token añade defensa en
  profundidad para navegadores antiguos o flujos especiales.
- **Alternativas consideradas**:
  - Solo `SameSite=Strict`: suficiente en navegadores modernos, pero menos defensa en profundidad.
  - Solo token CSRF: más complejo y no cubre todos los casos.

## R-009. Contratos Zod + OpenAPI

- **Decisión**: Los esquemas Zod de `packages/contracts/src/` son la fuente ejecutable. El OpenAPI
  3.0 se genera con `@asteasolutions/zod-to-openapi` y se versiona en
  `packages/contracts/openapi/auth-api.openapi.yaml`. El backend usa `nestjs-zod` para validar; el
  frontend usa `z.infer` para tipar.
- **Rationale**: Cumple el Principio III y la Regla 7. Evita la deriva entre contrato y código.
- **Alternativas consideradas**:
  - OpenAPI escrito a mano y Zod generado: riesgo de deriva.
  - Solo TypeScript types: no valida en runtime.

## R-010. Transactional Outbox

- **Decisión**: Tabla `outbox` con `event_type`, `payload`, `status`, `attempts`,
  `next_attempt_at`, `created_at`, `processed_at`. Un worker independiente hace *polling* con
  reintentos exponenciales y marca `FAILED` tras el máximo configurado. Se usa para recuperación de
  contraseña y alertas de seguridad.
- **Rationale**: Cumple la Regla 10. Una caída de SMTP no bloquea el login ni la recuperación.
- **Alternativas consideradas**:
  - Envío síncrono en el request: viola la Regla 10.
  - Cola externa (RabbitMQ/Kafka): fuera del stack aprobado para v1.

## R-011. Pruebas y accesibilidad

- **Decisión**: Vitest para dominio, aplicación e integración; Supertest/`light-my-request` para
  API; Playwright + `axe-core` para E2E y WCAG 2.2 AA; `dependency-cruiser` para límites de capas;
  cobertura mínima 80% en `domain/`.
- **Rationale**: Cumple la Compuerta 4. Vitest es rápido y compatible con TypeScript; Playwright
  permite probar teclado y foco real.
- **Alternativas consideradas**:
  - Jest: válido, pero más lento y con configuración adicional para ESM.
  - Cypress: buena herramienta, pero Playwright maneja mejor múltiples navegadores y axe.

## R-012. Observabilidad

- **Decisión**: `nestjs-pino` con logs estructurados, `request_id` por petición y redacción de
  datos sensibles. Health check con `@nestjs/terminus` (BD, Redis, MinIO). Métricas básicas de
  latencia y errores.
- **Rationale**: Permite diagnosticar sin exponer datos personales. Cumple la Ley N° 29733.
- **Alternativas consideradas**:
  - `console.log`: no estructurado y propenso a filtrar datos.
  - OpenTelemetry completo: deseable a futuro, pero excede el alcance de v1.

## R-013. Zona horaria

- **Decisión**: Almacenar todos los timestamps en UTC (`timestamptz`). La interfaz muestra
  America/Lima. La auditoría nunca convierte a hora local antes de persistir.
- **Rationale**: Evita ambigüedades y cumple FR-023/FR-027.
- **Alternativas consideradas**:
  - Almacenar hora local: rechazado por cambios de horario y comparaciones.

## R-014. Monorepo y tooling

- **Decisión**: pnpm workspaces con `apps/api`, `apps/web`, `packages/contracts` y
  `packages/config`. TypeScript `strict` en todos los paquetes. ESLint + Prettier +
  `dependency-cruiser`.
- **Rationale**: Comparte contratos sin publicar paquetes; facilita la compuerta de tipos.
- **Alternativas consideradas**:
  - Repos separados: duplica contratos y complica la trazabilidad.
  - Nx/Turborepo: útil a mayor escala, pero innecesario para el alcance actual.

## R-015. Retención y ciclo de vida

- **Decisión**: Auditoría con retención mínima de 5 años (configurable). Sesiones expiradas se
  eliminan o archivan tras 30 días. Tokens de recuperación se eliminan tras su uso o expiración.
- **Rationale**: Equilibra cumplimiento y volumen. La retención exacta queda configurable por
  política legal.
- **Alternativas consideradas**:
  - Retención indefinida: costo y riesgo de privacidad.
  - Retención corta: incumple trazabilidad.

## R-016. Unicidad de cuenta

- **Decisión**: `UNIQUE (document_type, document_number)` y `UNIQUE (email)` parcial cuando el
  correo no es nulo. El correo es opcional para pacientes sin conectividad; el documento es
  obligatorio.
- **Rationale**: El documento es el identificador legal; el correo es necesario para recuperación
  pero no todos los pacientes lo tienen.
- **Alternativas consideradas**:
  - Correo obligatorio: excluye a pacientes sin correo.
  - Solo documento: impide recuperación por correo.

## R-017. Propagación de revocación

- **Decisión**: Al revocar una sesión o representación, se escribe en PostgreSQL y se publica el
  `session_id`/`representation_id` en una lista de revocación de Redis con TTL igual al máximo de
  vida de la sesión. Los guards consultan Redis en cada request. Propagación máxima: 60 segundos.
- **Rationale**: Cumple FR-018 y SC-003 sin golpear la BD en cada request.
- **Alternativas consideradas**:
  - Solo BD: correcto pero más lento.
  - Solo Redis: se pierde durabilidad ante reinicio.

## R-018. Alcance del auditor

- **Decisión**: Tabla `auditor_scopes` (`auditor_user_id`, `scope_type` = `MODULE` | `PATIENT`,
  `scope_ref`). Las consultas de auditoría se filtran por los alcances activos del auditor. No
  existe auditor global en v1.
- **Rationale**: Decisión de la Compuerta 1. Aplica mínimo privilegio y coincide con US2.
- **Alternativas consideradas**:
  - Auditor global: simple pero privilegio excesivo.
  - Dos niveles: más flexible, pero agrega complejidad innecesaria para v1.

## R-019. Tokens de recuperación de contraseña

- **Decisión**: Token aleatorio de 32 bytes, almacenado como SHA-256, de un solo uso, con
  expiración de 30 minutos. La respuesta siempre es genérica y el envío se encola en `outbox`.
- **Rationale**: Cumple FR-006 y evita enumeración de cuentas.
- **Alternativas consideradas**:
  - Token en texto plano en BD: riesgo si se filtra la BD.
  - Enlace firmado sin estado: difícil de invalidar tras uso.

## R-020. Auditoría de acceso a evidencia

- **Decisión**: Cada generación de URL prefirmada para evidencia de representación genera un
  evento `EVIDENCE_ACCESS` con usuario, paciente, representación, objeto y resultado.
- **Rationale**: La evidencia contiene datos sensibles; su acceso debe ser trazable.
- **Alternativas consideradas**:
  - Auditar solo la descarga: no cubre la generación de la URL.
  - No auditar: incumple trazabilidad.

---

## Resumen de decisiones

| ID | Decisión | Estado |
| :--- | :--- | :--- |
| R-001 | JWT corto + refresh rotativo en cookies HttpOnly | Aprobado |
| R-002 | Argon2id + política de contraseñas | Aprobado |
| R-003 | Matriz fija Rol–Permiso | Aprobado (Compuerta 1) |
| R-004 | Autorización por objeto en persistencia | Aprobado |
| R-005 | Auditoría append-only con hash chain | Aprobado |
| R-006 | Evidencia en MinIO con presigned URLs | Aprobado |
| R-007 | Rate limiting + bloqueo de cuenta | Aprobado |
| R-008 | CSRF double-submit + SameSite=Strict | Aprobado |
| R-009 | Zod fuente + OpenAPI generado | Aprobado |
| R-010 | Transactional Outbox | Aprobado |
| R-011 | Vitest + Playwright + axe | Aprobado |
| R-012 | Pino + Terminus | Aprobado |
| R-013 | UTC en persistencia | Aprobado |
| R-014 | pnpm workspaces | Aprobado |
| R-015 | Retención de auditoría ≥ 5 años | Aprobado |
| R-016 | Unicidad documento + email opcional | Aprobado |
| R-017 | Revocación vía Redis + BD | Aprobado |
| R-018 | Auditor con alcance asignado | Aprobado (Compuerta 1) |
| R-019 | Token de recuperación de un solo uso | Aprobado |
| R-020 | Auditoría de acceso a evidencia | Aprobado |
