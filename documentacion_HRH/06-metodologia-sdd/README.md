# Base de Conocimiento: Spec-Driven Development (SDD) & GitHub Spec Kit

Este directorio contiene la documentación completa y estructurada sobre la metodología **Spec-Driven Development (SDD)** y el framework de código abierto **GitHub Spec Kit** (`github/spec-kit` / `speckit.org`), recopilada como guía técnica y arquitectónica para el equipo de desarrollo del **Proyecto HRA (Hospital Regional Docente de Las Mercedes)**.

---

## Índice de Documentación

| Archivo | Descripción |
| :--- | :--- |
| **[01-fundamentos-spec-kit.md](01-fundamentos-spec-kit.md)** | Filosofía de SDD, origen, superación del *vibe coding* y principios del desarrollo guiado por contratos vivos. |
| **[02-ciclo-de-vida-y-comandos.md](02-ciclo-de-vida-y-comandos.md)** | El flujo paso a paso: Constitution $\rightarrow$ Specify $\rightarrow$ Clarify $\rightarrow$ Plan $\rightarrow$ Tasks $\rightarrow$ Implement. |
| **[03-plantillas-y-artefactos.md](03-plantillas-y-artefactos.md)** | Anatomía detallada y plantillas oficiales para `constitution.md`, `spec.md`, `plan.md` y `tasks.md`. |
| **[04-mapeo-proyecto-hospital.md](04-mapeo-proyecto-hospital.md)** | Cómo conectar directamente los entregables de Fase 01 (ADD 3.0, Actores, HU, RF, ADRs) con la metodología SDD. |
| **[05-constitucion-oficial-proyecto.md](05-constitucion-oficial-proyecto.md)** | **Constitución Oficial (`constitution.md`)** que consagra el Stack Tecnológico, las 10 Reglas de Oro y los límites inmutables del proyecto. |

---

## Resumen Rápido

**Evidencia de implementación:** [Verificación de identidad y administración de cuentas — 2026-11-26](./evidencias/verificacion-identidad-001-2026-11-26.md). Incluye resultados reportados, comprobación independiente y decisiones pendientes; no declara cerrado el backend.

* **¿Qué es SDD?**  
  Un enfoque de ingeniería donde las especificaciones técnicas y de producto son **la única fuente de verdad** (*Single Source of Truth*), actuando como contratos ejecutables y versionados que dirigen a desarrolladores y agentes de IA.
* **¿Qué es GitHub Spec Kit?**  
  La herramienta de línea de comandos (`specify-cli`) y conjunto de plantillas creada en el ecosistema GitHub para guiar agentes de IA con rigor arquitectónico.
* **Regla de Oro:**  
  *Nunca se pasa de una idea vaga directamente al código*. Primero se especifica el **QUÉ** y el **POR QUÉ** (`spec.md`), se resuelven ambigüedades (`clarify`), se planifica el **CÓMO** técnico (`plan.md`), se desglosa en tareas atómicas (`tasks.md`) y finalmente se implementa.

