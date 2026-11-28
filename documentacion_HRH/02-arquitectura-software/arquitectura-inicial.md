# Arquitectura inicial del sistema HRA

## Diagrama de arquitectura

<!-- imagen #01 — Arquitectura Inicial General del Sistema HRA -->

```mermaid
flowchart TD

%% =========================
%% ACTORES
%% =========================
subgraph ACTORES["ACTORES DEL SISTEMA"]
    Paciente["<b>Paciente</b><br>Reserva citas y descarga resultados"]
    Admision["<b>Personal de Admisión</b><br>Registra pacientes y gestiona turnos"]
    Medico["<b>Médico / Profesional</b><br>Registra atenciones y firma diagnósticos"]
    AdminTI["<b>Administrador de TI</b><br>Gestiona roles, catálogos y auditoría"]
end

%% =========================
%% PRESENTACIÓN
%% =========================
subgraph PRESENTACION["CAPA DE PRESENTACIÓN"]
    Web["<b>Aplicación Web (SPA)</b><br>React 19 · TypeScript (Vite)<br>Radix UI · Tokens CSS — HTTPS"]
    API["<b>API Backend (NestJS + Fastify)</b><br>Monolito Modular · Clean Architecture<br>Cookies HttpOnly · Zod · RBAC"]
end

%% =========================
%% LÓGICA DE NEGOCIO (MÓDULOS)
%% =========================
subgraph NEGOCIO["LÓGICA DE NEGOCIO — MONOLITO MODULAR"]
    Usuarios["<b>Usuarios y Autenticación</b><br>Credenciales, roles y tokens JWT"]
    Pacientes["<b>Gestión de Pacientes</b><br>Filiación, historia clínica y DNI"]
    Citas["<b>Citas y Programación</b><br>Agendas, cupos y reserva concurrente"]
    Atenciones["<b>Atenciones Clínicas</b><br>Consultas médicas y evolución"]
    Resultados["<b>Diagnósticos y Resultados</b><br>Laboratorio, imágenes y PDFs"]
    Notificaciones["<b>Notificaciones</b><br>Correos y alertas asíncronas"]
    Auditoria["<b>Auditoría</b><br>Pistas inmutables — solo INSERT"]
end

%% =========================
%% DATOS Y ALMACENAMIENTO
%% =========================
subgraph DATOS["DATOS Y CACHÉ"]
    BD[("PostgreSQL 16<br>Garantía ACID — Transacciones")]
    Cache[("Redis 7<br>Caché y Candados Distribuidos")]
    Storage[("MinIO / S3<br>PDFs e Imágenes Médicas")]
end

%% =========================
%% SISTEMAS EXTERNOS
%% =========================
subgraph EXTERNOS["SERVICIOS EXTERNOS"]
    RENIEC["<b>Servicio RENIEC</b><br>Validación DNI e Identidad<br>Emisión de Boleta de Cita"]
    FirmaDigital["<b>Firma Digital</b><br>Autenticación de Informes<br>Firma Digital del Médico"]
    EmailSMS["<b>Servidor SMTP</b><br>MailHog (dev) / SMTP (prod)<br>Despacho vía Outbox Worker"]
end

%% =========================
%% FLUJO PRINCIPAL
%% =========================
ACTORES -->|"HTTPS — Navegador web"| Web
Web -->|"REST + Cookies HttpOnly"| API
API -->|"Invocación en memoria"| NEGOCIO
NEGOCIO -->|"SQL transaccional (Drizzle ORM)"| BD
Citas -->|"SET con NX y expiración — Candado Redis"| Cache
NEGOCIO -->|"S3 API — URLs temporales"| Storage

%% =========================
%% INTEGRACIONES EXTERNAS
%% =========================
Pacientes -->|"Adapter RENIEC"| RENIEC
Resultados -->|"Adapter Firma Digital"| FirmaDigital
Notificaciones -->|"Adapter SMTP / Outbox"| EmailSMS

%% =========================
%% DISTRIBUCIÓN HORIZONTAL
%% =========================
Paciente ~~~ Admision
Admision ~~~ Medico
Medico ~~~ AdminTI

Usuarios ~~~ Pacientes
Pacientes ~~~ Citas
Citas ~~~ Atenciones
Atenciones ~~~ Resultados
Resultados ~~~ Notificaciones
Notificaciones ~~~ Auditoria

BD ~~~ Cache
Cache ~~~ Storage

%% =========================
%% ESTILOS — Un color por capa
%% =========================
style ACTORES fill:#0c4a6e,stroke:#38bdf8,stroke-width:2px,color:#fff
style PRESENTACION fill:#1e1b4b,stroke:#818cf8,stroke-width:2px,color:#fff
style NEGOCIO fill:#14532d,stroke:#22c55e,stroke-width:2px,color:#fff
style DATOS fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fff
style EXTERNOS fill:#7c2d12,stroke:#f97316,stroke-width:2px,color:#fff

style Paciente fill:#075985,stroke:#38bdf8,color:#fff
style Admision fill:#075985,stroke:#38bdf8,color:#fff
style Medico fill:#075985,stroke:#38bdf8,color:#fff
style AdminTI fill:#075985,stroke:#38bdf8,color:#fff

style Web fill:#312e81,stroke:#a5b4fc,color:#fff
style API fill:#312e81,stroke:#a5b4fc,color:#fff

style Usuarios fill:#15803d,stroke:#4ade80,color:#fff
style Pacientes fill:#15803d,stroke:#4ade80,color:#fff
style Citas fill:#166534,stroke:#86efac,stroke-width:2px,color:#fff
style Atenciones fill:#15803d,stroke:#4ade80,color:#fff
style Resultados fill:#15803d,stroke:#4ade80,color:#fff
style Notificaciones fill:#15803d,stroke:#4ade80,color:#fff
style Auditoria fill:#14532d,stroke:#6ee7b7,color:#fff

style BD fill:#92400e,stroke:#fde68a,color:#fff
style Cache fill:#92400e,stroke:#fde68a,color:#fff
style Storage fill:#92400e,stroke:#fde68a,color:#fff

style RENIEC fill:#9a3412,stroke:#fdba74,color:#fff
style FirmaDigital fill:#9a3412,stroke:#fdba74,color:#fff
style EmailSMS fill:#9a3412,stroke:#fdba74,color:#fff
```

