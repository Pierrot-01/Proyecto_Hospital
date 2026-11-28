# Feature Specification: Reserva y Cancelación de Citas Médicas con Prevención Concurrente

**Feature Branch**: `002-reserva-citas`  
**Feature ID**: `002`  
**Created**: 2026-11-11  
**Status**: Implemented & Verified  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes, los pacientes forman colas presenciales desde las 05:00 AM para conseguir un cupo médico en ventanilla de Admisión, exponiéndose a la intemperie y a la saturación de los servicios.  
La presente especificación define el sistema digital y presencial asistido para la consulta de disponibilidad, reserva de cupos con garantía matemática de **cero doble reserva** ante picos de concurrencia, y cancelación oportuna de citas con al menos 24 horas de anticipación para optimizar la ocupación de los consultorios.

---

## 2. Historias de Usuario Cubiertas

- **HU01 (Consultar disponibilidad):** Como paciente o representante, quiero consultar la disponibilidad de cupos por especialidad, profesional médico y fecha, para elegir el horario más conveniente.
- **HU02 (Reservar, reprogramar y cancelar citas):** Como paciente o representante, quiero reservar una cita médica o cancelar una existente con anticipación (gestionando una nueva reserva en caso de requerir reprogramación), para organizar mi atención asistencial y liberar cupos no utilizados.
- **HU04 (Atención asistida en admisión):** Como agente de admisión, quiero reservar citas presenciales para pacientes en ventanilla y emitir su boleta física impresa de atención.
- **HU10 (Reserva por representación):** Como representante legal o familiar (padre/tutor), quiero reservar citas en nombre del paciente titular vinculado sin requerir que el menor o dependiente tenga credenciales de usuario.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Consulta de Disponibilidad Médica y Horarios (Priority: P1)

Un paciente autenticado, un representante acreditado o un agente de admisión consulta los turnos y cupos disponibles de una especialidad médica o médico específico en un rango de fechas.

**Independent Test**: Consultar disponibilidad para una especialidad en una fecha determinada; verificar que solo se listen cupos con estado `DISPONIBLE`, respetando turnos asistenciales (Mañana: 07:30 - 13:00, Tarde: 14:00 - 18:30) y una latencia de respuesta menor a 200 ms.

**Acceptance Scenarios**:
1. **Given** un paciente autenticado, **When** consulta cupos para la especialidad "Cardiología" en una fecha dada, **Then** el sistema retorna los consultorios, médicos programados y cupos con estado `DISPONIBLE` ordenados cronológicamente.
2. **Given** un cupo ya reservado por otro paciente, **When** se consulta la disponibilidad de ese turno, **Then** dicho cupo no aparece como disponible ni puede ser seleccionado.
3. **Given** una fecha festiva o sin programación médica activa para la especialidad, **When** se consulta disponibilidad, **Then** el sistema responde con una lista vacía y un mensaje informativo sin errores 500.
4. **Given** una consulta de disponibilidad recurrente, **When** el sistema la procesa, **Then** responde utilizando cache en Redis 7 con un TTL de 60 segundos o invalidación reactiva inmediata ante nuevas reservas.

---

### User Story 2 — Reserva de Cita con Prevención de Doble Asignación (Priority: P1)

Un paciente (o su representante acreditado) reserva un cupo médico disponible desde la web, o un agente de admisión realiza la reserva presencial en ventanilla para un paciente, garantizando que dos solicitudes concurrentes sobre el mismo milisegundo nunca asignen el mismo cupo a dos personas distintas.

**Independent Test**: Disparar 50 solicitudes concurrentes simultáneas intentando reservar el mismo cupo médico (`medico_id` y `fecha_hora`); verificar que exactamente 1 solicitud tiene éxito (HTTP 201) y 49 reciben conflicto de concurrencia (HTTP 409) sin inconsistencia en base de datos.

**Acceptance Scenarios**:
1. **Given** un cupo con estado `DISPONIBLE`, **When** el paciente titular confirma la reserva para sí mismo, **Then** el sistema adquiere el candado distribuido Redlock, persiste la cita en PostgreSQL con estado `RESERVADA`, libera el candado y retorna el código de cita único (ej. `CIT-2026-000451`).
2. **Given** un representante legal activo (padre/tutor) autenticado con su propio DNI, **When** reserva un cupo seleccionando a su menor hijo vinculado (`patient_id`), **Then** la cita se registra a nombre del paciente titular, guardando trazabilidad de que fue tramitada por el representante.
3. **Given** dos pacientes intentando reservar simultáneamente el mismo cupo médico, **When** ambas transacciones compiten, **Then** el candado Redlock y la restricción SQL `UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'` aseguran que solo una transacción se completa y la otra recibe error `409 Conflict` con mensaje claro.
4. **Given** un paciente que ya cuenta con una cita activa en la misma especialidad y misma fecha, **When** intenta reservar otra cita duplicada, **Then** el sistema rechaza la solicitud indicando que ya posee una cita programada para esa fecha.
5. **Given** un agente de admisión en ventanilla o un paciente reservando por la web, **When** se confirma la reserva de un cupo, **Then** el sistema emite los datos estructurados para la **Boleta de Cita Médica (Ticket de Atención)** con código QR/barras, consultorio, médico, fecha/hora y las **instrucciones obligatorias de puntualidad y cancelación**:
   - *Aviso de Tolerancia:* Presentarse con 15 minutos de anticipación. Se otorgará una **tolerancia máxima de 10 minutos** respecto a la hora programada; transcurrido este tiempo de espera, el turno se considerará **AUSENTE** y se procederá a atender al siguiente paciente en lista de espera o triaje.
   - *Aviso de Cancelación:* En caso de no poder asistir, el paciente debe cancelar la cita con al menos **24 horas de anticipación** por la plataforma web para liberar el cupo solidariamente a otro ciudadano.

