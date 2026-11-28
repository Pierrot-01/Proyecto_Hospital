# 05. Constitución Oficial del Proyecto HRA (`constitution.md`)
**Documento Supremo de Gobernanza Arquitectónica y Directrices para Agentes de IA**  
*Hospital Regional Docente de Las Mercedes · Arquitectura de Software (IS-488) · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza | **Co-Arquitecto:** Antigravity | **Implementador:** OpenCode  

---

> [!IMPORTANT]
> En la metodología **Spec-Driven Development (SDD)** con **GitHub Spec Kit**, este archivo representa la copia documental de la **Constitución (`.specify/memory/constitution.md`)**. 
> Establece las leyes permanentes y restricciones inmutables que todo plan (`plan.md`), contrato (`contracts/`) y tarea (`tasks.md`) debe respetar obligatoriamente.

> [!NOTE]
> **Nota de Alineación Arquitectónica y Auditoría (Noviembre 2026):**  
> Este documento ha sido alineado y sincronizado al 100% con la versión ejecutiva ratificada en `.specify/memory/constitution.md` (Versión 1.1.0). Se incorporaron formalmente los siguientes puntos para evitar discrepancias:
> 1. **Principio V (Integridad Transaccional y Concurrencia Blindada):** Garantiza que cada cupo médico pertenezca a un **único integrante (paciente exclusivo)**, eliminando las dobles reservas bajo concurrencia extrema (picos de las 05:00 AM) mediante una triple barrera: candado distribuido Redlock en Redis 7, transacción ACID Serializable en PostgreSQL 16 y constraint SQL `UNIQUE (medico_id, fecha_hora)`.
> 2. **Enmienda Constitucional ADR-011:** Incorporación en la Regla 9 de la trazabilidad forense inmutable de informes médicos con SHA-256 (`usuario_id`, `timestamp` UTC, `ip_origen`), transporte HTTPS/HSTS obligatorio y la prohibición taxativa de `localStorage`/`sessionStorage` para tokens JWT.
> 3. **Secciones 5, 6 y 7:** Reglas de verificación automática con ESLint y `dependency-cruiser`, catálogo formal de las 7 features modulares y el protocolo de gobernanza donde toda modificación exige un ADR autorizado por Jhony Sulca Mendoza.

---

## 1. Principios Arquitectónicos Supremos

### I. Prioridad Absoluta a la Integridad Clínica
Ningún requerimiento de rendimiento, interfaz o velocidad de entrega puede comprometer la integridad de una cita médica ni la confidencialidad de una historia clínica. Cero tolerancia a dobles reservas y cero exposición de datos de pacientes (cumplimiento Ley N° 29733 de Protección de Datos Personales).

### II. Dominio Sagrado y Desacoplado (Clean Architecture)
El núcleo del negocio (entidades, reglas médicas y casos de uso) se escribe en **TypeScript puro** y reside exclusivamente en la capa `domain/`. Queda terminantemente prohibido importar decoradores o clases de NestJS (`@Injectable()`, `@Controller()`), Fastify o del ORM (`drizzle-orm`) dentro de esta capa. El framework es un detalle de infraestructura y se mantiene en la periferia.

### III. Contratos Primero (*Contract-First & End-to-End Type Safety*)
No se implementa ningún endpoint en el backend ni ninguna pantalla en el frontend sin antes haber definido su especificación **OpenAPI 3.0** y su esquema de validación **Zod** en el paquete de contratos compartidos (`contracts/` o `packages/contracts`). Queda terminantemente prohibido el uso del tipo `any` en todo el proyecto.

### IV. Diseño de Autor Artesanal & Accesible (WCAG 2.2 AA)
La interfaz gráfica del hospital debe construirse exclusivamente a partir de los **Tokens CSS institucionales** de Las Mercedes y primitivas **Headless de Radix UI**, animadas con **Motion**. Se prohíbe el uso de componentes prediseñados de librerías tipo Bootstrap o Tailwind UI genérico. Toda interacción debe ser 100% navegable con teclado (`Tab`, `Escape`, `Enter`) y respetar la semántica HTML nativa.

