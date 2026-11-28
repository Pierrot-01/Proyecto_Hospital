# Blueprint Arquitectónico: El Stack Tecnológico Definitivo
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · Arquitectura de Software (IS-488) · UNSCH*  
**Autor:** Jhony Alberto Sulca Mendoza

---

## 1. Visión y Filosofía del Stack: "High Craft, High Integrity"

El stack definitivo resuelve la tensión entre dos mundos que suelen estar divorciados:
1. **La estética y la experiencia de usuario (Frontend):** Libertad total de diseño, tipografía de precisión, microinteracciones fluidas, cero aspecto de plantilla genérica y accesibilidad universal (**WCAG 2.2 AA**).
2. **El rigor arquitectónico y transaccional (Backend):** Concurrencia protegida contra doble reserva, aislamiento de archivos pesados, resiliencia ante fallos externos y verificación modular sin sobrecoste de microservicios.

```mermaid
flowchart TB
    subgraph Client["FRONTEND (Design-Obsessed Client)"]
        direction TB
        UI["🎨 Capa Visual (Tokens CSS Propios + Microinteracciones Motion)"]
        HL["♿ Primitivas Headless (Radix UI - 0 Estilos Impuestos, 100% Accesible)"]
        WC["🔬 Web Components Nativos (Visor Canvas de Rayos X / PDFs)"]
        RQ["⚡ Server State & Caché Resiliente (TanStack Query + Zod)"]
        UI --- HL --- WC --- RQ
    end

    subgraph Bridge["EL PUENTE DE INTEGRIDAD (End-to-End Type Safety)"]
        direction LR
        Contract["📜 Contrato OpenAPI 3.0 + Esquemas Zod Compartidos<br/>(Validación bidireccional en tiempo de compilación y runtime)"]
    end

    subgraph Server["BACKEND (Monolito Modular con Clean Architecture)"]
        direction TB
        API["🚪 Delivery Layer (NestJS + Fastify HTTP Controllers)"]
        Domain["🧠 Dominio Puro en TypeScript (Cero dependencias de framework)"]
        Trans["🔒 Capa Transaccional (PostgreSQL 16 + Drizzle ORM - ACID)"]
        Cache["⚡ Bloqueos Concurrentes (Redis 7 - candado temporal por cupo)"]
        S3["📦 Object Storage Desacoplado (MinIO - Presigned URLs)"]
        Outbox["📬 Resiliencia de Notificaciones (Transactional Outbox Worker)"]
        API --- Domain --- Trans
        Trans --- Cache --- S3 --- Outbox
    end

    Client <===> Bridge <===> Server
```

---

## 2. Especificación Técnica por Capa

---

### A. Capa de Frontend: Diseño Artesanal y Control Total

| Componente | Tecnología Seleccionada | Justificación Técnica de Alto Nivel |
| :--- | :--- | :--- |
| **Núcleo & Bundler** | **Vite + React 19 + TypeScript (Strict)** | Tiempo de compilación instantáneo, soporte nativo para Server Components opcionales, Actions y optimizaciones del nuevo React Compiler (sin dependencias de `useMemo` manuales). |
| **Sistema de Diseño** | **Tokens CSS Propios + Tailwind CSS** | Cero componentes prediseñados de Bootstrap ni plantillas. Toda la identidad visual se gobierna mediante variables CSS institucionales (`--clinico-primario`, `--estado-validado`, etc.). |
| **Primitivas UI** | **Radix UI Primitives (Headless)** | Resuelve la accesibilidad difícil (trampas de foco en modales, navegación por teclado WAI-ARIA, menús contextuales, popovers) **sin imponer un solo estilo visual**. El diseño es 100% propio. |
| **Microinteracciones** | **Motion (Framer Motion)** | La librería de animación líder de la industria. Permite transiciones fluidas de diseño (*layout animations*), física de resortes elásticos para botones y diálogos, y animaciones de entrada entre pantallas sin cortes bruscos. |
| **Componentes Puros** | **Web Components (Canvas API)** | El visor de radiografías e imágenes clínicas se construye con las primitivas nativas del navegador (HTML5 Canvas y Web Workers), desacoplado del ciclo de render de React para garantizar 60 FPS estables. |
| **Gestión de Red / Caché** | **TanStack Query (v5) + Zod** | Separa el estado del servidor del estado visual. Implementa reintentos con *exponential backoff*, manejo de estados en vuelo y validación estricta del esquema de respuesta antes de pintar la UI. |

---

### B. Capa de Backend: Monolito Modular de Alta Integridad

