# P04 · Mis citas — Anotaciones de diseño

Fuentes: catálogo, ficha P04 «Mis Citas, Historial y Boleta de Atención Imprimible»; SDD 002, US2 (escenario 5, boleta) y US3 (cancelación).

## Flujo de la demostración

- Tras confirmar una reserva en P03, el mensaje de éxito ofrece «Ver mis citas». Abre P04 en «Próximas citas» con la cita recién reservada destacada («Recién reservada»).
- La navegación del paciente (barra superior) incluye «Mis representados» y «Mis citas» en P02, P03 y P04.
- La cita se guarda una sola vez por su código (`CIT-2026-000451` y siguientes). Se mantiene al salir de P04 y volver durante la demostración, y se reinicia al cerrar sesión.
- Si el cupo lo ocupa otra solicitud o la reserva no se confirma, no se añade ninguna cita.
- Las citas programadas ocupan su horario en P03. Al cancelar una cita, su horario vuelve a estar disponible.

## Tarjeta de cita

- Prioridad visual: fecha, hora y nombre del paciente. Debajo: especialidad, profesional, consultorio y estado.
- Colores de estado según la ficha: verde `PROGRAMADA`, azul `ATENDIDA`, naranja `CANCELADA_PACIENTE`, gris `CANCELADA_HOSPITAL`, rojo `AUSENTE`.
- «Ver boleta / Imprimir» está disponible para citas programadas y atendidas.
- «Cancelar cita» solo se habilita con 24 horas o más de anticipación (SDD 002 · US3, escenarios 1 y 2). Con menos de 24 horas queda deshabilitado e indica que debe tramitarse en la ventanilla de Admisión. La cancelación pide un motivo y pasa la cita al historial como `CANCELADA_PACIENTE`.

## Boleta

- Membrete del hospital, datos del paciente (nombres, DNI, número de ticket), datos de atención (especialidad, consultorio, médico, fecha y hora), QR e instrucciones de asistencia y cancelación con el texto del SDD 002 · US2, escenario 5.
- El QR es una representación visual simulada; no es un código escaneable.
- «Imprimir» usa el diálogo de impresión del navegador; los estilos `@media print` imprimen solo la boleta. No se ajustó el formato térmico de 80 mm.

## Diferencias entre documentos

- Estados: la ficha usa `PROGRAMADA`, `CANCELADA_PACIENTE` y `CANCELADA_HOSPITAL`; el SDD 002 usa `RESERVADA`, `CANCELADO` y `CANCELADO_HOSPITAL`. El diseño sigue la ficha.
- Política de cancelación: el modal de P03 usa el texto del catálogo y la boleta, el del SDD 002.

## Datos de ejemplo

- Citas ficticias relativas a la fecha actual: una programada para Mateo (dentro de 6 días, cancelable) y cuatro en el historial que cubren los estados atendida, cancelada por el paciente, cancelada por el hospital y ausente (`src/appointments.ts`).
