# Nivel 3 · Diagrama de componentes

> **Proyecto:** Sistema de Gestión Hospitalaria (HRA) · **Contenedor detallado:** API Backend HRA  
> **Modelo:** C4 · Nivel 3 de 4 · **Versión:** 1.0

---

## 1. Objetivo

Abrir el contenedor **API Backend HRA** del Nivel 2 y mostrar sus **componentes internos**: los módulos que conforman el monolito modular, la responsabilidad delimitada de cada uno, sus límites de dominio y cómo se comunican entre sí y con los almacenes de datos y servicios externos.

| Aspecto | Descripción |
|---|---|
| **Pregunta que responde** | ¿Cómo se estructura internamente el backend hospitalario y qué función cumple cada módulo? |
| **Audiencia** | Arquitectos de software y equipo de desarrollo backend |
| **Qué es un componente** | Una unidad lógica de software que agrupa funcionalidades cohesivas y expone una interfaz pública explícita. En la arquitectura HRA, cada **módulo funcional** del monolito modular constituye un componente |
| **Nivel anterior** | `Nivel2-DiagramadeContenedores.md` |
| **Siguiente nivel** | `Nivel4-DiagramadeCodigo.md` |

---

## 2. Diagrama

<!-- imagen #09 — C4 Nivel 3: Diagrama de Componentes del Backend HRA -->

```mermaid
flowchart TD

%% Entrada externa
subgraph ENTRADA["CLIENTE WEB"]
    SPA["Aplicación Web (SPA)"]
end

%% Contenedor API Backend HRA
subgraph API_CONTAINER["CONTENEDOR: API BACKEND HRA (MONOLITO MODULAR NESTJS)"]
    
    API_REST["<b>API REST Entrypoint</b><br>Rutas `/api/v1`, cookies HttpOnly,<br>contratos Zod y filtros RFC 7807."]

    subgraph MODULOS["MÓDULOS DEL MONOLITO MODULAR"]
        Usuarios["<b>Identidad y Acceso</b><br>Cuentas, credenciales Argon2id, roles y permisos."]
        Pacientes["<b>Pacientes</b><br>Filiación, datos de contacto y representación legal."]
        Citas["<b>Citas Médicas</b><br>Programación de turnos, cupos y reservas."]
        Atenciones["<b>Atenciones Clínicas</b><br>Registro de consultas médicas y diagnósticos."]
        Resultados["<b>Resultados Médicos</b><br>Órdenes diagnósticas, laboratorio e informes PDF."]
        Notificaciones["<b>Notificaciones</b><br>Despacho asíncrono vía Outbox y alertas al paciente."]
        Auditoria["<b>Auditoría</b><br>Pistas inmutables en modo solo inserción."]
    end
end

%% Almacenes y Externos
subgraph ALMACENES["ALMACENES DE DATOS"]
    BD[("PostgreSQL 16")]
    Cache[("Redis 7")]
    Storage[("MinIO S3")]
end

subgraph SERVICIOS_EXTERNOS["SERVICIOS EXTERNOS"]
    RENIEC["Servicio RENIEC"]
    Firma["Firma Digital (Médico)"]
    SMTP["Servidor SMTP"]
end

%% Flujos de entrada
SPA -->|HTTPS y JSON| API_REST
API_REST --> Usuarios
API_REST --> Pacientes
API_REST --> Citas
API_REST --> Atenciones
API_REST --> Resultados

%% Interacción entre módulos
Citas -->|Consulta validez del paciente| Pacientes
Atenciones -->|Verifica cita programada| Citas
Resultados -->|Asocia a la atención médica| Atenciones
Citas -.->|Encola OutboxEvent| Notificaciones
Resultados -.->|Encola OutboxEvent| Notificaciones

Pacientes -.->|Evento de modificación sensible| Auditoria
Citas -.->|Evento de reserva o cancelación| Auditoria
Atenciones -.->|Evento de registro clínico| Auditoria

%% Módulos a infraestructura / externos
Pacientes -->|"SQL (Drizzle ORM)"| BD
Pacientes -->|"Adapter RENIEC (validación DNI)"| RENIEC
Citas -->|"SQL transaccional (Drizzle ORM)"| BD
Citas -->|"Candado atómico SET con NX y expiración"| Cache
Atenciones -->|"SQL (Drizzle ORM)"| BD
Resultados -->|"SQL (Drizzle ORM)"| BD
Resultados -->|"Adapter Firma (firma digital médico)"| Firma
Resultados -->|"Firma tras verificar publicación y acceso al resultado"| Storage
Notificaciones -->|"Worker Outbox / SMTP TLS"| SMTP
Auditoria -->|"SQL solo INSERT — inmutable"| BD
Usuarios -->|"SQL (Drizzle ORM)"| BD

%% Estilos
style ENTRADA fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#fff
style API_CONTAINER fill:#0f172a,stroke:#22c55e,stroke-width:2px,color:#fff
style MODULOS fill:#1e293b,stroke:#64748b,stroke-dasharray: 5 5,color:#fff
style ALMACENES fill:#1e293b,stroke:#fbbf24,stroke-width:2px,color:#fff
style SERVICIOS_EXTERNOS fill:#1e293b,stroke:#eab308,stroke-width:2px,color:#fff

style API_REST fill:#312e81,stroke:#818cf8,color:#fff
style Usuarios fill:#14532d,stroke:#4ade80,color:#fff
style Pacientes fill:#14532d,stroke:#4ade80,color:#fff
style Citas fill:#14532d,stroke:#4ade80,stroke-width:2px,color:#fff
style Atenciones fill:#14532d,stroke:#4ade80,color:#fff
style Resultados fill:#14532d,stroke:#4ade80,color:#fff
style Notificaciones fill:#14532d,stroke:#4ade80,color:#fff
style Auditoria fill:#14532d,stroke:#4ade80,color:#fff
```