| Componente | Tecnología Seleccionada | Justificación Técnica y Driver Arquitectónico |
| :--- | :--- | :--- |
| **Framework Base** | **NestJS (con Fastify Adapter)** | Proporciona inyección de dependencias modular inspirada en Angular/Spring. Fastify actúa como adaptador HTTP. La latencia y el volumen de reservas por segundo se evalúan con pruebas de carga del flujo completo. |
| **Estilo Arquitectónico** | **Clean Architecture (Hexagonal)** | **El Dominio se escribe en TypeScript puro.** Las entidades (`CitaMedica`, `InformeLaboratorio`) y los casos de uso (`ReservarCitaUseCase`) no importan nada de NestJS ni de bases de datos. Son testeables de forma instantánea. |
| **Base de Datos** | **PostgreSQL 16** | **DA02 (Integridad ACID):** Aislamiento transaccional estricto con restricciones de unicidad condicionales a nivel de motor SQL (`UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'`) para impedir matemáticamente doble asignación de turnos. |
| **ORM / Data Access** | **Drizzle ORM** | SQL tipado moderno con latencia cero en comparación con ORMs pesados. Genera consultas SQL legibles y migraciones reproducibles sin magia negra. |
| **Caché y Concurrencia** | **Redis 7** | **DA01 + DA02:** Candados por médico y hora con expiración para coordinar solicitudes concurrentes, y caché en RAM de catálogos médicos. |
| **Object Storage** | **MinIO (S3 Compatible)** | **DA04 (Almacenamiento Desacoplado):** Los archivos binarios pesados (PDFs de laboratorio, placas de rayos X DICOM/PNG) se guardan fuera de la base de datos relacional. Para el portal, la API verifica publicación y titularidad o representación vigente con alcance de resultados antes de firmar el enlace de 15 minutos. |
| **Resiliencia de Correo** | **Transactional Outbox Pattern** | **DA05 (Confiabilidad):** Si el servidor SMTP se cae, la cita médica se confirma en base de datos y el evento se persiste en la tabla `outbox`. Un worker en segundo plano reintenta el envío cuando el servicio se restablece. |

---

## 3. Mapeo Riguroso con los Drivers de tu Sustentación (IS-488)

Este stack responde con precisión matemática a los 7 Drivers Arquitectónicos formalizados en la Fase 01 de tu proyecto:

```mermaid
graph TD
    DA01["DA01: Rendimiento (~1000 usuarios)"] --> Sol1["Fastify Engine + Redis In-Memory Cache + Vite Bundle Ligero"]
    DA02["DA02: Integridad (Cero doble cita)"] --> Sol2["PostgreSQL Transacciones ACID + candado temporal Redis + Constraint SQL"]
    DA03["DA03: Confidencialidad y Seguridad"] --> Sol3["Cookies HttpOnly + RBAC Guards + Tokens Zod en Frontend"]
    DA04["DA04: Archivos Pesados Desacoplados"] --> Sol4["MinIO S3 con Presigned URLs temporales"]
    DA05["DA05: Resiliencia de Notificaciones"] --> Sol5["Transactional Outbox Pattern en segundo plano"]
    DA06["DA06: Mantenibilidad y Trazabilidad"] --> Sol6["Monolito Modular con Clean Architecture + Contratos OpenAPI 3.0"]
    DA07["DA07: Accesibilidad y Experiencia"] --> Sol7["Radix Headless Primitives (WCAG 2.2 AA) + Microinteracciones Motion"]
```

---

## 4. Estructura de Directorios del Repositorio (Clean Monorepo)

Para mantener una disciplina de ingeniería profesional y compartir tipos sin fricción, el proyecto se organiza como un monorepo limpio:

