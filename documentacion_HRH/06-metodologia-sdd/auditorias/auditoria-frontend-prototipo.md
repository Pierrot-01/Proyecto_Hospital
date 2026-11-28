# Auditoría del prototipo del portal hospitalario

16 de noviembre de 2026. Entrega revisada: `Portal-Las-Mercedes-prototipo.zip`.

## Hallazgos reproducidos en el HTML entregado

| Prioridad | Pantalla | Evidencia | Criterio para cerrar |
| --- | --- | --- | --- |
| Alta | P03 y P04, reserva duplicada | Mateo ya tenía Pediatría el lunes 23 a las 09:10. Seleccioné Pediatría para Mateo el mismo día a las 08:30 y confirmé. «Mis citas» mostró ambas programadas, con códigos terminados en 412 y 451. | Rechazar la segunda reserva de la misma especialidad, paciente y fecha. Conservar la primera y el contador. SDD 002, US2, escenario de duplicidad (línea 55). |
| Alta | Ingreso técnico de imágenes | Con el perfil Técnico · Imágenes abrí «Nuevo estudio», ingresé el título y adjunté únicamente un archivo de prueba de tipo PDF. «Enviar a validación» mostró «Estudio enviado a la bandeja médica». | Exigir de una a tres placas representativas válidas en el alta radiológica. Comprobar por separado que un informe de laboratorio pueda enviarse con su PDF. SDD 004, historia de estudios por imágenes (línea 54). |
| Alta | P02 a P05 en móvil | Con 390 px de ancho, el documento ocupó 849 px en representados, 972 en reserva y 629 en citas y resultados. El desplazamiento horizontal afecta a la página completa. | Mantener títulos, navegación y acciones dentro del ancho de 390 px. Si una tabla necesita desplazamiento, limitarlo a su contenedor. El catálogo especifica móvil para estas cuatro vistas. |
| Media | P01, recuperación de acceso | Ingresé un correo de prueba y pulsé «Enviar enlace de recuperación». El texto visible permaneció idéntico. El manejador de envío solo cancela el evento del formulario. | Mostrar una respuesta genérica de solicitud recibida para cualquier correo válido, como pide el SDD 001 (línea 203). La prueba de frontend puede simularla. |

## Diferencias encontradas por inspección del código

- **Corrección de placas de ejemplo.** El estudio radiológico inicial guarda sus placas en `images`. Al reenviar una corrección, `Clinical.tsx` reconstruye las imágenes a partir de los archivos nuevos o de `active.photos`. Si se corrige únicamente el PDF de ese estudio inicial, el código reemplaza sus placas por una lista vacía. Comprobar la rectificación y reapertura en P06 con ambas proyecciones.
- **Catálogo P03.** La ficha requiere 24 especialidades. El prototipo declara nueve de ejemplo. Completarlo con el catálogo institucional acordado y contrastar nombres y categorías antes de cerrar P03.
- **Revocación de representación.** P02 permite vincular y consultar permisos. No identifiqué una acción de revocación en el frontend. El SDD 001 exige que el titular pueda revocar la representación (líneas 106–113). Probar la acción desde el rol facultado y verificar que desaparezca el acceso a las operaciones delegadas.

## Cobertura y límites

- La compilación de Vite y la comprobación TypeScript finalizaron correctamente. Vite advierte sobre la compatibilidad futura de su configuración con el cargador nativo.
- El ZIP pasó la comprobación de integridad y contiene un HTML idéntico byte por byte al probado. Abrí las entradas P01–P08 en Chromium a 1440 y 390 px de ancho. A 1440 px ninguna produjo desbordamiento horizontal del documento. También comprobé la apertura del asistente P09 desde P01.
- Reproduje la confirmación de reserva hasta P04, el envío técnico y la solicitud de recuperación. La apertura de una pantalla acredita que se renderiza. Quedan por verificar exhaustivamente navegación con teclado, lectores de pantalla, impresión, estados clínicos y combinaciones de perfiles.
- La sesión, las citas y los resultados son datos de demostración en memoria. La auditoría cubre comportamiento observable del frontend. Autenticación efectiva, permisos del servidor, concurrencia, entrega de correo, almacenamiento clínico y firma real requieren una auditoría posterior de integración.
