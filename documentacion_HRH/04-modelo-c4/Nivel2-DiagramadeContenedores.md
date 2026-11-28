# Nivel 2 · Diagrama de contenedores

> **Proyecto:** Sistema de Gestión Hospitalaria (HRA) – Hospital Regional Docente de Las Mercedes  
> **Modelo:** C4 · Nivel 2 de 4 · **Versión:** 1.0

---

## 1. Objetivo

Abrir la caja «Sistema HRA» del Nivel 1 y mostrar los **contenedores ejecutables** que la componen: las aplicaciones frontend, servicios backend, almacenes de datos y mecanismos de procesamiento en segundo plano, detallando las tecnologías elegidas y cómo interactúan entre sí.

| Aspecto | Descripción |
|---|---|
| **Pregunta que responde** | ¿De qué piezas de software desplegables y almacenes de datos se compone el sistema y con qué tecnología opera? |
| **Audiencia** | Arquitectos de software, desarrolladores, ingenieros DevOps y administradores de infraestructura hospitalaria |
| **Qué es un contenedor** | Una unidad de software o almacenamiento de datos ejecutable por separado (por ejemplo, una SPA web, una API REST, un motor de base de datos relacional o una caché). No equivale necesariamente a un contenedor Docker |
| **Nivel anterior** | `Nivel1-DiagramadeContextodelSistema.md` |
| **Siguiente nivel** | `Nivel3-Diagrama-de-Componentes.md` |

---

## 2. Diagrama

<!-- imagen #08 — C4 Nivel 2: Diagrama de Contenedores del Sistema HRA -->

```mermaid
flowchart TD

%% Actores
subgraph USUARIOS["USUARIOS"]
    Paciente["Paciente"]
    Personal["Personal de Admisión / Médico"]
    Admin["Administrador de TI"]
end

%% Límite del Sistema HRA
subgraph HRA_SYSTEM["SISTEMA DE GESTIÓN HOSPITALARIA (HRA)"]
    
    SPA["<b>Aplicación Web (SPA)</b><br>React 19 / TypeScript (Vite)<br>Radix UI · Tokens CSS propios · WCAG 2.2 AA."]
    
    API["<b>API Backend HRA</b><br>Monolito Modular - NestJS (Fastify)<br>Clean Architecture · Dominio en TS puro · Zod · RBAC."]
    
    Worker["<b>Workers en Segundo Plano</b><br>Outbox Worker Asíncrono<br>Despacha correos vía SMTP y ejecuta tareas programadas."]
    
    BD[("<b>Base de Datos Principal</b><br>PostgreSQL 16 + Drizzle ORM<br>Citas, pacientes, diagnósticos y pistas de auditoría.")]
    
    Cache[("<b>Caché y Concurrencia</b><br>Redis 7<br>Caché de catálogos y candados atómicos de turnos médicos.")]
    
    Storage[("<b>Almacén de Archivos Médicos</b><br>MinIO S3 Storage<br>Almacena archivos PDF de laboratorio y estudios diagnósticos.")]
end

%% Sistemas externos
subgraph EXTERNOS["SERVICIOS EXTERNOS"]
    RENIEC["<b>Servicio RENIEC</b><br>Validación DNI e Identidad<br>Emisión de Boleta de Cita"]
    Firma["<b>Servicio Firma Digital</b><br>Autenticación de Informes<br>Firma Digital del Médico"]
    SMTP["<b>Servicio SMTP</b><br>MailHog (dev) / Servidor Institucional"]
end

Paciente -->|"Usa portal web HTTPS"| SPA
Personal -->|"Accede a módulo asistencial HTTPS"| SPA
Admin -->|"Administra parámetros HTTPS"| SPA

%% SPA hacia Backend
SPA -->|"REST + Cookies HttpOnly"| API

%% Backend a Almacenes
API -->|"SQL transaccional (Drizzle ORM) Puerto 5432"| BD
API -->|"Candados SET con NX y expiración Puerto 6379"| Cache
API -->|"S3 API — URLs prefirmadas 15 min"| Storage

%% Backend a Workers
API -.-|"Encola vía Transactional Outbox"| Worker
Worker -->|"Actualiza estado en BD"| BD
Worker -->|"Despacha correos TLS 587"| SMTP

%% Backend a Servicios Externos
API -->|"Valida identidad para boleta de atención"| RENIEC
API -->|"Solicita firma digital del médico validador"| Firma

%% Estilos
style USUARIOS fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
style HRA_SYSTEM fill:#0f172a,stroke:#22c55e,stroke-width:2px,color:#fff
style EXTERNOS fill:#1e293b,stroke:#eab308,stroke-width:2px,color:#fff

style SPA fill:#1e3a8a,stroke:#60a5fa,color:#fff
style API fill:#14532d,stroke:#4ade80,stroke-width:2px,color:#fff
style Worker fill:#4c1d95,stroke:#a855f7,color:#fff
style BD fill:#78350f,stroke:#fbbf24,color:#fff
style Cache fill:#78350f,stroke:#fbbf24,color:#fff
style Storage fill:#78350f,stroke:#fbbf24,color:#fff

style RENIEC fill:#422006,stroke:#eab308,color:#fff
style Firma fill:#422006,stroke:#eab308,color:#fff
style SMTP fill:#422006,stroke:#eab308,color:#fff
```

> **Archivo editable:** `img/fuentes/nivel2-contenedores.drawio`

---

## 3. Contenedores