## Descripción

La arquitectura del sistema HRA (Hospital Regional Docente de Las Mercedes) se organiza en cuatro capas limpias con límites de integración desacoplados:

- **Presentación:** Gestiona la interacción de los usuarios mediante una aplicación web de una sola página (SPA) responsiva y accesible (WCAG 2.2 AA) construida en **React 19 + TypeScript + Radix UI Primitives**. Toda comunicación se canaliza hacia la **API Backend en NestJS (Fastify)** mediante cookies seguras `HttpOnly`, protección CSRF y contratos validados con **Zod**.
- **Lógica de negocio:** Organizada bajo un enfoque de **monolito modular con Clean Architecture**. Cada módulo encapsula un dominio funcional del hospital en TypeScript puro (sin dependencias del framework ni del ORM):
  - *Usuarios y Autenticación:* Gestión de credenciales seguras (Argon2id), roles fijos, sesiones rotativas y tokens JWT protegidos.
  - *Gestión de Pacientes:* Registro asistido con validación de DNI ante RENIEC para emisión de la boleta de atención con clave web inicial.
  - *Citas y Programación:* Gestión de agendas médicas, disponibilidad de turnos, reserva concurrente con candados en Redis 7 y transacciones ACID.
  - *Atenciones Clínicas:* Registro asistencial de consultas médicas.
  - *Diagnósticos y Resultados:* Emisión de órdenes, carga de informes y autenticación mediante la **Firma Digital del médico validador** antes de su publicación en MinIO S3.
  - *Notificaciones:* Despacho asíncrono y resiliente de avisos mediante **Transactional Outbox Pattern** hacia SMTP.
  - *Auditoría y Trazabilidad:* Pistas inmutables en modo solo inserción (*append-only*) para estricto cumplimiento de la Ley N° 29733.
- **Datos y Almacenamiento:** 
  - *Base de datos relacional (PostgreSQL 16 + Drizzle ORM):* Garantiza consistencia transaccional ACID con restricciones `UNIQUE` e integridad de datos.
  - *Caché y Concurrencia (Redis 7):* Candados atómicos `SET con NX y expiración` para cupos médicos y almacenamiento de listas de revocación de sesiones.
  - *Almacenamiento de objetos (MinIO S3):* Guarda de forma privada y segura informes en PDF firmados y placas diagnósticas, con descarga directa mediante URLs prefirmadas de 15 minutos.
- **Servicios externos e integraciones:**
  - *Servicio RENIEC:* Valida la identidad ciudadana por DNI al momento de sacar la cita para emitir la boleta física con nombres oficiales y clave de acceso web.
  - *Servicio de Firma Digital:* Autentica los informes clínicos con la firma digital y colegiatura del médico validador colegiado (Ley N° 27269).
  - *Servicio SMTP:* Notificaciones asíncronas de citas y alertas clínicas (MailHog en desarrollo local).
  - *Aislamiento con el Patrón Adapter (RC07):* En producción hospitalaria se conectan a los servicios estatales/PKI; en desarrollo local y académico se utilizan adaptadores simulados (Mock / Sandbox) que implementan los mismos contratos sin dependencias bloqueantes.
