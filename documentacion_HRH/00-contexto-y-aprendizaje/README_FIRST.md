# 🚨 README FIRST: Manifiesto y Reglas de Oro del Proyecto HRA
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · Arquitectura de Software (IS-488) · UNSCH*  
**Autor:** Jhony Alberto Sulca Mendoza

---

> [!IMPORTANT]
> **LECTURA OBLIGATORIA PARA CUALQUIER AGENTE DE IA O DESARROLLADOR**  
> Este documento establece los **límites innegociables, principios de diseño y salvaguardas técnicas** para evitar la degradación arquitectónica, la generación de código genérico ("vibe coding") o la destrucción del sistema que estamos construyendo.
> 
> **Antes de escribir una sola línea de código, debes leer, respetar y verificar cada una de las reglas descritas aquí.**

---

## 1. Contexto del Proyecto y Estado Actual

* **El Problema:** El Hospital Regional Docente de Las Mercedes requiere digitalizar y ordenar la reserva de citas médicas y la entrega de resultados clínicos (laboratorio y rayos X), eliminando las colas presenciales de las 05:00 AM y garantizando la confidencialidad de los datos médicos.
* **Fase en la que nos encontramos:**  
  Estamos en la fase de **consolidación metodológica SDD (Spec-Driven Development)** y **definición formal del Stack Tecnológico**. 
* **Regla de Ejecución Actual:** No se empieza a picar código a ciegas. Primero se completan las especificaciones (`spec.md`), planes (`plan.md`) y la constitución del proyecto.

---

### Acuerdo de continuidad del 17 de noviembre de 2026

Todo cambio se contrasta y documenta en el SDD antes de su implementación. Para la brecha de revisión y entrega de resultados, el trabajo actual es documental y la siguiente etapa corresponde al frontend del prototipo con datos simulados. El flujo y sus decisiones pendientes se registran en [el acuerdo de resultados](../06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md). La adaptación del frontend permanece pendiente en las tareas de la Feature 005.

## 2. El Stack Tecnológico Definitivo (Inmutable)

Cualquier propuesta o código que viole este stack queda terminantemente rechazada:

```mermaid
flowchart LR
    subgraph Frontend["FRONTEND: Artesanal & Accesible"]
        F1["Vite + React 19 + TypeScript Strict"]
        F2["Tokens CSS Nativos (Paleta Las Mercedes)"]
        F3["Radix UI (Primitivas Headless - 0 estilos)"]
        F4["Motion (Microinteracciones y animaciones)"]
        F5["HTML5 Canvas Web Components (Visor Rayos X/PDF)"]
        F6["TanStack Query v5 + Zod (Server State)"]
    end

    subgraph Backend["BACKEND: Alta Integridad & Modular"]
        B1["NestJS con Fastify Adapter"]
        B2["Clean Architecture (Dominio en TS Puro)"]
        B3["PostgreSQL 16 (Transacciones ACID) + Drizzle ORM"]
        B4["Redis 7 (Candados Redlock para Concurrencia)"]
        B5["MinIO S3 (Almacenamiento de Archivos Pesados)"]
        B6["Transactional Outbox Pattern (Resiliencia SMTP)"]
        B7["pgvector en PostgreSQL (Búsqueda Semántica RAG)"]
    end

    Frontend <===>|"Contratos OpenAPI 3.0 + Zod"| Backend
```

---

## 3. Las 10 Reglas de Oro para "NO Destruir la Web"

Cualquier agente de IA o programador que participe en este proyecto debe obedecer estas 10 directrices:

### 🛑 Regla 1: Prohibido el "Vibe Coding" y el Código Desechable
* **Prohibición:** Jamás escribir código a partir de prompts vagos en el chat.
* **Obligación:** Todo desarrollo debe seguir el flujo SDD:  
  $$\text{Specification (spec.md)} \longrightarrow \text{Plan Técnico (plan.md)} \longrightarrow \text{Lista de Tareas (tasks.md)} \longrightarrow \text{Implementación}$$
* Si una tarea no está en `tasks.md`, no se programa.

### 🛑 Regla 2: Cero Plantillas Genéricas y Cero Componentes "Prefabricados"
* **Prohibición:** Prohibido instalar librerías con estilos ya hechos (Bootstrap, Material UI, Tailwind UI genérico o clones de internet).
* **Obligación:** Toda la interfaz debe construirse a partir de:
  1. Los **Design Tokens CSS institucionales** (colores de Las Mercedes, espaciados, sombras).
  2. Primitivas **Headless de Radix UI** (manejan el foco y el teclado, pero el 100% del CSS lo escribimos nosotros).
  3. Microinteracciones fluidas con **Motion**.

