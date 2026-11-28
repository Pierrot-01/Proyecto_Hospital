# ⚡ 02. El Stack Mixto y Profesional del Proyecto HRA
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 1. ¿Por qué es un "Stack Mixto y Profesional"?

El sistema emplea un **monolito modular con workers**. La API organiza sus módulos con Clean Architecture. El stack combina una interfaz institucional, persistencia relacional y almacenamiento de archivos clínicos.

```mermaid
flowchart TB
    subgraph Frontend["🎨 FRONTEND: React 19 + Radix UI + Tokens Propios"]
        F1["Vite + React 19 + TypeScript Estricto"]
        F2["Tokens CSS Propios (Sin Tailwind genérico ni Bootstrap)"]
        F3["Radix UI Headless (Accesibilidad WCAG 2.2 AA)"]
        F4["Motion (Animaciones y microinteracciones)"]
        F5["HTML5 Canvas (Visor médico de Rayos X)"]
        F6["TanStack Query v5 (Server State sin fugas de memoria)"]
    end

    subgraph Contratos["📜 CONTRATOS COMPARTIDOS (@hhrh/contracts)"]
        C1["OpenAPI 3.0 Canónico (32 Operaciones HTTP)"]
        C2["Esquemas Zod E2E (Validación idéntica en cliente y servidor)"]
    end

    subgraph Backend["⚙️ BACKEND: NestJS + Fastify + Clean Architecture"]
        B1["Fastify Adapter (Transporte HTTP)"]
        B2["Dominio TypeScript Puro (Cero decoradores, cero dependencias)"]
        B3["Drizzle ORM (Type-safe SQL queries)"]
        B4["Outbox Pattern (Garantía de entrega de eventos)"]
    end

    subgraph Infra["🗄️ INFRAESTRUCTURA Y DATOS"]
        I1["PostgreSQL 16 (Transacciones ACID e índice único de cupos)"]
        I2["Redis 7 (Candados por cupo con expiración)"]
        I3["MinIO S3 (Almacenamiento de Placas y PDFs)"]
        I4["MailHog (Servidor SMTP de pruebas para el Outbox)"]
    end

    Frontend <==> Contratos
    Contratos <==> Backend
    Backend <==> Infra
```

---

## 2. Desglose Capa por Capa: Decisiones y Justificación Técnica

### Capa 1: Frontend (Artesanal, Accesible y sin Plantillas Genéricas)
* **React 19 + Vite:** Aprovecha el nuevo compilador de React 19, acciones y renderizado reactivo ultrarrápido con arranque en milisegundos vía Vite.
* **Tokens CSS Propios (`tokens.css`, `app.css`):** Prohibido el uso de librerías prediseñadas (como Bootstrap o Tailwind UI clonado). La paleta cromática, espaciados, tipografías y sombras son de identidad institucional de Las Mercedes.
* **Radix UI Headless:** Primitivas sin estilos visuales que resuelven trampas de foco, navegación completa con tecla `Tab`, lectores de pantalla (`aria-*`) para cumplir con **WCAG 2.2 Nivel AA**. El 100% del estilo visual lo controlamos nosotros.
* **HTML5 Canvas:** Los estudios de rayos X no se descargan como archivos comunes, sino que se visualizan en un visor de Canvas con soporte para zoom, inversión de contraste y brillo clínico.

### Capa 2: Contratos de Datos Compartidos (`packages/contracts`)
* **OpenAPI 3.0 + Zod:** En lugar de sincronizar interfaces a mano, el paquete `@hhrh/contracts` expone los esquemas Zod validados en tiempo de compilación y en tiempo de ejecución.
* **End-to-End Type Safety:** Si se cambia el nombre de un campo en la base de datos o en el backend, el compilador del frontend marca error de inmediato antes de llegar a producción. **Prohibido el uso de `any`**.

### Capa 3: Backend (NestJS con Fastify y Clean Architecture)
* **NestJS con Fastify** organiza la API en módulos y delega el transporte HTTP al adaptador Fastify. El rendimiento durante la apertura de agendas debe medirse con solicitudes concurrentes de reserva.
* **El Dominio es Sagrado:** La carpeta `domain/` contiene entidades puras (`Usuario`, `Sesion`, `Rol`, `CitaMedica`) y servicios de dominio en TypeScript nativo, **sin decoradores de NestJS (`@Injectable`) ni del ORM (`@Column`)**. Si en el futuro cambiamos de framework, la lógica del negocio del hospital permanece intacta.

### Capa 4: Persistencia, Concurrencia y Almacenamiento
* **PostgreSQL 16 (ACID):** Base de datos relacional para datos estructurados (pacientes, usuarios, agendas, eventos de auditoría).
* **Redis 7** coordina intentos simultáneos mediante un candado con expiración por médico y hora. PostgreSQL impide una segunda cita activa para ese cupo mediante un índice único parcial, incluso si el candado expira.
* **MinIO (compatible con S3)** guarda los PDF y las imágenes. Para la descarga desde el portal, la API comprueba que el resultado esté publicado y que el usuario sea titular o tenga representación vigente con alcance de resultados. Solo entonces emite un enlace prefirmado válido durante 15 minutos.
* **Transactional Outbox Pattern:** Si el servidor de correos se cae, la cita médica se confirma en base de datos sin fallar; el correo se guarda en la tabla `outbox` y un proceso en segundo plano reintenta el envío cuando el servicio se restablece.
* **Ampliación futura 007.** El asistente RAG podría usar la extensión `pgvector` para búsqueda semántica.
