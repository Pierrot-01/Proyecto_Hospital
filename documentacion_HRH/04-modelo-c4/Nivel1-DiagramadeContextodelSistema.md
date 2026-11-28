# Nivel 1 · Diagrama de contexto del sistema

> **Proyecto:** Sistema de Gestión Hospitalaria (HRA) – Hospital Regional Docente de Las Mercedes  
> **Modelo:** C4 · Nivel 1 de 4 · **Versión:** 1.0

---

## 1. Objetivo

Mostrar el **Sistema Hospitalario HRA como una sola caja**: quiénes interactúan con él (pacientes, personal médico, asistencial y administrativo) y con qué sistemas externos del ecosistema de salud estatal se comunica. Es la vista de mayor nivel y la primera que se presenta a directivos, auditores de salud y equipo técnico.

| Aspecto | Descripción |
|---|---|
| **Pregunta que responde** | ¿Qué es el sistema hospitalario HRA, quién lo usa y con qué servicios externos se integra? |
| **Audiencia** | Directores médicos, jefatura de estadística e informática, auditores de salud, equipo de desarrollo y operaciones |
| **Qué NO muestra** | Tecnologías de implementación, frameworks, servidores, bases de datos ni módulos internos |
| **Siguiente nivel** | `Nivel2-DiagramadeContenedores.md` |

---

## 2. Diagrama

<!-- imagen #07 — C4 Nivel 1: Diagrama de Contexto del Sistema HRA -->

```mermaid
flowchart TD

%% Personas
subgraph PERSONAS["PERSONAS — Actores del Sistema (documentacion_HRH/01-analisis-de-sistema)"]
    Paciente["<b>Paciente / Representante</b><br>Persona<br>Reserva citas, recibe boleta con credenciales<br>y descarga sus resultados firmados."]
    Admision["<b>Personal de Admisión</b><br>Persona<br>Registra pacientes con DNI, valida identidad<br>y emite boleta de cita con acceso web."]
    Medico["<b>Médico Validador</b><br>Persona<br>Evalúa estudios clínicos y estampa su<br>firma digital para autenticar resultados."]
    AdminTI["<b>Administrador / Auditor</b><br>Persona<br>Gestiona roles, horarios médicos y<br>supervisa pistas de auditoría."]
end

%% Sistema en alcance
subgraph ALCANCE["SISTEMA EN ALCANCE"]
    HRA["<b>Sistema HRA</b><br>Sistema de Software<br>Plataforma para gestión de citas médicas<br>y entrega segura de resultados diagnósticos."]
end

%% Sistemas externos reales
subgraph EXTERNOS["SERVICIOS EXTERNOS"]
    RENIEC["<b>Servicio RENIEC</b><br>Sistema Externo<br>Valida DNI y provee nombres oficiales<br>para la boleta y filiación del paciente."]
    Firma["<b>Servicio Firma Digital</b><br>Sistema Externo (PKI)<br>Autentica informes clínicos con la<br>firma digital y sello del médico."]
    Notificador["<b>Servicio SMTP</b><br>Servicio Externo (MailHog/SMTP)<br>Envía notificaciones de citas y alertas."]
    Storage["<b>Almacenamiento MinIO S3</b><br>Servicio Externo (S3 API)<br>Almacena informes PDF firmados y placas."]
end

%% Relaciones
Paciente -->|"Consulta disponibilidad, reserva<br>citas y descarga resultados"| HRA
Admision -->|"Registra filiación asistida con DNI<br>y emite boleta con clave web"| HRA
Medico -->|"Registra atenciones y autoriza<br>resultados con su firma digital"| HRA
AdminTI -->|"Configura roles, horarios<br>y monitorea auditoría"| HRA

HRA -->|"Valida identidad ciudadana con DNI<br>para emitir boleta oficial"| RENIEC
HRA -->|"Solicita estampado de firma digital<br>del médico validador en el PDF"| Firma
HRA -->|"Despacha avisos clínicos<br>vía Outbox hacia SMTP"| Notificador
HRA -->|"Emite URLs prefirmadas de 15 min<br>para descarga del PDF firmado"| Storage

%% Estilos — azul para personas, verde para sistema, naranja para externos
style PERSONAS fill:#0c4a6e,stroke:#38bdf8,stroke-width:2px,color:#fff
style ALCANCE fill:#0f172a,stroke:#22c55e,stroke-width:3px,color:#fff
style EXTERNOS fill:#7c2d12,stroke:#f97316,stroke-width:2px,color:#fff

style Paciente fill:#075985,stroke:#38bdf8,color:#fff
style Admision fill:#075985,stroke:#38bdf8,color:#fff
style Medico fill:#075985,stroke:#38bdf8,color:#fff
style AdminTI fill:#075985,stroke:#38bdf8,color:#fff

style HRA fill:#14532d,stroke:#22c55e,stroke-width:3px,color:#fff

style RENIEC fill:#9a3412,stroke:#f97316,color:#fff
style Firma fill:#9a3412,stroke:#f97316,color:#fff
style Notificador fill:#9a3412,stroke:#f97316,color:#fff
style Storage fill:#9a3412,stroke:#f97316,color:#fff
```

> **Archivo editable:** `img/fuentes/nivel1-contexto.drawio`

---

## 3. Personas (usuarios)