### V. Integridad Transaccional Matemática y Concurrencia Blindada
La asignación de cupos médicos está protegida en tres capas para asegurar la exclusividad de un **único integrante (paciente)** por turno médico:
1. **Base de Datos:** Constraint SQL: `UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'`.
2. **Transacción:** Bloqueo serializable / ACID en PostgreSQL 16.
3. **Memoria:** Candado distribuido **Redlock en Redis 7** antes de escribir en disco.

---

## 2. Stack Tecnológico Aprobado (Inmutable)

| Capa | Tecnologías Aprobadas (Inmutables) | Tecnologías Terminantemente Prohibidas |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite, TypeScript Strict, Tokens CSS nativos, Radix UI Primitives (Headless), Motion, TanStack Query v5, Zod. | Bootstrap, Material UI, Tailwind UI prefabricado, jQuery, llamadas directas con `fetch` no encapsulado sin AbortController. |
| **Backend** | NestJS (con Fastify Adapter), TypeScript Strict, Clean Architecture, Drizzle ORM. | Express clásico sin tipar, PHP, arquitecturas monolíticas no modulares sin capas. Decoradores de framework en `domain/`. |
| **Persistencia** | PostgreSQL 16 con extensión `pgvector`. | MongoDB para datos relacionales de citas, SQLite en producción. |
| **Concurrencia / Caché** | Redis 7 con algoritmo Redlock. | Candados en memoria local de un solo proceso Node.js. |
| **Archivos Pesados** | MinIO (Object Storage compatible con S3) con URLs pre-firmadas temporales (15 min). | Columnas `BLOB` o `bytea` en PostgreSQL para PDFs o placas radiográficas. |
| **Resiliencia** | Transactional Outbox Pattern para mensajería asíncrona. | Envío síncrono de correos dentro de la transacción de reserva de cita médica. |
| **IA / Asistente** | Búsqueda semántica RAG con `pgvector` en PostgreSQL y filtrado estricto por paciente autenticado. | Enviar datos personales no anonimizados a APIs de IA externas. |

---

## 3. Las 10 Reglas de Oro para "NO Destruir la Web"

1. **🛑 Regla 1 (Cero Vibe Coding):** Todo desarrollo debe seguir el flujo SDD: `spec.md` $\rightarrow$ `plan.md` $\rightarrow$ `tasks.md` $\rightarrow$ Implementación. Si una tarea no está en `tasks.md`, no se programa.
2. **🛑 Regla 2 (Cero Plantillas Genéricas):** Prohibido instalar librerías con CSS preempaquetado. El 100% del estilo visual se gobierna mediante Tokens CSS propios.
3. **🛑 Regla 3 (Dominio Sagrado en TS Puro):** Ningún decorador ni biblioteca externa dentro de `domain/`.
4. **🛑 Regla 4 (Cero Doble Reserva):** Concurrencia garantizada por Constraint SQL + ACID + Redis Redlock para asegurar un único integrante por cupo.
5. **🛑 Regla 5 (Accesibilidad WCAG 2.2 AA):** Prohibido `<div onClick>`. Usar semántica nativa, roles ARIA y trampas de foco en modales.
6. **🛑 Regla 6 (Binarios Pesados Fuera de la BD):** Rayos X y PDFs van a MinIO S3 con presigned URLs de 15 minutos.
7. **🛑 Regla 7 (End-to-End Type Safety):** Prohibido `any`. Todo validado con Zod y OpenAPI 3.0.
8. **🛑 Regla 8 (Cero Fugas de Memoria en Frontend):** Toda consulta asíncrona usa TanStack Query con `AbortSignal` y estados *Skeleton*.
9. **🛑 Regla 9 (Privacidad Médica Ley N° 29733, HTTPS y Auditoría Clínica):**
   * Tokens JWT exclusivamente en cookies seguras `HttpOnly; SameSite=Strict; Secure`. Prohibido taxativamente el uso de `localStorage` o `sessionStorage` para guardar tokens de sesión o datos médicos.
   * Transporte seguro: Toda comunicación cliente-servidor exige HTTPS estricto y encabezados HSTS.
   * Texto clínico para RAG desidentificado antes de procesarse.
   * **Trazabilidad Forense de Informes:** Toda modificación de estado de un informe médico (aprobación, rechazo, firma facultativa) debe registrar obligatoriamente `usuario_id`, `timestamp` en UTC e `ip_origen` en la tabla de auditoría.