---

### User Story 3 — Cancelación y Liberación Inmediata de Cupos (Priority: P1)

Un paciente o representante cancela una cita previamente programada con la debida anticipación hospitalaria, provocando la liberación instantánea del horario para que otros pacientes puedan aprovecharlo.

**Independent Test**: Reservar una cita con 48 horas de anticipación; solicitar su cancelación; verificar que el estado pasa a `CANCELADO`, se registra el motivo de cancelación, y el cupo vuelve a figurar como `DISPONIBLE` en la consulta de horarios.

**Acceptance Scenarios**:
1. **Given** una cita en estado `RESERVADA` cuya fecha y hora es mayor o igual a 24 horas respecto al tiempo actual, **When** el paciente titular solicita la cancelación especificando un motivo, **Then** el estado de la cita cambia a `CANCELADO`, se registra la fecha/hora de cancelación y el cupo queda inmediatamente liberado para otros usuarios.
2. **Given** una cita programada que se encuentra a **menos de 24 horas** de su ejecución, **When** el paciente intenta cancelarla por la web, **Then** el sistema rechaza la cancelación automática indicando que el límite de 24 horas ha expirado y requiere trámite asistido por ventanilla.
3. **Given** un paciente intentando cancelar una cita que pertenece a otro paciente sin tener representación legal activa, **When** envía la solicitud, **Then** el sistema responde con `404 Not Found` (o `403 Forbidden`) sin filtrar datos ajenos.
4. **Given** una cancelación completada exitosamente, **When** se consulta nuevamente la disponibilidad médica, **Then** el cupo figura de inmediato como disponible gracias a la invalidación de la cache en Redis.
5. **Given** una cancelación por motivo de fuerza mayor asistencial (ausencia o descanso médico no programado), **When** el Agente de Admisión o Administrador cancela la agenda del médico, **Then** todas las citas afectadas pasan a `CANCELADO_HOSPITAL` con registro de auditoría y emisión de evento outbox para notificación al paciente.
6. **Given** un paciente que requiere reprogramar su fecha de atención (RF05), **When** opera en el sistema, **Then** la reprogramación se ejecuta de forma consistente mediante la **cancelación oportuna ($\ge 24$h)** de la cita previa para devolver el cupo a la comunidad hospitalaria, seguida de la selección de un nuevo horario en la programación médica disponible, garantizando que no existan cupos retenidos artificialmente.

---

## 4. Requisitos No Funcionales y Restricciones Arquitectónicas

1. **Garantía de Cero Doble Reserva (Triple Candado):**
   - Candado distribuido en Redis 7 mediante clave `lock:appointment:doctor:{doctorId}:slot:{timestamp}` con tiempo de expiración (TTL) de 5000 ms.
   - Nivel de aislamiento transaccional PostgreSQL.
   - Restricción única en base de datos: `UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'`.
2. **Rendimiento de Consulta (Latencia):**
   - La consulta de disponibilidad médica debe responder en menos de **200 ms** en el percentil 95 ($p95$).
3. **Trazabilidad y Auditoría Forense (Ley N° 29733):**
   - Toda reserva, intento fallido por colisión y cancelación genera un registro append-only en `audit_events` con IP, usuario y hash de verificación.
4. **Accesibilidad e Inclusión (WCAG 2.2 AA):**
   - El selector de fechas y horarios en la web debe soportar navegación completa por teclado (`Tab`, `Enter`, teclas de dirección) con roles accesibles (`aria-label`, `aria-selected`, `role="grid"`).
   - Formato imprimible para la boleta de atención compatible con estilos `@media print` en papel térmico de 80 mm y tamaño A4.

---

## 5. Casos Límite y Manejo de Errores

| Escenario | Comportamiento Esperado | Código HTTP |
| :--- | :--- | :---: |
| Colisión simultánea exacta en el mismo cupo | El segundo en llegar recibe mensaje de cupo ocupado | `409 Conflict` |
| Intento de reserva en cupo en el pasado | Rechazo con validación de fecha futura obligatoria | `422 Unprocessable Entity` |
| Cancelación con menos de 24 horas por canal web | Denegación con mensaje normativo hospitalario | `422 Unprocessable Entity` |
| Intento de operar sobre cita de tercero | Rechazo sin filtración de datos de salud | `404 Not Found` |
| Caída momentánea de Redis durante adquisición de lock | Fallback seguro a bloqueo a nivel de fila SQL (`FOR UPDATE`) | Transacción preservada |
| Paciente con cita activa en la misma especialidad | Rechazo por política de duplicidad de atención | `409 Conflict` |
