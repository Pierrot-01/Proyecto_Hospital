# Implementation Plan: Programación Médica, Agendas Asistenciales y Consultorios

**Feature Branch**: `003-programacion-medica` | **Fecha**: 2026-11-15 | **Especificación aprobada**: [spec.md](spec.md)  
**Input**: Feature specification from `/specs/003-programacion-medica/spec.md`  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (Hospital Las Mercedes)

---

## 1. Summary

Implementar el módulo administrativo y de gestión asistencial de **Programación Médica** del Hospital Regional Docente de Las Mercedes:
1. **Gobierno de Especialidades y Profesionales:** Mantenimiento del catálogo de especialidades y vinculación de médicos facultativos con número de colegiatura (CMP) y registro de especialista (RNE).
2. **Parrilla Semanal y Asignación de Consultorios:** Definición de turnos asistenciales (Mañana: 07:30–13:00 / Tarde: 14:00–18:30) y asignación de consultorios físicos con validación matemática de **cero solapamiento** (un médico no puede estar en dos consultorios a la vez, y un consultorio no puede tener dos médicos en la misma franja).
3. **Cálculo Dinámico de Cupos:** Generación reactiva de cupos de atención mediante intervalos promedio estimados (ej. 20 min referenciales), respetando la autonomía del acto médico físico sin sobrecargar la base de datos con millones de registros vacíos.
4. **Resiliencia ante Ausencias y Fuerza Mayor (Transactional Outbox):** Bloqueo seguro de fechas/turnos por descanso médico o feriado, cancelando masivamente las citas como `CANCELADA_HOSPITAL` e insertando notificaciones asíncronas en `outbox` en una única transacción ACID.

---

## 2. Technical Context

**Language/Version**: TypeScript 5.x en modo `strict`; Node.js 22 LTS.  
**Arquitectura**: Clean Architecture en Monolito Modular NestJS Fastify (`apps/api/src/modules/appointments/`).

**Dependencias Principales**:
- **Backend**: NestJS (Fastify adapter), `drizzle-orm`, `drizzle-kit`, `ioredis` (invalidación de cache), `nestjs-pino`, `@fastify/rate-limit`, `zod`.
- **Frontend**: React 19, Vite, Radix UI Primitives (headless y accesibles), Motion, TanStack Query v5, Zod, CSS Tokens institucionales.
- **Contratos Compartidos**: `packages/contracts/src/appointments/` (Zod + generación de tipos TypeScript End-to-End).
- **Almacenamiento**: PostgreSQL 16 para persistencia relacional transaccional y pistas de auditoría append-only; Redis 7 para cache de catálogos y disponibilidad.

---

## 3. Constitution & Golden Rules Check

| Regla / Principio | Cómo lo cumple este plan | Estado |
| :--- | :--- | :---: |
| **I. Integridad clínica y privacidad** | La gestión de agendas es exclusiva para roles autorizados (`ADMINISTRADOR` / Jefatura Médica). Ninguna operación administrativa expone historias clínicas. | **PASS** |
| **II. Dominio TS puro (Regla 3)** | `apps/api/src/modules/appointments/domain/` contiene las entidades `HorarioMedico`, `Medico`, `Especialidad` y las políticas de solapamiento en TypeScript puro sin acoplamiento a NestJS ni Drizzle. | **PASS** |
| **III. Contract-First y Type Safety (Regla 7)** | Contratos Zod compartidos en `packages/contracts` para alta de especialidades, registro de agendas y bloqueos. Prohibido `any`. | **PASS** |
| **IV. Diseño de Autor y Accesibilidad (Regla 2 y 5)** | Pantallas administrativas con tokens CSS institucionales, Radix UI headless y soporte de teclado WCAG 2.2 AA. | **PASS** |
| **V. Concurrencia y Cero Solapamiento (Regla 4)** | Validación de intervalos en memoria en capa de dominio + Transacción ACID con bloqueo a nivel de fila y constraints SQL en PostgreSQL. | **PASS** |
| **VI. Binarios fuera de la BD (Regla 6)** | No aplica (no gestiona binarios; los PDFs clínicos corresponden a Features 004/006 con MinIO). | **N/A** |
| **VII. Sin fugas de memoria (Regla 8)** | TanStack Query v5 con cancelación `AbortSignal` y estados *skeleton* en paneles de administración. | **PASS** |
| **VIII. Auditoría inmutable (Regla 9 / Ley N° 29733)** | Todo alta, cambio de consultorio o bloqueo de agenda se registra de forma inmutable append-only con usuario, fecha UTC e IP. | **PASS** |
| **IX. Resiliencia Outbox (Regla 10)** | Los bloqueos por fuerza mayor cancelan citas y encolan correos en la tabla `outbox` dentro de la **misma transacción SQL**, garantizando despacho confiable. | **PASS** |
| **Compuerta 1. Clarify** | Resuelto: Duración de cupo como promedio estimado referencial; horizonte de 30 días móviles. | **PASS** |
| **Compuerta 2. Plan Review** | Ratificado por Jhony Alberto Sulca Mendoza el 15 de noviembre de 2026. Lógica anti-solapamiento y Outbox aprobados. | **PASS** |