| Contenedor | Tecnología | Responsabilidad | Datos que maneja |
|---|---|---|---|
| **Aplicación Web (SPA)** | React 19 + TypeScript + Radix UI + Vite | Provee la interfaz gráfica interactiva adaptada para pacientes (autoservicio) y para personal asistencial (consultorios, admisión). Se ejecuta en el navegador web del usuario. | Estado volátil de interfaz, formularios y cookies de sesión seguras `HttpOnly`. |
| **API Backend HRA** | TypeScript + NestJS (Fastify Adapter) | Expone la API REST segura (`/api/v1`), ejecuta las reglas de negocio de los dominios hospitalarios, gestiona la seguridad RBAC y aplica Clean Architecture en un **monolito modular**. | Transitorios de procesamiento; delega persistencia a PostgreSQL y Redis. |
| **Workers en Segundo Plano** | Outbox Worker asíncrono (NestJS) | Ejecuta procesos fuera del hilo de respuesta HTTP: despacho de notificaciones hacia SMTP con reintentos exponenciales. | Trabajos encolados en tabla `outbox` y registros de auditoría. |
| **Base de Datos Principal** | PostgreSQL 16 + Drizzle ORM | Almacén relacional con soporte transaccional robusto (ACID), integridad referencial e índices optimizados para citas y datos clínicos. | Pacientes, profesionales, agendas, citas, diagnósticos y pistas de auditoría inmutables. |
| **Caché y Concurrencia** | Redis 7 (ioredis) | Almacena agendas médicas de alta frecuencia de consulta para acelerar búsquedas y gestiona candados atómicos de reserva concurrente de cupos. | Catálogo de especialidades, disponibilidad horaria en memoria y llaves de bloqueo distribuido. |
| **Almacén de Archivos Médicos** | MinIO S3 Storage | Almacenamiento seguro de objetos para evitar degradar el tamaño y rendimiento de la base de datos relacional. | Informes de laboratorio en PDF y resultados digitalizados descargables con URLs prefirmadas de 15 minutos. |

---

## 4. Relaciones entre contenedores

| Origen | Destino | Descripción | Protocolo |
|---|---|---|---|
| Paciente / Médico / Personal | Aplicación Web (SPA) | Navegación e interacción desde exploradores web | HTTPS |
| Aplicación Web (SPA) | API Backend HRA | Invocación de casos de uso mediante servicios REST con cookies seguras | HTTPS / JSON |
| API Backend HRA | Base de Datos Principal | Consultas y persistencia transaccional con Drizzle ORM | SQL sobre TCP (Puerto 5432) |
| API Backend HRA | Caché en Memoria (Redis) | Lectura rápida de turnos y candados de concurrencia | Protocolo RESP sobre TCP (Puerto 6379) |
| API Backend HRA | Almacén de Archivos (MinIO) | Subida y enlace seguro de documentos clínicos | HTTPS / S3 API |
| API Backend HRA | Workers en Segundo Plano | Delegación de tareas asíncronas no bloqueantes | Mensajería / Tareas en base de datos |
| Workers | Servicio SMTP | Despacho de notificaciones y confirmaciones | SMTP / TLS (Puerto 587) |
| API Backend HRA | Servicio RENIEC | Consulta de identidad oficial para emisión de boleta de cita | HTTPS / REST (Adapter) |
| API Backend HRA | Servicio Firma Digital | Autenticación del informe médico con firma digital del doctor | HTTPS / REST (Adapter) |

---

## 5. Decisiones arquitectónicas reflejadas

| Decisión | Alternativa descartada | Motivo |
|---|---|---|
| **Monolito modular con workers** | Microservicios distribuidos | El tamaño del equipo y la infraestructura hospitalaria regional aconsejan evitar la complejidad operativa de despliegues distribuidos, manteniendo la modularidad estricta en código. |
| **SPA desacoplada de API REST** | Arquitectura monolítica MVC generada en servidor | Permite evolucionar el portal de pacientes para aplicaciones móviles en el futuro sin modificar la lógica de negocio del backend. |
| **PostgreSQL para datos asistenciales** | Bases de datos documentales NoSQL | La confidencialidad y consistencia de las historias clínicas y asignación única de citas exigen garantías transaccionales ACID estrictas. |
| **Almacén de objetos MinIO/S3 para PDFs** | Almacenamiento BLOB dentro de la base de datos PostgreSQL | Guardar archivos médicos en la base de datos deteriora el tamaño de los backups y el rendimiento de las tablas transaccionales. |
| **Redis para agendas y concurrencia** | Bloqueo pesimista exclusivo a nivel de tabla en BD | Reduce drásticamente la contención y el tiempo de respuesta a menos de 1.5 segundos ante picos de demanda en apertura de turnos. |

---

## 6. Seguridad entre contenedores

| Canal de comunicación | Medida de protección |
|---|---|
| Navegador → Aplicación Web y API | Encriptación estricta de canal con HTTPS / TLS 1.3 y cabeceras HSTS. |
| Aplicación Web → API Backend | Autenticación stateless mediante tokens JWT con firma HMAC-SHA256 y roles (RBAC). |
| API Backend → Base de datos y Caché | Aislamiento en subred privada interna sin exposición pública; credenciales inyectadas mediante variables de entorno seguras. |
| Almacenamiento MinIO → Usuarios | Descarga con enlace de 15 minutos tras comprobar publicación y titularidad o representación vigente con alcance de resultados. |
| API → Sistemas externos | Almacenamiento seguro de llaves de API institucionales solo en variables del servidor. |
