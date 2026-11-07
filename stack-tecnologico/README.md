# Stack Tecnológico Definitivo: Hospital Las Mercedes

Este directorio contiene la especificación técnica profunda de cada capa y componente del sistema del **Hospital Regional Docente de Las Mercedes (Proyecto HRA)**, garantizando que el diseño frontend sea de alto nivel visual y el backend mantenga integridad transaccional absoluta.

---

## Índice de Componentes del Stack

| Archivo | Capa / Enfoque | Tecnologías Clave |
| :--- | :--- | :--- |
| **[01-frontend-design-system.md](./01-frontend-design-system.md)** | **Frontend (Artesanal y Accesible)** | Vite, React 19, Tokens CSS propios, Radix UI Headless, Motion (Framer Motion), Canvas Web Components. |
| **[02-backend-clean-architecture.md](./02-backend-clean-architecture.md)** | **Backend (Alta Integridad)** | NestJS, Fastify, Clean Architecture (Dominio en TS puro), Monolito Modular, OpenAPI 3.0. |
| **[03-datos-concurrencia-almacenamiento.md](./03-datos-concurrencia-almacenamiento.md)** | **Persistencia e Infraestructura** | PostgreSQL 16 (Transacciones ACID), Drizzle ORM, Redis 7 (Redlock), MinIO S3, Outbox Pattern. |
| **[04-modulo-rag-ia.md](./04-modulo-rag-ia.md)** | **Inteligencia Artificial Clínica** | `pgvector` en PostgreSQL 16, LangChain / SDK IA, Embeddings clínicos, Búsqueda Semántica con filtro RBAC. |

---

## Principio de Simetría (End-to-End Type Safety)

Tanto el frontend como el backend están desarrollados en **TypeScript estricto**:
* Comparten contratos de datos mediante esquemas **Zod** y definiciones OpenAPI.
* Si se modifica una columna en la base de datos o un parámetro en el backend, el compilador del frontend marca el error de inmediato antes de que el código llegue a producción.