### 🛑 Regla 3: El Dominio del Backend es "Sagrado" (TypeScript Puro)
* **Prohibición:** Prohibido meter decoradores de NestJS (`@Injectable()`, `@Controller()`) o del ORM (`@Column()`) dentro de la carpeta `domain/`.
* **Obligación:** Las entidades (`CitaMedica`, `InformeLaboratorio`) y los casos de uso deben ser **TypeScript puro sin librerías externas**. El framework es un detalle de infraestructura y se mantiene en la periferia.

### 🛑 Regla 4: Integridad Transaccional Matemática (Cero Doble Reserva)
* **Prohibición:** Prohibido resolver la concurrencia de citas solo con validaciones en memoria (`if (citaExiste)`).
* **Obligación:** La unicidad del cupo médico debe estar blindada en tres capas:
  1. **Base de Datos:** Constraint SQL: `UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'`.
  2. **Transacción:** Bloqueo serializable / ACID en PostgreSQL.
  3. **Memoria:** Candado distribuido **Redlock en Redis 7** antes de escribir en disco.

### 🛑 Regla 5: Accesibilidad Universal Estricta (WCAG 2.2 AA)
* **Prohibición:** Prohibido el uso de etiquetas `<div>` o `<span>` con eventos `onClick`.
* **Obligación:** Usar HTML semántico nativo (`<button>`, `<main>`, `<article>`, `<time>`), atributos `aria-labelledby`, trampas de foco en modales y soporte 100% navegable con la tecla `Tab` para pacientes con discapacidad.

### 🛑 Regla 6: Archivos Binarios Pesados FUERA de la Base de Datos
* **Prohibición:** Prohibido almacenar archivos binarios (PDFs de laboratorio, placas radiográficas) como columnas `BLOB` o `bytea` en PostgreSQL.
* **Obligación:** Los archivos van exclusivamente a **MinIO (S3)**. La base de datos solo almacena el identificador del objeto, y el backend emite **URLs pre-firmadas temporales de 15 minutos** para su descarga directa.

### 🛑 Regla 7: End-to-End Type Safety Obligatorio (Prohibido `any`)
* **Prohibición:** Prohibido el uso del tipo `any` en TypeScript tanto en el frontend como en el backend.
* **Obligación:** Todo intercambio de datos entre cliente y servidor debe estar validado en tiempo de compilación y en runtime mediante esquemas **Zod** compartidos derivados de OpenAPI 3.0.

### 🛑 Regla 8: No Dejar Fugas de Memoria en el Frontend
* **Prohibición:** Prohibido hacer `fetch()` crudos dentro de `useEffect` sin control de aborto.
* **Obligación:** Toda llamada asíncrona se gestiona mediante **TanStack Query (React Query)** con `AbortSignal`, políticas de reintento exponencial y estados de carga esqueléticos (*Skeletons*).

### 🛑 Regla 9: Seguridad de Datos Clínicos y Privacidad (Ley N° 29733)
* **Prohibición:** Prohibido guardar JWTs en `localStorage` (vulnerable a XSS) y prohibido enviar datos personales (DNI, nombres) a modelos de IA.
* **Obligación:** 
  * Tokens JWT en cookies seguras `HttpOnly; SameSite=Strict; Secure`.
  * Todo texto médico que pase al asistente **RAG** debe ser previamente anonimizado.
  * Búsquedas vectoriales filtradas estrictamente con `WHERE paciente_id = :idAutenticado`.

### 🛑 Regla 10: Resiliencia ante Fallos Externos (Outbox Pattern)
* **Prohibición:** Prohibido que la caída de un servicio secundario (servidor de correos SMTP, servicio de SMS) cancele o haga fallar una cita médica ya registrada.
* **Obligación:** La cita se confirma de inmediato en base de datos; la notificación se guarda en la tabla `outbox` y un worker en segundo plano reintenta el envío cuando el servicio vuelva a estar en línea.

---

## 4. Estado de Ruta: Próximos Pasos

```mermaid
flowchart LR
    A["1. Consolidar SDD Metodología<br/>(En progreso)"] --> B["2. Carpeta de Stack Tecnológico<br/>(En progreso)"]
    B --> C["3. Levantar Docker Compose Base<br/>(PostgreSQL + Redis + MinIO)"]
    C --> D["4. Paquete de Contratos Compartidos<br/>(Zod + DTOs)"]
    D --> E["5. Primera Feature SDD:<br/>001-reserva-citas"]
```

> **Cualquier cambio propuesto a esta arquitectura debe ser consultado y justificado con su respectivo ADR (Architecture Decision Record).**

