# 📚 Centro de Documentación y Contexto: Proyecto HRA
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes (Chiclayo) · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 🧭 ¿Por dónde empezar?

Si deseas entender el proyecto rápidamente, estudiar las decisiones arquitectónicas o autorizar los siguientes pasos de desarrollo, dirígete directamente al módulo **`00. Contexto y Aprendizaje`**:

👉 **[00. Centro de Contexto y Aprendizaje](00-contexto-y-aprendizaje)**
* **[01-vision-del-sistema-y-hospital.md](00-contexto-y-aprendizaje/01-vision-del-sistema-y-hospital.md):** El problema real de las colas a las 05:00 AM, actores, las 13 HU y los 7 Requisitos Funcionales.
* **[02-stack-mixto-profesional.md](00-contexto-y-aprendizaje/02-stack-mixto-profesional.md):** Justificación técnica del stack mixto (React 19 + Radix UI + NestJS Fastify + Clean Architecture + Postgres + Redis 7 + MinIO S3 + Zod).
* **[03-metodologia-sdd-y-compuertas.md](00-contexto-y-aprendizaje/03-metodologia-sdd-y-compuertas.md):** Cómo funciona el desarrollo guiado por especificaciones (SDD) y las 4 compuertas de calidad para evitar el *vibe coding*.
* **[04-bitacora-de-cambios-y-decisiones.md](00-contexto-y-aprendizaje/04-bitacora-de-cambios-y-decisiones.md):** Trazabilidad completa de cada hito y cambio realizado en el proyecto con sus justificaciones y aprendizajes.
* **[05-tablero-de-control-del-director.md](00-contexto-y-aprendizaje/05-tablero-de-control-del-director.md):** Estado de las 7 features, tareas completadas vs pendientes y las 3 decisiones actuales que Jhony debe autorizar.

---

## 🗂️ Índice Completo de Documentación

| Módulo | Descripción | Contenido Clave |
| :---: | :--- | :--- |
| **[00. Contexto y Aprendizaje](00-contexto-y-aprendizaje)** | Portal principal del Director del Proyecto. | Visión, stack mixto, metodología SDD, bitácora de decisiones y tablero de control. |
| **[01. Análisis del Sistema](01-analisis-de-sistema)** | Requisitos y especificación SEI. | Actores, historias de usuario (HU01–HU13), requisitos funcionales (RF01–RF07), atributos de calidad y escenarios. |
| **[02. Arquitectura de Software](02-arquitectura-software)** | Estructura macro y decisiones formales (ADRs). | Estilo monolito modular, Clean Architecture y registros formales (`ADR-010` al `ADR-012`). |
| **[03. Diseño de Software](03-diseño-de-software)** | Principios y patrones de diseño interno. | Principios SOLID, Repository, Outbox Pattern, Unit of Work y Factories. |
| **[04. Modelo C4](04-modelo-c4)** | Diagramas arquitectónicos en Mermaid. | Niveles 1 (Contexto), 2 (Contenedores), 3 (Componentes) y 4 (Código y Secuencia). |
| **[05. Stack Tecnológico](05-stack-tecnologico)** | Fichas técnicas de cada componente. | Frontend accesible, backend modular, concurrencia con Redis y persistencia de binarios en MinIO. |
| **[06. Metodología SDD](06-metodologia-sdd)** | Framework Spec Kit y Constitución. | Guías paso a paso del ciclo de vida SDD, comandos de Spec Kit y Constitución Oficial del proyecto. |
| **[07. Investigación Tecnológica](07-investigacion-tecnologica)** | Análisis comparativo desde primeros principios. | Evaluación exhaustiva de Java, TypeScript, Go, C#, Python y frameworks para sistemas de salud. |

## Ubicación operativa tras la reorganización

Documentación centralizada en `documentacion_HRH/`. Aplicación en [web_HRH](../web_HRH/README.md). Las [especificaciones SDD](../specs/) y la [Constitución](../.specify/memory/constitution.md) permanecen en la raíz. Los comandos históricos de aplicación se ejecutan ahora desde `web_HRH/`. El material de `referencia/` no pertenece a la aplicación activa.
