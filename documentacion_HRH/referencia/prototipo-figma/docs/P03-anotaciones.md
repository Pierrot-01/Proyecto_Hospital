# P03 · Reservar cita — Anotaciones de diseño

Fuentes: catálogo, ficha P03 «Catálogo y Reserva de Citas Médicas»; SDD 002, User Story 1 «Consulta de Disponibilidad Médica y Horarios».

## Alcance de esta entrega

- Llega hasta la confirmación de la reserva. La boleta P04 queda para el siguiente paso.
- Se entra desde «Sacar cita para [Nombre]» en P02 con ese familiar preseleccionado. La titular de la cuenta sigue siendo Rosa Elena Quispe Huamán.
- El selector de paciente solo lista a la titular y a los familiares con vínculo activo y alcance «Gestionar citas médicas». Los vínculos pendientes no aparecen.

## Disponibilidad (SDD 002 · US1)

- Solo se listan cupos disponibles, en orden cronológico; los reservados no aparecen ni se pueden seleccionar (escenarios 1 y 2).
- Turnos: mañana 07:30–13:00 y tarde 14:00–18:30, con cupos cada 20 minutos (prueba independiente y ficha P03).
- Un feriado, un día sin programación o una fecha agotada muestran una lista vacía con un mensaje informativo (escenario 3) y un acceso a la siguiente fecha con cupos.
- Calendario con un horizonte de 30 días a partir de mañana, operable con teclado: flechas, Inicio y Fin (SDD 002, requisitos no funcionales, punto 4).

## Confirmación (ficha P03 · Modal de Confirmación de Reserva; SDD 002 · US2)

- «Revisar reserva» aparece junto al resumen del horario seleccionado y abre el modal «Confirmar reserva».
- El modal muestra primero para quién es la cita. Si la tramita un familiar, indica que la tramita la titular (US2, escenario 2). Después muestra la especialidad, el profesional y su CMP, la fecha, la hora estimada y el consultorio del cupo seleccionado.
- El aviso de asistencia y la política de cancelación usan el texto literal del catálogo.
- «Volver a los horarios» cierra el modal y conserva el horario seleccionado.
- «Confirmar cita» simula dos resultados de US2:
  - Cupo ocupado por otra solicitud (escenario 3, 409): el modal se cierra, se conservan la paciente, la especialidad, el profesional y la fecha, el horario desaparece de la lista y un aviso invita a elegir otro.
  - Reserva exitosa (escenario 1, 201): el modal muestra «Cita reservada para [paciente]» con un código de cita (`CIT-2026-000451` y siguientes). El horario reservado deja de figurar como disponible.
- No se simulan el rechazo por cita duplicada en la misma especialidad y fecha (escenario 4) ni el bloqueo concurrente real.

## Casos ficticios para probar la confirmación

- Desde P02, «Sacar cita para Juana». En la especialidad mostrada, con «Cualquier profesional»:
  - El primer horario disponible de la fecha simula el cupo ocupado por otra solicitud.
  - Cualquier otro horario da una reserva exitosa.

## Datos de ejemplo

- Catálogo ficticio de 9 especialidades. La ficha menciona 24, pero los documentos no incluyen la lista oficial.
- Profesionales, CMP, consultorios y horarios ficticios (`src/bookingData.ts`).
- Variante sin cupos: en cada especialidad, la segunda fecha programada del horizonte aparece agotada. También hay feriados nacionales y domingos sin programación.

## Pendiente de definir

- Si cada especialidad debe restringirse por edad del paciente (por ejemplo, Pediatría).
- Si en el siguiente paso la confirmación se abrirá desde la barra de horario seleccionado.