```text
proyecto-hospital-hra/
├── packages/
│   └── shared-contracts/            # Contratos compartidos (El puente de verdad)
│       ├── src/
│       │   ├── dtos/                # DTOs y esquemas Zod (Cita, Resultado, Paciente)
│       │   ├── enums/               # Estados de cita, roles del hospital
│       │   └── openapi.json         # Especificación OpenAPI 3.0 sincronizada
│       └── package.json
│
├── apps/
│   ├── backend/                     # API NestJS Clean Architecture
│   │   ├── src/
│   │   │   ├── core/                # Infraestructura global (Database, Redis, MinIO, Guards)
│   │   │   └── modules/             # Módulos de negocio independientes
│   │   │       ├── citas/
│   │   │       │   ├── domain/      # Entidades y Reglas de Negocio en TypeScript puro
│   │   │       │   ├── application/ # Casos de uso (ReservarCita, CancelarCita)
│   │   │       │   └── infra/       # Controlador Fastify, Repositorio Drizzle SQL
│   │   │       ├── resultados/      # Subida y validación con MinIO
│   │   │       └── notificaciones/ # Outbox Pattern worker
│   │   └── test/
│   │
│   └── frontend/                    # Cliente Web de Alto Diseño (React + Vite)
│       ├── src/
│       │   ├── core/                # Cliente HTTP tipado, Storage seguro, Router
│       │   ├── design-system/       # Tokens CSS institucionales, animaciones Motion base
│       │   ├── components/          # Botones, Modales, Skeletons basados en Radix
│       │   └── features/            # Pantallas por dominio (Citas, Resultados, Triaje)
│       │       ├── citas/
│       │       │   ├── components/  # Tarjetas animadas, selector de turnos
│       │       │   └── hooks/       # Queries y mutaciones con TanStack Query
│       │       └── resultados/      # Visor Canvas de placas y descarga de informes
│       └── index.html
│
├── docker/                          # Infraestructura local reproducible
│   ├── docker-compose.yml           # PostgreSQL 16 + Redis 7 + MinIO
│   └── minio-init/                  # Creación automática de buckets médicos
│
└── package.json
```

---

## 5. El Contrato de Diseño: Paleta Visual del Hospital Las Mercedes

Para garantizar que el frontend tenga identidad propia y jamás parezca una plantilla genérica, se formalizan los **Design Tokens** institucionales en CSS nativo:

```css
:root {
  /* 🏥 Identidad Institucional (Azul Clínico Profundo & Acento Turquesa Médico) */
  --color-brand-primary: #0a4d68;
  --color-brand-primary-hover: #083c52;
  --color-brand-accent: #088395;
  --color-brand-surface: #051923;

  /* 🩺 Estados Clínicos (Feedback Inmediato de Alta Visibilidad) */
  --color-clinical-validated: #00a896;   /* Informe revisado y firmado */
  --color-clinical-pending: #f4a261;     /* En proceso de análisis */
  --color-clinical-urgent: #e76f51;      /* Atención prioritaria / cita cancelada */

  /* 📄 Fondos y Superficies Neutras (Máxima Legibilidad Médica) */
  --bg-app: #f8fafc;
  --bg-card: #ffffff;
  --bg-muted: #f1f5f9;
  --text-main: #0f172a;
  --text-muted: #64748b;

  /* 📐 Elevaciones y Sombras Suaves (Efecto Elevado Limpio, no tosco) */
  --shadow-clinical-sm: 0 1px 3px rgba(10, 77, 104, 0.06);
  --shadow-clinical-md: 0 4px 16px rgba(10, 77, 104, 0.08);
  --shadow-clinical-lg: 0 12px 32px rgba(10, 77, 104, 0.12);

  /* ⚡ Curvas de Animación de Precisión (Física Natural) */
  --ease-spring: cubic-bezier(0.16, 1, 0.3, 1);
  --duration-fast: 150ms;
  --duration-normal: 250ms;
}
```

---

## 6. Hoja de Ruta de Ejecución Técnica (Paso a Paso)

```mermaid
flowchart LR
    P1["Paso 1: Infraestructura Base<br/>(Docker Compose: Postgres + MinIO + Redis)"] --> P2["Paso 2: Contratos & DTOs<br/>(Esquemas Zod en shared-contracts)"]
    P2 --> P3["Paso 3: Backend Core<br/>(Clean Arch en NestJS + Drizzle + Outbox)"]
    P3 --> P4["Paso 4: Frontend UI Kit<br/>(Design Tokens + Primitivas Radix + Motion)"]
    P4 --> P5["Paso 5: Integración Flujo Piloto<br/>(Reserva de Cita + Descarga MinIO)"]
```

1. **Fase de Cimientos:** Levantar el entorno local con `docker-compose` (PostgreSQL, Redis y MinIO preconfigurado con el bucket `resultados-medicos`).
2. **Fase de Contratos:** Escribir los esquemas de validación Zod de las entidades críticas (`CitaMedica`, `InformeLaboratorio`).
3. **Fase de Dominio Backend:** Implementar el caso de uso de reserva con bloqueo distribuido Redis y transacción ACID en PostgreSQL.
4. **Fase de Experiencia Frontend:** Construir el Design System propio (tipografía, tarjetas médicas animadas con *Motion*, modal accesible con *Radix*).
5. **Fase de Unión:** Conectar el frontend a los endpoints de NestJS mediante TanStack Query, logrando un flujo sin pantallas blancas, con *skeletons* elegantes y descarga segura.