10. **🛑 Regla 10 (Resiliencia con Outbox Pattern):** Fallas en correo o SMS jamás abortan una cita médica confirmada.

---

## 4. Compuertas de Calidad SDD (*Quality Gates*)

```mermaid
flowchart LR
    G1["Puerta 1: Clarify<br/>0 ambigüedades en spec.md"] --> G2["Puerta 2: Plan Review<br/>Aprobación explícita Antigravity"]
    G2 --> G3["Puerta 3: Task Atomicity<br/>Tareas T001.. con rutas exactas"]
    G3 --> G4["Puerta 4: Test & Verify<br/>Pruebas unitarias + WCAG 2.2"]
```

* **Compuerta 1 (`/speckit.clarify`):** Criterios de aceptación en formato *Given-When-Then*, casos borde de concurrencia y validaciones de negocio resueltas.
* **Compuerta 2 (`/speckit.plan`):** Requiere obligatoriamente la firma explícita:  
  `Aprobado por Antigravity: YYYY-MM-DD`. Sin esta línea, OpenCode no procede a la fase de tareas.
* **Compuerta 3 (`/speckit.tasks`):** Desglose en tareas atómicas con rutas de archivo exactas y orden de dependencia lineal.
* **Compuerta 4 (`/speckit.implement`):** Pruebas unitarias de casos de uso (cobertura mínima 80% en dominio) y verificación de accesibilidad con teclado.

---

## 5. Verificación Automática (Enforcement)

Para evitar la degradación arquitectónica con el paso del tiempo, el proyecto implementará las siguientes reglas en el linter y CI:
* `@typescript-eslint/no-explicit-any: error`
* `eslint-plugin-boundaries` / `dependency-cruiser`: Bloqueo estricto de imports de `@nestjs/*` y `drizzle-orm` dentro de `domain/`.
* `eslint-plugin-jsx-a11y`: Bloqueo estricto de eventos de clic en elementos no interactivos (`no-static-element-interactions`).

---

## 6. Catálogo Oficial de Features (Secuencia de Ejecución)

```text
specs/
├── 001-autenticacion-y-rbac/           # HU11, HU12, HU13 (Identidad, cookies HttpOnly, roles, titularidad)
├── 002-reserva-citas/                  # HU01, HU02 (Concurrencia Redlock, cupos médicos, Outbox)
├── 003-programacion-medica/            # HU08, HU09 (Turnos y agendas de especialistas)
├── 004-carga-resultados-laboratorio/   # HU04, HU05 (Subida a MinIO S3, firma digital)
├── 005-validacion-medica/              # HU06, HU07 (Aprobación facultativa de resultados)
├── 006-entrega-resultados-minio/       # HU03, RF09 (Visor HTML5 Canvas y descarga segura)
└── 007-asistente-rag/                  # Módulo IA con pgvector, anonimización y búsqueda semántica
```

---

## 7. Gobernanza y Enmiendas

1. Esta Constitución es la **ley suprema técnica** del repositorio y prevalece sobre cualquier instrucción o sugerencia informal.
2. Ningún agente (Antigravity ni OpenCode) ni desarrollador puede alterar este documento unilateralmente.
3. Toda enmienda debe registrarse como un **ADR (Architecture Decision Record)** formal y contar con la autorización explícita de Jhony Sulca Mendoza.

**Versión**: 1.1.0 (Enmienda ADR-011) | **Ratificada**: 2026-11-07 | **Estatus**: VIGENTE E INMUTABLE