> **Archivo editable:** `img/fuentes/nivel3-componentes.drawio`

---

## 3. Componentes

| Componente | Responsabilidad | Funcionalidades principales | Paquete en el código |
|---|---|---|---|
| **API REST Entrypoint** | Punto de entrada unificado HTTP del contenedor | Enrutamiento `/api/v1`, cookies `HttpOnly`, validación con esquemas Zod y filtro RFC 7807. | `apps/api/src/` |
| **Identidad y Acceso** | Gestión de identidad y control de acceso | Autenticación Argon2id, RBAC con 9 roles fijos, representación de pacientes y sesiones rotativas. | `apps/api/src/modules/identity/` |
| **Pacientes** | Filiación e identidad de usuarios de salud | Registro de pacientes, filiación y validación asistida de DNI en admisión (`RC07`, `RC08`). | `apps/api/src/modules/pacientes/` |
| **Citas Médicas** | Planificación y gestión de turnos asistenciales | Catálogo de especialidades, programación de agendas, reserva concurrente y control de estados de citas. | `apps/api/src/modules/citas/` |
| **Atenciones Clínicas** | Registro asistencial | Gestión de consultas del médico, anamnesis y prescripción clínica básica. | `apps/api/src/modules/atenciones/` |
| **Diagnósticos y Resultados** | Apoyo al diagnóstico e informes | Carga de resultados de laboratorio e imágenes en MinIO y validación facultativa (`HU07`, `RC05`, `RC06`). | `apps/api/src/modules/diagnosticos/` |
| **Notificaciones** | Comunicación automatizada hacia los usuarios | Despacho asíncrono y resiliente de confirmaciones y alertas mediante Outbox Pattern hacia SMTP. | `apps/api/src/modules/notificaciones/` |
| **Auditoría y Trazabilidad** | Registro forense de operaciones sensibles | Almacenamiento inmutable en modo solo inserción (`append-only`) de eventos de acceso a datos clínicos. | `apps/api/src/modules/auditoria/` |

---

## 4. Relaciones entre componentes

