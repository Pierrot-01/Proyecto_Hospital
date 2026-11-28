# Implementation Plan: Reserva y Cancelación de Citas Médicas con Prevención Concurrente

**Branch**: `002-reserva-citas` | **Date**: 2026-11-11 | **Spec**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/002-reserva-citas/spec.md`  
**System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Autor / Director del Proyecto**: Jhony Alberto Sulca Mendoza

---

## 1. Summary

Implementar el módulo asistencial de **Gestión de Citas Médicas (Appointments)** que da respuesta directa al problema histórico de las colas de las 05:00 AM en el Hospital Las Mercedes.  
El sistema contempla:
1. Consulta de disponibilidad y horarios médicos por especialidad, profesional y fecha con respuesta en menos de 200 ms soportada por cache Redis 7.
2. Reserva de citas médicas (online para pacientes y representantes, y presencial para agentes de admisión con emisión de boleta física) blindada contra colisiones concurrentes mediante el **Triple Candado**:
   - Candado distribuido en Redis 7 (**Redlock**).
   - Transacción ACID en PostgreSQL 16 con nivel de aislamiento controlado.
   - Restricción estricta en base de datos: `UNIQUE (doctor_id, date_time) WHERE status != 'CANCELADO'`.
3. Cancelación de citas con validación de política hospitalaria de al menos **24 horas de anticipación**, liberando el cupo inmediatamente en tiempo real para otros pacientes.
4. Reprogramación consistente (RF05) desacoplada: modelada mediante cancelación oportuna ($\ge 24$h) y nueva reserva en la programación vigente, evitando bloqueos distribuidos compuestos y sobreingeniería en Redis.
5. Emisión de boleta física de atención con avisos normativos de puntualidad: presentarse 15 minutos antes y **tolerancia máxima de 10 minutos** antes de marcar la cita como ausente y atender al siguiente paciente.
6. Soporte nativo para representación directa de pacientes (un padre con su propio DNI reserva para su menor hijo).
7. Trazabilidad completa con auditoría inmutable append-only y eventos outbox.

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Monorepo**: pnpm workspaces (`@hhrh/api`, `@hhrh/web`, `@hhrh/contracts`).

**Dependencies**:
- **Backend (`apps/api`)**: NestJS Fastify, `drizzle-orm`, `drizzle-kit`, `ioredis` (candado distribuido y cache), `nestjs-pino`, `zod`.
- **Frontend (`apps/web`)**: React 19, Vite, Radix UI Primitives (headless y accesibles), Motion, TanStack Query v5, Zod, CSS Tokens institucionales de Las Mercedes.
- **Contracts (`packages/contracts`)**: Zod para validación y tipado End-to-End compartidos entre cliente y servidor.
- **Base de Datos**: PostgreSQL 16 con Drizzle ORM.
- **Cache y Bloqueos**: Redis 7.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y privacidad** | Solo el paciente titular o su representante activo pueden ver y gestionar sus citas. `ADMINISTRADOR` no altera citas sin rol asistencial. | **PASS** |
| **II. Dominio TS puro** | `apps/api/src/modules/appointments/domain/` contiene entidades (`Cita`, `HorarioMedico`), políticas (`PoliticaCancelacionCita`, `PoliticaReservaCita`) y puertos en TypeScript puro sin librerías externas. | **PASS** |
| **III. Contract-First y Type Safety** | Contratos Zod en `packages/contracts/src/appointments/` validan payload de reserva, filtros de disponibilidad y cancelación tanto en compilación como en runtime. Prohibido `any`. | **PASS** |
| **IV. Diseño de Autor y Accesibilidad** | Interfaz con Radix UI Headless + CSS Tokens institucionales de Las Mercedes; calendario accesible con teclado (`role="grid"`, `aria-label`); cero Bootstrap o Material UI. | **PASS** |
| **V. Concurrencia Cero Doble Reserva (Regla 4)** | Triple Candado: Redlock en Redis antes de persistir + Transacción ACID + Restricción SQL `UNIQUE (doctor_id, date_time) WHERE status != 'CANCELADO'`. | **PASS** |
| **VI. Regla de Cancelación $\ge 24$h** | Encapsulada en la política de dominio `PoliticaCancelacionCita.validarAnticipacion(fechaCita, fechaActual)`. | **PASS** |
| **VII. Representación Familiar (HU10)** | Un padre autenticado con su DNI puede reservar citas para sus hijos utilizando el `patientId` acreditado en la tabla `representaciones`. | **PASS** |
| **VIII. Sin fugas de memoria** | TanStack Query v5 con `AbortSignal`, reintentos exponenciales y skeletons en todas las consultas web. | **PASS** |
| **IX. Auditoría y Trazabilidad (Ley N° 29733)** | Cada reserva y cancelación invoca al `AuditService` append-only registrando usuario, IP y resultado con hash SHA-256. | **PASS** |
| **X. Resiliencia Outbox (Regla 10)** | Toda confirmación o cancelación de cita deposita un evento en `outbox` para envío asíncrono de confirmaciones por correo. | **PASS** |
| **XI. Reprogramación Consistente (RF05)** | Resuelta asistencialmente mediante cancelación responsable ($\ge 24$h) para liberar el cupo solidariamente y posterior reserva de nuevo cupo, evitando bloqueos distribuidos compuestos y deadlocks en Redis. | **PASS** |
| **XII. Tolerancia y Puntualidad Asistencial** | Instrucciones normalizadas en la boleta impresa: 15 min de anticipación, 10 min de tolerancia máxima antes de pasar a `AUSENTE` y reasignar al siguiente paciente. | **PASS** |

---

## 4. Software Architecture & Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI + CSS Tokens"]
        UI_Dispo["AvailabilityCalendar (Selector Especialidad / Médico / Turno)"]
        UI_Book["BookingDialog (Reserva para Sí o para Representado)"]
        UI_My["MyAppointmentsPage (Mis Citas + Cancelar con Regla 24h)"]
        UI_Ticket["AppointmentTicket (Boleta de Atención con @media print)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer"]
            Ctrl_Disp["AvailabilityController (/availability)"]
            Ctrl_Appt["AppointmentsController (/appointments)"]
        end

        subgraph Application["Application Layer (Use Cases)"]
            UC_Disp["ConsultarDisponibilidadUseCase"]
            UC_Book["ReservarCitaUseCase"]
            UC_Cancel["CancelarCitaUseCase"]
            UC_List["ListarCitasPacienteUseCase"]
            UC_Ticket["ObtenerTicketCitaUseCase"]
        end

        subgraph Domain["Domain Layer (TS Puro)"]
            Ent_Cita["Cita (Entity)"]
            Ent_Horario["HorarioMedico (Entity)"]
            Pol_Canc["PoliticaCancelacionCita (>= 24 horas)"]
            Pol_Res["PoliticaReservaCita (No duplicidad)"]
        end

        subgraph Infrastructure["Infrastructure Layer"]
            Lock_Redis["RedisLockAdapter (Redlock en Redis 7)"]
            Repo_Appt["CitaDrizzleRepository (PostgreSQL 16)"]
            Repo_Sched["HorarioDrizzleRepository (PostgreSQL 16)"]
            Audit_Adp["AuditService (Append-Only SHA-256)"]
            Outbox_Adp["OutboxRepository (Transaccional)"]
        end
    end

    UI_Dispo --> Ctrl_Disp
    UI_Book --> Ctrl_Appt
    UI_My --> Ctrl_Appt
    UI_Ticket --> Ctrl_Appt

    Ctrl_Disp --> UC_Disp
    Ctrl_Appt --> UC_Book
    Ctrl_Appt --> UC_Cancel
    Ctrl_Appt --> UC_List
    Ctrl_Appt --> UC_Ticket

    UC_Disp --> Repo_Sched
    UC_Book --> Lock_Redis
    UC_Book --> Pol_Res
    UC_Book --> Repo_Appt
    UC_Book --> Audit_Adp
    UC_Book --> Outbox_Adp

    UC_Cancel --> Pol_Canc
    UC_Cancel --> Repo_Appt
    UC_Cancel --> Audit_Adp
    UC_Cancel --> Outbox_Adp
```