| Persona | Descripción | Qué hace en el sistema |
|---|---|---|
| **Paciente** | Usuario asistencial que requiere atención médica | Consulta disponibilidad de turnos por especialidad, reserva citas ambulatorias, reprograma o cancela, y visualiza/descarga informes de laboratorio e imágenes. |
| **Personal de Admisión** | Personal administrativo de ventanilla y admisión hospitalaria | Valida la identidad y filiación del paciente, gestiona citas asignadas por ventanilla, emite fichas de atención y bloquea agendas por contingencias. |
| **Médico / Profesional** | Especialista asistencial en consultorios o servicios de diagnóstico | Consulta la lista de pacientes citados en el día, registra la evolución de la atención clínica, prescribe exámenes diagnósticos y emite diagnósticos con firma. |
| **Administrador de TI** | Encargado del soporte técnico y gobernanza del sistema | Gestiona el catálogo de consultorios y especialidades, asigna roles y permisos según el principio de menor privilegio, y supervisa las pistas de auditoría. |

---

## 4. Sistemas

| Sistema | Tipo | Responsabilidad | Quién lo construye / opera |
|---|---|---|---|
| **Sistema HRA** | Sistema en alcance | Automatiza el flujo asistencial de citas, emisión de boletas con credenciales de acceso y entrega web segura de resultados con firma médica. | Monolito Modular (NestJS Fastify + React 19) |
| **Servicio RENIEC** | Sistema externo | Valida en línea la autenticidad del DNI para asegurar que la boleta de atención y la cuenta del paciente contengan nombres y filiación oficiales. | RENIEC / Plataforma de Interoperabilidad (PIDE) |
| **Servicio Firma Digital** | Sistema externo (PKI) | Estampa la firma digital oficial del médico validador en los informes de laboratorio y radiología para conferirles autenticidad y validez legal. | Infraestructura de Firma Digital (MINSA / PKI) |
| **Servicio SMTP** | Sistema externo (ACT-10) | Envía avisos de citas y alertas por correo electrónico (MailHog en desarrollo / SMTP institucional en producción). | Servidor de correo |
| **Almacenamiento MinIO S3** | Sistema externo (ACT-11) | Almacena y sirve de forma privada informes PDF firmados mediante URLs pre-firmadas temporales de 15 minutos. | Instancia local / Cloud S3 |

---

## 5. Relaciones

| Origen | Destino | Descripción | Protocolo |
|---|---|---|---|
| Paciente / Representante | Sistema HRA | Solicita citas, recibe boleta con acceso web y descarga resultados firmados | HTTPS (React 19 SPA) |
| Personal de Admisión | Sistema HRA | Registra pacientes con DNI, valida identidad y emite boleta con clave temporal | HTTPS (React 19 SPA) |
| Médico Validador | Sistema HRA | Registra atenciones, evalúa resultados y autoriza el informe con su firma digital | HTTPS (React 19 SPA) |
| Administrador / Auditor | Sistema HRA | Administra catálogos hospitalarios, credenciales y monitorea trazas de auditoría | HTTPS (React 19 SPA) |
| Sistema HRA | Servicio RENIEC | Consulta identidad oficial por DNI para registro asistido y emisión de boleta | HTTPS / REST (Adapter) |
| Sistema HRA | Servicio Firma Digital | Solicita estampillado digital con el certificado del médico validador | HTTPS / REST (Adapter) |
| Sistema HRA | Servicio SMTP | Despacha alertas de citas confirmadas y resultados disponibles vía Outbox | SMTP / TLS |
| Sistema HRA | Almacenamiento MinIO | Verifica publicación y permisos sobre el informe antes de emitir un enlace de 15 minutos | S3 API / HTTPS |

---

## 6. Decisiones y supuestos

| # | Decisión o supuesto | Motivo |
|---|---|---|
| 1 | Onboarding mediante Boleta de Atención | En ventanilla, al validar el DNI contra RENIEC, se imprime la boleta de la cita médica que incluye el DNI y la contraseña/código de acceso temporal a la web, permitiendo al paciente consultar sus resultados desde casa sin volver al hospital. |
| 2 | Autenticación de Resultados con Firma Médica | Los informes clínicos (laboratorio e imágenes) no son PDFs anónimos: son autenticados con la firma digital del médico validador colegiado, garantizando autenticidad, integridad y no repudio legal (Ley N° 27269). |
| 3 | Aislamiento mediante Patrón Adapter (RC07) | En producción hospitalaria se conecta a las APIs de RENIEC y PKI; en desarrollo local y entorno universitario se utilizan adaptadores simulados (Mock / Sandbox) que implementan los mismos puertos sin requerir credenciales gubernamentales de pago. |
| 4 | Resiliencia ante fallos en correo (Outbox Pattern) | Si el servidor SMTP no responde, la confirmación de la cita no se cancela: la notificación se encola y un worker reintenta el despacho. |
| 5 | Archivos pesados fuera de base de datos (Regla 6) | Los PDFs de laboratorio e imágenes no se guardan como BLOBs en PostgreSQL; van a MinIO S3 y se descargan con enlaces temporales de 15 minutos. |

### Pendientes por definir

| Tema | Detalle |
|---|---|
| Integración con el Sistema de Información Hospitalaria nacional (SIS / FUA) | Evaluar la sincronización con el Formato Único de Atención digital del Seguro Integral de Salud en la fase 2. |
| Proveedor de mensajería móvil instantánea (WhatsApp API) | Evaluar costos y viabilidad para el envío de recordatorios automáticos 24 horas antes de la cita para reducir el ausentismo hospitalario. |
