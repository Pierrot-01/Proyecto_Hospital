# 01. Fundamentos de Spec-Driven Development (SDD) y GitHub Spec Kit

## 1. Contexto Histórico: El Fin del "Vibe Coding"

Con el auge de los modelos de lenguaje (LLMs) y los asistentes de codificación (GitHub Copilot, Cursor, Claude Code, Gemini CLI), surgió el fenómeno conocido coloquialmente como **"Vibe Coding"**:
* Consiste en describir ideas vagas en el chat de la IA esperando que genere aplicaciones enteras de forma mágica.
* **Problemas graves del Vibe Coding en proyectos reales:**
  1. **Deriva Arquitectónica:** La IA introduce dependencias arbitrarias o incompatibles entre sí.
  2. **Pérdida de Restricciones:** Olvido de requerimientos de seguridad, rendimiento y buenas prácticas a medida que el historial de chat crece.
  3. **Ausencia de Trazabilidad:** Imposible sustentar ante un jurado o cliente por qué una clase, función o endpoint existe o a qué requisito responde.
  4. **Código Frágil y Deuda Técnica Inmediata:** Dificultad extrema para depurar, refactorizar o mantener la solución.

**Spec-Driven Development (SDD)** nace formalmente de la mano de GitHub como la respuesta ingenieril a este problema.

---

## 2. Los Principios Centrales de SDD

### Principio 1: Las especificaciones son contratos ejecutables
En metodologías tradicionales, las especificaciones solían ser documentos estáticos (PDFs o Word) que quedaban desactualizados tan pronto se iniciaba la programación.
En SDD:
* La especificación vive en el repositorio (`git`) en formato Markdown estructurado.
* Tanto el desarrollador como el agente de IA consultan y actualizan este contrato en cada iteración.
* Ningún cambio de código es válido si no deriva de una especificación aprobada.

### Principio 2: Separación estricta entre el "Qué" y el "Cómo"
* **Fase de Especificación (`spec.md`):** Describe exclusivamente el comportamiento esperado del sistema, los roles de usuario, las reglas de negocio y los casos borde. **No se menciona tecnología, frameworks ni bases de datos.**
* **Fase de Planificación (`plan.md`):** Traduce esa especificación en decisiones arquitectónicas, modelos de datos, contratos de API (OpenAPI) y esquemas técnicos.

### Principio 3: El desarrollador como Arquitecto y Revisor
En lugar de desgastarse escribiendo código repetitivo (código *boilerplate*, DTOs, validaciones CRUD), el ingeniero de software opera en un nivel superior:
1. Define las reglas de juego globales (**Constitución**).
2. Valida la coherencia de los requerimientos y resuelve dudas críticas (**Compuerta de Clarificación**).
3. Evalúa la arquitectura y aprueba los contratos técnicos (**Plan**).
4. Supervisa la ejecución controlada de las tareas (**Implementación**).

---

## 3. GitHub Spec Kit (`github/spec-kit`)

GitHub Spec Kit es un kit de herramientas de código abierto agnóstico a agentes que proporciona:
1. **`specify-cli`:** Herramienta de línea de comandos para inicializar proyectos y gestionar el ciclo de especificaciones.
2. **Plantillas probadas:** Formatos estandarizados para gobernar el proyecto y definir características.
3. **Comandos de agente integrados:** Slash-commands (`/speckit.specify`, `/speckit.plan`, `/speckit.tasks`, etc.) para interactuar de forma ordenada con el agente de IA.

