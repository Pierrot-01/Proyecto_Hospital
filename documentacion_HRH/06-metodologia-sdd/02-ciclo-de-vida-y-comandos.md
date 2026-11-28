# 02. Ciclo de Vida y Comandos en Spec-Driven Development

Spec Kit organiza el desarrollo en un flujo disciplinado y lineal de fases. Cada fase produce artefactos concretos que sirven de entrada inmutable para la siguiente.

```mermaid
flowchart TD
    C["🏛️ 1. CONSTITUTION<br/>Reglas no negociables (.specify/memory/constitution.md)"] --> S["📝 2. SPECIFY<br/>Definición funcional (specs/XXX/spec.md)"]
    S --> CL["🔍 3. CLARIFY<br/>Puerta de calidad: Detección de ambigüedades"]
    CL --> P["📐 4. PLAN<br/>Arquitectura técnica (specs/XXX/plan.md, contracts/)"]
    P --> T["📋 5. TASKS<br/>Lista atómica de tareas (specs/XXX/tasks.md)"]
    T --> A["⚖️ 6. ANALYZE<br/>Auditoría de consistencia entre artefactos"]
    A --> I["⚙️ 7. IMPLEMENT<br/>Ejecución y pruebas paso a paso"]
```

---

## Detalle de cada fase

### Fase 1: Constitución (`/speckit.constitution`)
* **Cuándo se ejecuta:** Una sola vez al configurar el proyecto (o cuando hay una decisión de arquitectura fundacional).
* **Entrada:** Principios del equipo, restricciones de seguridad, patrones arquitectónicos obligatorios, stack tecnológico aprobado.
* **Salida:** Archivo `.specify/memory/constitution.md`.
* **Regla:** Es el filtro supremo. Si una propuesta técnica en fases posteriores viola la constitución, la IA debe rechazarla o solicitar excepción explícita.

### Fase 2: Especificación (`/speckit.specify`)
* **Cuándo se ejecuta:** Al inicio de cada requerimiento o módulo funcional (ej. `001-autenticacion-y-rbac`).
* **Entrada:** Descripción en lenguaje natural del requerimiento de usuario.
* **Salida:** Archivo `specs/[id-feature]/spec.md`.
* **Contenido obligatorio:**
  * Historias de usuario con criterios de aceptación (*Given-When-Then*).
  * Casos de uso y actores involucrados.
  * Límites y casos borde (qué ocurre si falla un servicio externo, si hay duplicidad, si no hay cupos).

### Fase 3: Clarificación (`/speckit.clarify`)
* **Cuándo se ejecuta:** Inmediatamente después de generar `spec.md` y **antes** de cualquier diseño técnico.
* **Rol de la IA:** La IA actúa como auditor riguroso de requerimientos. Examina la especificación buscando:
  * Suposiciones implícitas no declaradas.
  * Ambigüedades en reglas de negocio.
  * Conflictos con historias de usuario previas.
* **Interacción:** La IA formula 3 a 5 preguntas directas al desarrollador. Con las respuestas, actualiza el `spec.md`.

### Fase 4: Planificación Técnica (`/speckit.plan`)
* **Cuándo se ejecuta:** Una vez que la especificación funcional está libre de ambigüedades.
* **Entrada:** `spec.md` + `constitution.md`.
* **Salida:** `specs/[id-feature]/plan.md` y subartefactos:
  * `contracts/`: Especificaciones OpenAPI (YAML/JSON) o interfaces TypeScript.
  * `data-model.md`: Entidades, tablas, relaciones y restricciones de integridad.
  * `research.md`: Justificación técnica de alternativas y compensaciones (*trade-offs*).

### Fase 5: Desglose en Tareas (`/speckit.tasks`)
* **Cuándo se ejecuta:** Antes de iniciar la codificación.
* **Entrada:** `plan.md` y `contracts/`.
* **Salida:** `specs/[id-feature]/tasks.md`.
* **Características de las tareas:**
  * Cada tarea tiene un identificador único y estable (ej. `T001`, `T002`).
  * Especifica la ruta exacta de los archivos a crear o modificar.
  * Tienen dependencias explícitas (ej. *T003 depende de T001 y T002*).
  * Están agrupadas lógicamente: configuración base, modelo de datos, lógica de dominio, controladores/APIs, frontend, pruebas.

### Fase 6: Análisis de Consistencia (`/speckit.analyze`)
* **Propósito:** Revisión cruzada automatizada.
* **Verifica:**
  * ¿Todas las historias de usuario de `spec.md` tienen componentes que las resuelvan en `plan.md`?
  * ¿Todas las tareas de `tasks.md` apuntan a elementos definidos en `plan.md`?
  * ¿Existe alguna violación a la `constitution.md`?

### Fase 7: Implementación (`/speckit.implement`)
* **Cuándo se ejecuta:** Durante el desarrollo activo.
* **Mecanismo:** El desarrollador o la IA toma una tarea específica de `tasks.md`, escribe el código necesario, ejecuta los tests automatizados para validar que cumple el contrato y la marca como completada (`[X]`).

