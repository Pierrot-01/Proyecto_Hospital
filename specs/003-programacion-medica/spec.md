# Feature Specification: Programación Médica, Agendas Asistenciales y Consultorios

**Feature Branch**: `003-programacion-medica`  
**Feature ID**: `003`  
**Created**: 2026-11-15  
**Status**: Aprobado (Compuerta 1 Superada)  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes, la oferta asistencial es altamente dinámica y restringida por la disponibilidad de consultorios físicos y la rotación mensual de profesionales de la salud.  
Históricamente, la asignación de turnos médicos y consultorios se ha gestionado en hojas de cálculo aisladas o cuadernos de rol en Jefatura de Consulta Externa, provocando:
1. **Solapamiento de consultorios:** Dos médicos programados en el mismo consultorio físico a la misma hora.
2. **Falta de predictibilidad para el paciente:** Imposibilidad de publicar cupos con semanas de antelación para que los usuarios puedan planificar sus citas web.
3. **Gestión caótica de ausencias imprevistas:** Cuando un médico solicita descanso médico o permiso de fuerza mayor, no existe un mecanismo centralizado para dar de baja la agenda, notificar de inmediato a los pacientes afectados y liberar el consultorio físico para otro servicio.

Esta especificación formaliza el módulo administrativo y asistencial para la gestión de especialidades, vinculación de profesionales facultativos (CMP/RNE), configuración de agendas semanales por consultorio con duración paramétrica de cupos, y bloqueo programado o por fuerza mayor con emisión de avisos asistenciales a través del *Transactional Outbox*.

---

## 2. Historias de Usuario Cubiertas

- **HU08 (Gestión de especialidades, profesionales y horarios):** Como administrador o jefatura médica, quiero gestionar especialidades, profesionales médicos, horarios asistenciales y consultorios, para mantener activa la oferta de servicios de la plataforma.
- **HU09 (Notificación de cambios en citas y servicios):** Como paciente, quiero recibir avisos oportunos cuando mi cita médica programada se vea afectada por una cancelación institucional o reprogramación de la agenda del hospital.
- **RF10 (Notificaciones asíncronas):** El sistema debe enviar notificaciones asíncronas ante cambios en la programación de citas.
- **RF11 (Administración de servicios y horarios):** El sistema debe permitir administrar servicios, especialidades, consultorios y horarios asistenciales con prevención de solapamientos.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Gestión del Catálogo de Especialidades Médicas (Priority: P1)

El administrador de TI o la dirección médica registra y administra las especialidades operativas del hospital (ej. Cardiología, Pediatría, Medicina General, Ginecología, Cirugía Menor).

**Independent Test**: Crear una nueva especialidad médica; verificar que queda disponible en el catálogo de citas; inactivar una especialidad existente y comprobar que no se pueden crear nuevas agendas sobre ella, pero las citas previamente pactadas mantienen su trazabilidad histórica.

**Acceptance Scenarios**:
1. **Given** un usuario autenticado con rol `ADMINISTRADOR`, **When** registra una nueva especialidad indicando código único (ej. `CARD`), nombre oficial (ej. `Cardiología`) y descripción, **Then** el sistema la persiste en PostgreSQL en estado `ACTIVA` y genera un registro de auditoría.
2. **Given** un intento de registro con un código de especialidad ya existente, **When** se envía la solicitud, **Then** el sistema rechaza la operación con error `409 Conflict` (código de especialidad duplicado).
3. **Given** una especialidad activa que debe retirarse temporalmente de oferta, **When** el administrador la marca como inactiva, **Then** los selectores de disponibilidad para nuevas reservas dejan de mostrarla, mientras que las citas ya agendadas conservan el nombre histórico de la especialidad.

---

### User Story 2 — Vinculación de Profesionales Médicos y Credenciales (Priority: P1)

El administrador asocia un usuario con cuenta activa en el sistema y rol `MEDICO` a una o más especialidades asistenciales, acreditando su número de colegiatura (CMP) y registro de especialista (RNE).

**Independent Test**: Registrar un médico asistencial asociando su cuenta institucional, CMP y especialidad; verificar que figure en la nómina disponible para apertura de agendas.

**Acceptance Scenarios**:
1. **Given** una cuenta institucional con rol `MEDICO` y una especialidad activa, **When** el administrador vincula al profesional registrando su CMP único (ej. `CMP-45812`) y RNE correspondiente, **Then** el sistema crea la ficha médica institucional en PostgreSQL.
2. **Given** un intento de vincular a un usuario que no posee el rol `MEDICO` en la Feature 001, **When** se intenta crear la ficha asistencial, **Then** el sistema rechaza la operación con error `422 Unprocessable Entity` indicando incompatibilidad de rol.
3. **Given** un médico registrado, **When** el administrador consulta la ficha, **Then** el sistema lista sus agendas vigentes, consultorios asignados y estado de actividad.

---

### User Story 3 — Configuración de Agendas y Turnos por Consultorio (Priority: P1)

La jefatura médica configura la parrilla asistencial semanal de cada médico: día de la semana (Lunes a Sábado), rango horario (Turno Mañana: 07:30 - 13:00, Turno Tarde: 14:00 - 18:30), duración promedio estimada de cada cupo (ej. 20 minutos referenciales para distribución de citas, reconociendo la autonomía del acto médico físico sin fijar tiempos clínicos rígidos) y consultorio físico asignado (ej. *Consultorio 104 - Pabellón A*).

**Independent Test**: Configurar un turno para el Dr. Mendoza los Lunes de 08:00 a 12:00 (duración promedio estimada de 20 min) en el Consultorio 104; verificar que el cálculo genera automáticamente 12 cupos discretos disponibles en la Feature 002 dentro de un horizonte de 30 días móviles. Intentar asignar simultáneamente otro médico al Consultorio 104 en ese mismo horario y verificar el rechazo por solapamiento de consultorio.

