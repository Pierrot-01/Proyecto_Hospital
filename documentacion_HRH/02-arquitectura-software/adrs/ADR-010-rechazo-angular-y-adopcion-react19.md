# ADR-010: Rechazo de Angular y Adopción Definitiva de React 19 + Radix UI

**Fecha:** 2026-11-07  
**Estado:** Aprobado  
**Decisores:** Jhony Sulca Mendoza, Antigravity (Arquitecto)  
**Revisor:** OpenCode (Implementador)  

---

## 1. Contexto y Problema

Durante la fase exploratoria del proyecto (Fase 01), se generó un boilerplate de referencia en `tecnologia/boilerplate-clean-arquitecture/` basado en Angular 18 con RxJS y Karma.

Sin embargo, el Hospital Regional Docente de Las Mercedes tiene requerimientos estrictos de accesibilidad universal (WCAG 2.2 AA para pacientes adultos mayores), rendimiento en dispositivos móviles con baja conectividad (evitar colas presenciales de las 05:00 AM) y un diseño de autor no genérico guiado por tokens de diseño institucionales sin depender de librerías CSS pesadas.

Necesitábamos tomar una decisión arquitectónica definitiva sobre el framework de cliente web antes de inicializar la fase de desarrollo guiado por especificaciones (SDD).

---

## 2. Opciones Consideradas

1. **Mantener Angular 18:**
   * *Ventajas:* Clean architecture bien delimitada por módulos, inyección de dependencias nativa.
   * *Desventajas:* Bundle inicial pesado para redes móviles 3G/4G del hospital; RxJS impone una sobrecarga cognitiva severa para el equipo; ecosistema de librerías visuales fuertemente acoplado a Angular Material (diseño genérico de Google, viola la Regla de Oro 2 de diseño institucional propio); soporte para primitivas headless complejas menos maduro que en el ecosistema React.
2. **Migrar a React 19 + Vite + TypeScript Strict + Radix UI + Motion:**
   * *Ventajas:*
     * Rendimiento sobresaliente y bundle ultra ligero con Vite.
     * Primitivas Headless de **Radix UI**: manejan el 100% de la accesibilidad (teclado, ARIA, foco en modales) sin imponer ni un solo pixel de CSS, permitiendo que el 100% de la interfaz responda a los Tokens CSS de Las Mercedes.
     * Servidor de estado optimizado mediante **TanStack Query v5** con control de cancelación de peticiones (`AbortController`) y soporte para *Skeletons*.
     * Ecosistema unificado de tipado extremo compartiendo esquemas **Zod** y contratos OpenAPI con el backend de NestJS en TypeScript.

---

## 3. Decisión

Se decide **rechazar Angular 18** como framework frontend del proyecto y **adoptar definitivamente React 19 + Vite + Radix UI Headless + TanStack Query v5 + Motion**.

El código de referencia de Angular se archiva en `documentacion_HRH/referencia/boilerplate-angular/` exclusivamente con fines de trazabilidad académica.

---

## 4. Consecuencias

* **Positivas:**
  * Cumplimiento estricto de la Regla de Oro 2 (Cero componentes prefabricados) y Regla de Oro 5 (WCAG 2.2 AA).
  * Consistencia de TypeScript estricto entre frontend y backend.
  * Flexibilidad total para implementar el visor de radiografías en HTML5 Canvas y microinteracciones fluidas con Motion.
* **Mitigación de riesgos:**
  * Se mantiene la disciplina de Clean Architecture en el frontend separando la capa de presentación de la capa de casos de uso y llamadas API mediante hooks de TanStack Query y adaptadores tipados.