---

## 5. Esquema Relacional de Base de Datos (Drizzle ORM)

Se incorporan las siguientes tablas al esquema de PostgreSQL:

1. **`specialties` (Especialidades Médicas):**
   - `id` (UUID PK), `code` (VARCHAR 32 UNIQUE, ej. `'CARD'`, `'PEDI'`, `'MED_GEN'`).
   - `name` (VARCHAR 100), `description` (VARCHAR 255), `active` (BOOLEAN).
2. **`doctors` (Médicos Asistenciales):**
   - `id` (UUID PK), `userId` (FK `users.id`), `specialtyId` (FK `specialties.id`).
   - `cmpNumber` (VARCHAR 20, Código de Colegio Médico), `rneNumber` (VARCHAR 20, Registro de Especialista).
   - `active` (BOOLEAN).
3. **`doctor_schedules` (Agendas y Turnos Médicos):**
   - `id` (UUID PK), `doctorId` (FK `doctors.id`), `dayOfWeek` (SMALLINT 1-7).
   - `startTime` (TIME), `endTime` (TIME), `slotDurationMinutes` (INTEGER, ej. 20 o 30).
   - `consultorio` (VARCHAR 40, ej. `'Consultorio 104 - Pabellón A'`).
   - `active` (BOOLEAN).