**Acceptance Scenarios**:
1. **Given** un médico habilitado y un consultorio físico disponible, **When** se define un turno semanal con horario inicio/fin válido y duración de cupo promedio estimada (ej. 20 min referencial), **Then** el sistema valida que no existan cruces horarios y persiste la agenda en `doctor_schedules`.
2. **Given** un médico con turno ya asignado (ej. Lunes 08:00–12:00 en Consultorio 101), **When** se intenta asignarle un segundo turno en el mismo horario en otro consultorio, **Then** el sistema rechaza la solicitud con error `409 Conflict` (Solapamiento de horario del profesional médico).
3. **Given** un consultorio físico ocupado en una franja horaria, **When** se intenta programar a otro médico en ese mismo consultorio y horario, **Then** el sistema rechaza la asignación con error `409 Conflict` (Consultorio físico ya asignado a otro médico).
4. **Given** una duración promedio de cupo incompatible con el rango horario (ej. rango de 60 minutos con duración de cupo de 45 minutos no múltiplo exacto), **When** se envía la configuración, **Then** el sistema exige que el intervalo horario sea divisible exactamente por la duración del cupo.
5. **Given** la consulta de disponibilidad asistencial por pacientes, **When** el sistema proyecta los cupos de las agendas activas, **Then** solo se publican horarios dentro de una ventana máxima de 30 días continuos (horizonte móvil).

---

### User Story 4 — Bloqueo de Agenda por Fuerza Mayor o Feriado y Notificación Asistencial (Priority: P1)

Ante un descanso médico, congreso facultativo, feriado no laborable o indisponibilidad física del consultorio, la jefatura médica da de baja un turno o fecha específica de la agenda.

**Independent Test**: Bloquear la agenda del Lunes para un médico que ya tenía 4 citas reservadas; verificar que las 4 citas pasan automáticamente al estado `CANCELADA_HOSPITAL`, los cupos se retiran de la disponibilidad web, y se encolan 4 eventos en la tabla `outbox` para despacho de correos electrónicos al paciente avisando de la cancelación por fuerza mayor.

**Acceptance Scenarios**:
1. **Given** un turno médico con citas en estado `RESERVADA`, **When** el administrador registra un bloqueo por ausencia médica justificada con motivo institucional, **Then** el sistema actualiza en una sola transacción PostgreSQL todas las citas comprometidas a `CANCELADA_HOSPITAL` registrando el motivo.
2. **Given** la cancelación hospitalaria masiva por bloqueo de agenda, **When** se completa la transacción, **Then** el sistema inserta eventos en la tabla `outbox` con tipo `APPOINTMENT_CANCELLED_BY_HOSPITAL` conteniendo el correo del paciente y los datos de contacto asistencial para facilitarle una nueva reserva sin penalización.
3. **Given** una agenda bloqueada para una fecha particular, **When** un paciente consulta disponibilidad en la Feature 002, **Then** dicho turno no genera cupos disponibles.
4. **Given** el restablecimiento o reanudación de una agenda previamente bloqueada, **When** se reactiva el turno, **Then** los cupos vuelven a calcularse y mostrarse como `DISPONIBLE` para reservas web o presenciales.

---

## 4. Requisitos No Funcionales y Reglas de Calidad

1. **Prevención Matemática de Solapamientos (Regla de Dominio):**  
   Dos agendas son conflictivas si comparten el mismo `doctor_id` o el mismo `consultorio`, en el mismo `day_of_week`, y el rango $[start_1, end_1]$ intersecta con $[start_2, end_2]$. La validación debe residir en el dominio puro de TypeScript antes de consultar o escribir en la base de datos.
2. **Generación Dinámica de Cupos (Slot Splitting):**  
   Los cupos individuales no se duplican como millones de registros vacíos en base de datos. Se proyectan en memoria a partir de la agenda activa (`doctor_schedules`) y se descuentan de forma reactiva contra las citas existentes en `appointments`.
3. **Garantía Transaccional Outbox (Regla 10 de la Constitución):**  
   Si una cancelación institucional afecta a 15 pacientes, el cambio de estado de las 15 citas y la inserción de los 15 correos en `outbox` ocurren en una **única transacción ACID de PostgreSQL**. Si falla el correo, el estado no se pierde; el worker se encarga del reintento asíncrono.
4. **Auditoría Append-Only (Ley N° 29733):**  
   Toda creación, modificación, inactivación o bloqueo de agendas asistenciales genera un registro inmutable en `audit_events` con el usuario administrativo responsable, la fecha/hora UTC y la IP de origen.

---

## 5. Casos Límite y Matriz de Errores

| Caso Límite | Comportamiento del Sistema | Código HTTP |
| :--- | :--- | :---: |
| Solapamiento de médico en dos consultorios a la misma hora | Rechazo inmediato indicando cruce horario del profesional | `409 Conflict` |
| Solapamiento de consultorio físico con dos médicos | Rechazo inmediato indicando consultorio ocupado | `409 Conflict` |
| Intento de crear agenda para médico inactivo | Rechazo exigiendo activación previa de la ficha del profesional | `422 Unprocessable Entity` |
| Bloqueo de turno que afecta citas de pacientes | Cancelación masiva a `CANCELADA_HOSPITAL` + eventos Outbox | `200 OK` (Transaccional) |
| Intento de modificar agenda por un usuario no Administrador | Rechazo por política de seguridad y falta de privilegios | `403 Forbidden` |
| Asignación de rango horario invertido (ej. 13:00 a 08:00) | Validación de valor en Value Object horario | `422 Unprocessable Entity` |
