# 05. Constitución Oficial del Proyecto HRA (`constitution.md`)
**Documento Supremo de Gobernanza Arquitectónica y Directrices para Agentes de IA**  
*Hospital Regional Docente de Las Mercedes · Arquitectura de Software (IS-488) · UNSCH*

---

> [!IMPORTANT]
> En la metodología **Spec-Driven Development (SDD)** con **GitHub Spec Kit**, este archivo representa la **Constitución (`.specify/memory/constitution.md`)**. 
> Establece las leyes permanentes y restricciones inmutables que todo plan (`plan.md`), contrato (`contracts/`) y tarea (`tasks.md`) debe respetar obligatoriamente.

---

## 1. Principios Arquitectónicos Supremos

1. **Prioridad Absoluta a la Integridad Clínica:**  
   Ningún requerimiento de rendimiento, interfaz o velocidad de entrega puede comprometer la integridad de una cita médica ni la confidencialidad de una historia clínica.
2. **Desacoplamiento Estricto del Dominio (Clean Architecture):**  
   El núcleo del negocio (entidades, reglas médicas y casos de uso) se escribe en **TypeScript puro** y reside en la capa `domain/`. Queda terminantemente prohibido importar decoradores o clases de NestJS, Fastify o del ORM dentro de esta capa.
3. **Contratos Primero (*Contract-First*):**  
   No se implementa ningún endpoint en el backend ni ninguna pantalla en el frontend sin antes haber definido su especificación **OpenAPI 3.0** y su esquema de validación **Zod** en el paquete de contratos compartidos.
4. **Diseño de Autor No Genérico:**  
   La interfaz gráfica del hospital debe construirse exclusivamente a partir de los **Tokens CSS institucionales** de Las Mercedes y primitivas **Headless de Radix UI**, animadas con **Motion**. Se prohíbe el uso de componentes prediseñados de librerías tipo Bootstrap o Tailwind UI genérico.

---

## 2. Stack Tecnológico Aprobado (Inmutable)

| Capa | Tecnologías Permitidas | Tecnologías Prohibidas |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite, TypeScript Strict, Tokens CSS nativos, Radix UI Primitives, Motion, TanStack Query v5, Zod. | Bootstrap, Material UI, Tailwind UI prefabricado, jQuery, llamadas directas con `fetch` no encapsulado. |
| **Backend** | NestJS (con Fastify Adapter), TypeScript Strict, Clean Architecture, Drizzle ORM. | Express clásico sin tipar, PHP, arquitecturas monolíticas no modulares sin capas. |
| **Persistencia** | PostgreSQL 16 con extensión `pgvector`. | MongoDB para datos relacionales de citas, SQLite en producción. |
| **Concurrencia / Caché** | Redis 7 con algoritmo Redlock. | Candados en memoria local de un solo proceso Node.js. |
| **Archivos Pesados** | MinIO (Object Storage compatible con S3). | Columnas `BLOB` o `bytea` en PostgreSQL para PDFs o placas radiográficas. |
| **Resiliencia** | Transactional Outbox Pattern para mensajería asíncrona. | Envío síncrono de correos dentro de la transacción de reserva de cita. |

---

## 3. Compuertas de Calidad para el Ciclo SDD (*Quality Gates*)

Para que una funcionalidad sea promovida desde la especificación hasta el código final, debe superar 4 compuertas de verificación:

```mermaid
flowchart LR
    G1["Puerta 1: Clarify<br/>0 ambigüedades en spec.md"] --> G2["Puerta 2: Plan Review<br/>Alineación con la Constitución"]
    G2 --> G3["Puerta 3: Task Atomicity<br/>Tareas T001.. con rutas exactas"]
    G3 --> G4["Puerta 4: Test & Verify<br/>Pruebas unitarias + WCAG 2.2"]
```

1. **Compuerta 1 (`/speckit-clarify`):** El `spec.md` no debe contener términos vagos (*"rápido"*, *"amigable"*, *"a veces"*). Debe tener criterios de aceptación en formato *Given-When-Then* y casos borde definidos.
2. **Compuerta 2 (`/speckit-plan`):** El `plan.md` debe validar que la solución técnica no introduzca dependencias no aprobadas ni viole el aislamiento de capas.
3. **Compuerta 3 (`/speckit-tasks`):** Cada tarea de `tasks.md` debe apuntar a un archivo específico y tener dependencias claras.
4. **Compuerta 4 (`/speckit-implement`):** La implementación debe incluir pruebas unitarias para el caso de uso y pruebas de accesibilidad por teclado en el frontend.

---

## 4. Salvaguardas de Seguridad y Ética Médica

* **Privacidad de Pacientes (Ley N° 29733):**
  * Toda comunicación cliente-servidor utiliza HTTPS estricto.
  * Tokens de sesión almacenados exclusivamente en cookies `HttpOnly; SameSite=Strict; Secure`.
  * Los datos enviados al módulo RAG de IA deben ser previamente desidentificados.
* **Trazabilidad:**  
  Toda modificación sobre el estado de un informe médico (aprobación, rechazo, firma) debe registrar el usuario responsable, timestamp e IP en la tabla de auditoría.