4. **`appointments` (Citas Médicas):**
   - `id` (UUID PK), `code` (VARCHAR 24 UNIQUE, ej. `'CIT-2026-000101'`).
   - `patientId` (FK `patients.id`), `doctorId` (FK `doctors.id`), `specialtyId` (FK `specialties.id`).
   - `dateTime` (TIMESTAMP WITH TIME ZONE NOT NULL).
   - `status` (ENUM: `'RESERVADA'`, `'CANCELADA'`, `'CANCELADA_HOSPITAL'`, `'ATENDIDA'`, `'AUSENTE'`).
   - `bookedByUserId` (FK `users.id`), `bookingChannel` (ENUM: `'WEB'`, `'VENTANILLA'`).
   - `consultorio` (VARCHAR 40).
   - `cancellationReason` (VARCHAR 255), `cancelledAt` (TIMESTAMP WITH TIME ZONE), `cancelledByUserId` (FK `users.id`).
   - `createdAt`, `updatedAt`, `version` (optimistic lock).
   - **Índice y Restricción Inmutable:**  
     `UNIQUE (doctor_id, date_time) WHERE status != 'CANCELADO' AND status != 'CANCELADA_HOSPITAL'`

---

## 6. Endpoints de la API REST (`apps/api`)

| Método | Ruta | Rol Requerido | Propósito |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/availability` | `PÚBLICO` / Autenticado | Consultar cupos disponibles por especialidad, médico y fecha |
| `POST` | `/api/v1/appointments` | `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION` | Reservar cupo médico con candado Redlock y transacción |
| `GET` | `/api/v1/appointments` | `PACIENTE`, `REPRESENTANTE`, `AGENTE_ADMISION` | Listar citas de un paciente (titular o representado) |
| `GET` | `/api/v1/appointments/:id` | Titular / Representante / Admisión | Obtener detalle de una cita específica |
| `POST` | `/api/v1/appointments/:id/cancel` | Titular / Representante / Admisión | Cancelar cita aplicando regla $\ge 24$ horas |
| `GET` | `/api/v1/appointments/:id/ticket` | Titular / Representante / Admisión | Obtener datos estructurados de boleta física de atención |

---

## 7. Fases de Implementación Propuestas (Roadmap de Tareas)

- **Fase 1: Contratos y Dominio Puro:**
  - Contratos Zod en `packages/contracts/src/appointments/`.
  - Entidades puras `Cita`, `HorarioMedico` y Value Objects.
  - Políticas de dominio `PoliticaCancelacionCita` y `PoliticaReservaCita` con pruebas unitarias.
- **Fase 2: Persistencia Drizzle y Migración SQL:**
  - Esquema en Drizzle (`specialties`, `doctors`, `doctor_schedules`, `appointments`).
  - Constraint `UNIQUE` condicional anti-doble reserva.
  - Repositorios Drizzle y semillas asistenciales iniciales (médicos y consultorios de Las Mercedes).
- **Fase 3: Concurrencia y Casos de Uso del Backend:**
  - `RedisLockService` con script lua para adquisición atómica y liberación segura de Redlock.
  - `ConsultarDisponibilidadUseCase` con cache.
  - `ReservarCitaUseCase` con candado y outbox.
  - `CancelarCitaUseCase` con regla de 24 horas y liberación de cupo.
  - `ListarCitasPacienteUseCase` y `ObtenerTicketCitaUseCase`.
  - Pruebas unitarias de casos de uso (vitest).
- **Fase 4: API REST, Guards y Controladores:**
  - `AvailabilityController` y `AppointmentsController` en NestJS Fastify.
  - Integración con `ObjectOwnerGuard` y `AuditService`.
- **Fase 5: Frontend React 19 y Vistas Accesibles:**
  - Cliente API con TanStack Query en `appointments.api.ts`.
  - Selector de horarios con tokens CSS y Radix UI en `availability-calendar.tsx`.
  - Flujo de reserva (soporte para paciente titular y para menores representados).
  - Pantalla de mis citas con botón de cancelación y diálogo modal de confirmación.
  - Vista imprimible de la boleta de atención (`@media print`).
- **Fase 6: Verificación Integral de Calidad:**
  - Pruebas unitarias de concurrencia y políticas.
  - Verificación `tsc --noEmit` en backend y frontend (0 errores).
  - Verificación `depcruise` (0 violaciones).

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15
