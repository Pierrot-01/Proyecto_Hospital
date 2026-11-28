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
```

---

## 2. Detalle de Cada Decisión y Cambio Realizado

---

### Hito 1: Análisis del Sistema y Modelo C4 (Octubre 2026)
* **¿Qué se hizo?** Se levantaron las 13 Historias de Usuario, los 7 Requisitos Funcionales y los atributos de calidad (ISO/IEC 25010) del Hospital Las Mercedes. Se modeló el sistema en los 4 niveles C4 (Contexto, Contenedores, Componentes y Código).
* **Decisiones tomadas:** Se establecieron las decisiones iniciales ADR-001 a ADR-009 en `Docs/01-analisis-de-sistema/07-decisiones-arquitectonicas.md`.
* **Aprendizaje para Jhony:** Un sistema hospitalario requiere separar rigurosamente los requerimientos asistenciales (citas y resultados) de los requerimientos de soporte (auditoría, administración y autenticación).

---

### Hito 2: Descarte de Angular 18 y Adopción de React 19 ([ADR-010](../../02-arquitectura-software/adrs/ADR-010-rechazo-angular-y-adopcion-react19.md))
* **¿Qué cambió?** Se descartó el prototipo exploratorio de Angular 18 con RxJS que se había creado al inicio y se adoptó **React 19 + Radix UI Headless**.
* **¿Por qué se cambió?** 
  1. Angular imponía una sobrecarga pesada de dependencias y RxJS para la accesibilidad médica.
  2. Radix UI permite tener componentes accesibles (WCAG 2.2 AA con navegación completa por teclado) controlando el 100% de los Tokens CSS sin librerías prefabricadas.
  3. React 19 junto a Vite ofrece recarga instantánea y compilación moderna en milisegundos.
* **Aprendizaje para Jhony:** No usar librerías con estilos ya hechos (Bootstrap, Tailwind genérico); la accesibilidad y el diseño de autor institucional se logran mejor con primitivas sin estilo (*Headless*).

---

### Hito 3: Selección de NestJS con Fastify en Clean Architecture ([ADR-012](../../02-arquitectura-software/adrs/ADR-012-adopcion-nestjs-fastify-reemplazo-spring.md))
* **¿Qué cambió?** Se evaluó Spring Boot vs. NestJS Fastify y se ratificó **NestJS con adaptador Fastify**.
* **¿Por qué se cambió?**
  1. Permite tener **simetría de lenguaje (TypeScript estricto)** en frontend y backend.
  2. Se comparten esquemas de validación Zod directamente mediante el paquete `@hhrh/contracts`, logrando **End-to-End Type Safety**.
  3. Fastify maneja un Throughput superior a Express para soportar picos concurrentes matutinos.
* **Aprendizaje para Jhony:** Mantener el Dominio en TypeScript puro (sin decoradores `@Injectable()` ni `@Column()`) asegura que la lógica del hospital no dependa de frameworks de moda.

---

### Hito 4: Enmienda Constitucional de Auditoría y Seguridad ([ADR-011](../../02-arquitectura-software/adrs/ADR-011-enmienda-constitucional-auditoria-https-jwt.md))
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
  3. `Docs/referencia/boilerplate-angular`: El código muerto de Angular 18 (33 archivos y 9 subcarpetas) para evitar cualquier confusión técnica.
* **¿Qué se creó?**
  * Este **Centro de Contexto y Aprendizaje (`Docs/00-contexto-y-aprendizaje/`)**, para que Jhony tenga el control total del conocimiento, pueda estudiar cada decisión y autorizar los siguientes pasos de implementación.