| Origen | Destino | Descripción | Tipo de comunicación |
|---|---|---|---|
| Aplicación Web (SPA) | API REST Entrypoint | Peticiones HTTPS con payload JSON y credenciales en cookies `HttpOnly` | HTTPS / JSON |
| API REST Entrypoint | Módulos de negocio | Despacha la llamada al caso de uso correspondiente vía Guards y NestJS | Inyección de dependencias NestJS |
| Citas Médicas | Pacientes | Verifica la vigencia del paciente antes de confirmar el cupo | Invocación a la API pública del módulo |
| Atenciones Clínicas | Citas Médicas | Verifica que el paciente tenga una cita confirmada en el turno actual | Invocación en memoria vía API pública |
| Diagnósticos y Resultados | Atenciones Clínicas | Asocia la orden diagnóstica a la atención clínica de origen | Invocación en memoria vía API pública |
| Citas Médicas | Notificaciones | Notifica la reserva o reprogramación de cita | Inserción en tabla `outbox` en la misma transacción |
| Diagnósticos y Resultados | Notificaciones | Notifica que un informe de laboratorio está disponible | Inserción en tabla `outbox` en la misma transacción |
| Todos los módulos | Auditoría | Registra acciones clínicas críticas de lectura o modificación | Inserción inmutable (`audit_events`) |

---

## 5. Relaciones con contenedores y sistemas externos

| Componente | Destino | Descripción | Protocolo | Patrón aplicado |
|---|---|---|---|---|
| Todos los módulos | Base de Datos (PostgreSQL 16) | Cada módulo gestiona y persiste **únicamente sus propias tablas** con Drizzle ORM | SQL transaccional | **Repository** |
| Citas Médicas | Caché (Redis 7) | Consulta disponibilidad de turnos y aplica candados de reserva distribuida | Redis Protocol | **Decorator / Mutex** |
| Diagnósticos y Resultados | Almacén de Archivos (MinIO S3) | Sube y genera URLs temporales de 15 minutos para PDFs e imágenes | S3 API / HTTPS | **Adapter** |
| Pacientes | Servicio RENIEC | Consulta identidad y filiación oficial para emisión de boleta de cita | HTTPS / REST | **Adapter (ReniecPort)** |
| Diagnósticos y Resultados | Servicio Firma Digital | Autentica el informe médico con la firma digital del doctor validador | HTTPS / REST | **Adapter (FirmaDigitalPort)** |
| Notificaciones | Servidor SMTP / MailHog | Despacha correos electrónicos mediante worker en segundo plano | SMTP / TLS | **Outbox / Adapter** |

---

## 6. Reglas del monolito modular

| # | Regla | Motivo de diseño |
|---|---|---|
| 1 | **Despliegue unificado:** Todos los componentes se empaquetan y ejecutan juntos en un único contenedor de backend NestJS. | Simplifica la operación hospitalaria, evitando sobrecostos de infraestructura y orquestación distribuida innecesaria. |
| 2 | **Encapsulamiento por módulo:** Un módulo solo puede interactuar con otro mediante la interfaz pública exportada (`index.ts`). Verificado con `pnpm depcruise`. | Prohíbe que dependencias internas de un módulo filtren detalles de implementación hacia otros módulos. |
| 3 | **Aislamiento estricto de tablas:** Ningún módulo puede consultar (`SELECT`) ni modificar (`INSERT/UPDATE`) tablas que pertenezcan al esquema de otro módulo. | Mantiene la independencia de datos, permitiendo extraer un módulo a microservicio en el futuro sin refactorizar la base de datos. |
| 4 | **Aislamiento de sistemas externos:** Las integraciones externas (SMTP, MinIO) se encapsulan en adaptadores dentro de infraestructura. | Si el servicio de correo o almacenamiento cambia de SDK, solo se actualiza una clase sin afectar el negocio. |
| 5 | **Clean Architecture interna:** Cada módulo se organiza internamente en cuatro capas concéntricas (Dominio en TS puro, Aplicación, Infraestructura, Presentación). | Garantiza que las reglas de salud no dependan de frameworks web, librerías ORM ni bases de datos. |
