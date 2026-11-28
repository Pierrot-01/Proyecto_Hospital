# ADR-012: Adopción de NestJS (Fastify) y Sustitución de Spring Boot

**Fecha:** 2026-11-07  
**Estado:** Aprobado (Supera al ADR-002 de Fase 01)  
**Decisores:** Jhony Sulca Mendoza, Antigravity (Arquitecto)  
**Revisor:** OpenCode (Implementador)  

---

## 1. Contexto y Problema

En la fase inicial de análisis (Fase 01), el `ADR-002` proponía el uso de Java con Spring Boot y Spring Modulith para el backend modular.

Posteriormente, durante el análisis de viabilidad técnica y definición del Stack Tecnológico Definitivo (`documentacion_HRH/07-investigacion-tecnologica/02-stack-tecnologico-definitivo.md` y `README_FIRST.md`), se identificaron las siguientes necesidades críticas:
1. **End-to-End Type Safety:** Capacidad de compartir esquemas de validación Zod y contratos de datos directamente entre el cliente web (React 19) y el servidor sin capas intermedias complejas de generación de código multimodelo (Java $\leftrightarrow$ TypeScript).
2. **Huella de Memoria y Latencia:** Necesidad de alto throughput con Fastify para atender los picos de conexión a las 05:00 AM para reserva de citas médicas.
3. **Clean Architecture Estricta en TypeScript:** Mantener el dominio del negocio libre de dependencias externas en TypeScript puro (`domain/`).

---

## 2. Decisión

Se decide **sustituir Spring Boot / Spring Modulith por NestJS con adaptador Fastify y Drizzle ORM**, manteniendo el enfoque de Clean Architecture y monolito modular.

* El `ADR-002` de Fase 01 queda formalmente marcado como **Superado (Superseded)** por este ADR-012.
* La persistencia se realiza con **PostgreSQL 16** mediante **Drizzle ORM** (TypeScript puro sin decoradores invasivos en las entidades de dominio).

---

## 3. Consecuencias

* **Positivas:**
  * Unificación de lenguaje (TypeScript Strict) en todo el ciclo de vida del software.
  * Consumo reducido de RAM frente a la JVM en entornos de despliegue hospitalario.
  * Compatibilidad nativa con esquemas Zod en runtime y OpenAPI 3.0.
* **Mitigación de riesgos:**
  * Los límites entre módulos se protegen mediante Clean Architecture y reglas de ESLint (`dependency-cruiser`).