---

## 4. Software Architecture & Component Design

```mermaid
flowchart TD
    subgraph Client["Frontend: React 19 + Radix UI + CSS Tokens"]
        UI_AdminSched["AdminSchedulesPage (Parrilla Horaria y Turnos)"]
        UI_Specialties["SpecialtiesManager (Catálogo Asistencial)"]
        UI_BlockModal["BlockScheduleDialog (Bloqueo Fuerza Mayor)"]
    end

    subgraph API["Backend: NestJS Fastify (Clean Architecture)"]
        subgraph Presentation["Presentation Layer (Controladores)"]
            Ctrl_Sched["AdminSchedulesController (/admin/schedules)"]
            Ctrl_Spec["SpecialtiesController (/specialties)"]
            Ctrl_Docs["DoctorsController (/doctors)"]
        end

        subgraph Application["Application Layer (Casos de Uso)"]
            UC_Conf["ConfigurarAgendaSemanalUseCase"]
            UC_Block["BloquearAgendaFuerzaMayorUseCase"]
            UC_Spec["GestionarEspecialidadesUseCase"]
            UC_Doc["VincularMedicoUseCase"]
        end

        subgraph Domain["Domain Layer (TypeScript Puro)"]
            Ent_Sched["HorarioMedico (Entity)"]
            Ent_Doc["Medico (Entity)"]
            Pol_Overlap["PoliticaSolapamientoHorario (Domain Service)"]
            VO_Slot["IntervaloCupo (Value Object)"]
        end

        subgraph Infrastructure["Infrastructure Layer"]
            Repo_Sched["HorarioDrizzleRepository (PostgreSQL 16)"]
            Repo_Appt["CitaDrizzleRepository (PostgreSQL 16)"]
            Cache_Redis["RedisAvailabilityCache (Invalidación reactiva)"]
            Audit_Adp["AuditService (Append-Only SHA-256)"]
            Outbox_Adp["OutboxRepository (Transaccional)"]
        end
    end

    UI_AdminSched --> Ctrl_Sched
    UI_Specialties --> Ctrl_Spec
    UI_BlockModal --> Ctrl_Sched

    Ctrl_Sched --> UC_Conf
    Ctrl_Sched --> UC_Block
    Ctrl_Spec --> UC_Spec
    Ctrl_Docs --> UC_Doc

    UC_Conf --> Pol_Overlap
    UC_Conf --> Repo_Sched
    UC_Conf --> Cache_Redis
    UC_Conf --> Audit_Adp

    UC_Block --> Repo_Sched
    UC_Block --> Repo_Appt
    UC_Block --> Outbox_Adp
    UC_Block --> Cache_Redis
    UC_Block --> Audit_Adp
```

---

## 5. Casos de Uso y Lógica de Dominio

### A. `PoliticaSolapamientoHorario` (Dominio TS Puro)
Valida que un nuevo horario semanal $[T_{inicio}, T_{fin}]$ en el día $D$:
1. No cruce con otros horarios del **mismo médico** en el día $D$:
   $$\neg (T_{fin}^{nuevo} \le T_{inicio}^{existente} \lor T_{inicio}^{nuevo} \ge T_{fin}^{existente})$$
2. No cruce con otros horarios en el **mismo consultorio físico** en el día $D$.

### B. `ConfigurarAgendaSemanalUseCase`
1. Valida que el médico y la especialidad existan y estén en estado `ACTIVO`.
2. Verifica mediante la política de dominio la ausencia de solapamiento de horario y de consultorio.
3. Persiste la agenda en la tabla `doctor_schedules`.
4. Invalida la cache de disponibilidad de esa especialidad en Redis 7.
5. Registra el evento en auditoría inmutable.

### C. `BloquearAgendaFuerzaMayorUseCase` (Transacción ACID)
1. Recibe: `doctorId`, `fecha` y `motivo` (ej. "Descanso médico Dr. Mendoza").
2. Abre transacción PostgreSQL:
   - Identifica todas las citas en estado `RESERVADA` para ese médico y fecha.
   - Actualiza el estado de las citas a `CANCELADA_HOSPITAL` con fecha y motivo.
   - Inserta los eventos de correo correspondientes en la tabla `outbox`.
   - Registra el evento de auditoría `SCHEDULE_BLOCKED_BY_HOSPITAL`.
3. Invalida la cache de Redis para retirar los cupos de la visualización web.

---

## 6. Endpoints REST Administrativos

| Método | Ruta | Rol Requerido | Propósito |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/v1/specialties` | `PÚBLICO` / Autenticado | Listar catálogo de especialidades activas |
| `POST` | `/api/v1/admin/specialties` | `ADMINISTRADOR` | Crear nueva especialidad médica |
| `PUT` | `/api/v1/admin/specialties/:id` | `ADMINISTRADOR` | Actualizar nombre, descripción o estado activo |
| `GET` | `/api/v1/doctors` | Autenticado | Listar médicos por especialidad con CMP y RNE |
| `POST` | `/api/v1/admin/doctors` | `ADMINISTRADOR` | Vincular cuenta de usuario con rol Médico a especialidad |
| `GET` | `/api/v1/admin/schedules` | `ADMINISTRADOR` | Consultar parrilla de horarios por médico y consultorio |
| `POST` | `/api/v1/admin/schedules` | `ADMINISTRADOR` | Crear turno semanal con consultorio y duración promedio de cupo |
| `POST` | `/api/v1/admin/schedules/block` | `ADMINISTRADOR` | Bloquear agenda por fuerza mayor y cancelar citas masivamente vía Outbox |

---

## 7. Fases de Implementación Propuestas (Roadmap para tasks.md)

- **Fase 1: Contratos Zod y Dominio Puro**
  - Contratos Zod en `packages/contracts/src/appointments/schedules.schemas.ts`.
  - Política de dominio `PoliticaSolapamientoHorario` y pruebas unitarias (Vitest).
- **Fase 2: Casos de Uso y Persistencia Drizzle**
  - Casos de uso de configuración de agendas y bloqueo transaccional con Outbox.
  - Pruebas unitarias con repositorios en memoria.
- **Fase 3: Controladores y API REST**
  - `AdminSchedulesController` protegido por `RolesGuard(['ADMINISTRADOR'])`.
- **Fase 4: Frontend React 19**
  - Vistas administrativas para gestión de parrilla horaria y diálogo de bloqueo.
- **Fase 5: Verificación Integral (Gate 4)**
  - Pruebas de integración, compilación `tsc` y límites `depcruise`.

---

## 8. Ratificación de la Compuerta 2 (Plan Técnico Aprobado)

- **Director del Proyecto:** Jhony Alberto Sulca Mendoza
- **Fecha de Ratificación:** 15 de noviembre de 2026
- **Dictamen:** APROBADO (PASS)
- **Alcance ratificado:**
  1. **Dominio:** Validación anti-solapamiento de médicos y consultorios en TypeScript puro.
  2. **Cupos:** Intervalo promedio referencial (sin fijar tiempos clínicos rígidos) con horizonte móvil de 30 días.
  3. **Resiliencia:** Cancelación institucional masiva de citas a `CANCELADA_HOSPITAL` con emisión de correos vía Transactional Outbox en una única transacción PostgreSQL.

Aprobado por Antigravity: 2026-11-15

Ratificado por Jhony Alberto Sulca Mendoza: 2026-11-15


## Rectificación técnica de auditoría — 2026-11-20

La corrección COR-02 usa AgendaUnitOfWork: repositorios de agenda, citas, Outbox y auditoría comparten conexión/transacción PostgreSQL. Advisory lock por médico compartido con guardia de persistencia de reservas. Pendiente validación concurrente real.
