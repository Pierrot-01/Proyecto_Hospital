# Acuerdo sobre el flujo de entrega de resultados

Fecha del acuerdo de Jhony Alberto Sulca Mendoza, 17 de noviembre de 2026.

## Brecha identificada

El flujo documentado confundía el rechazo de muestras en laboratorio con la devolución de informes en la bandeja médica y asociaba toda devolución con repetir la toma. También necesitaba precisar qué material recibe el portal y qué significa autorizar su entrega.

## Recorrido acordado

| Etapa | Responsable | Participación del portal |
| --- | --- | --- |
| Solicitar examen | Médico tratante | El estudio se relaciona con el paciente y la solicitud correspondiente. |
| Obtener y procesar muestra o imágenes | Servicio hospitalario correspondiente | Actividad asistencial previa a la carga. |
| Comprobar calidad técnica | Personal competente del servicio | Las incidencias de muestras y procesamiento se atienden conforme al procedimiento del servicio. |
| Cargar informe preparado y adjuntos | Personal autorizado de laboratorio o imágenes | Feature 004, registro del responsable de carga y estado PENDIENTE_VALIDACION. |
| Revisar material | Profesional validador competente en su ámbito | Feature 005, lectura del informe y los adjuntos. |
| Autorizar o devolver | Profesional validador | La aprobación registra la firma y habilita publicación. La devolución registra motivo y estado RECHAZADO para corrección. |
| Corregir y reenviar | Servicio de origen | Nueva revisión del material corregido. El servicio determina la actuación asistencial que corresponda. |
| Entregar digitalmente | Portal, con acceso del paciente o representante autorizado | Feature 006, consulta y descarga del resultado autorizado. |
| Interpretar en la atención | Médico tratante | Utilización clínica del informe en la atención del paciente. |

La firma presupone revisión profesional. La persona que carga el archivo y el profesional que lo autoriza quedan identificados por sus respectivas acciones. Un valor fuera del rango de referencia puede ser clínicamente válido y autorizarse tras las comprobaciones correspondientes.

## Sustento y decisiones pendientes

El Manual de Procesos y Procedimientos del Departamento de Patología Clínica y Anatomía Patológica del Hospital María Auxiliadora, página 26, contempla resultados preliminares, validación técnica, evaluación de conformidad, comunicación de valores críticos y validación clínica. Es una referencia documental de otro hospital peruano utilizada para fundamentar las etapas. La operación específica de Las Mercedes requiere contrastación institucional. [Manual consultado](https://www.hma.gob.pe/pdf/tranparencia/transparencia/646.pdf)

**Actualización de alcance aprobada por Jhony el 2026-11-27:** se excluye la recepción en el portal de informes previamente autorizados o firmados procedentes de otras instituciones. El sistema entrega únicamente resultados generados por los servicios del propio hospital y autorizados mediante el circuito interno 004 → 005 → 006. Los documentos externos no se cargan ni almacenan como historial médico. La propuesta de incorporación externa queda archivada y no constituye trabajo pendiente para esta entrega. Las URLs prefirmadas de MinIO siguen siendo el mecanismo de descarga de los resultados propios; no se confunden con informes firmados externamente. Permanecen pendientes de confirmación el circuito institucional de comunicación de valores críticos y el puesto de entrega física.

## Secuencia de trabajo y alcance actual

Por indicación expresa del usuario, cada cambio se contrasta y documenta en el SDD antes de implementarse. La etapa actual registra esta corrección documental. El trabajo posterior se limita a la adecuación del frontend y su simulación con datos de prueba. La integración backend corresponde a una etapa posterior.

La documentación de este acuerdo no acredita que el prototipo ya implemente estos ajustes. Las tareas de adaptación y comprobación permanecen abiertas en la Feature 005.

## Comprobaciones para el frontend posterior

- Recorrer carga, revisión, aprobación y disponibilidad del resultado para el paciente.
- Devolver material con motivo obligatorio, consultar la observación en el servicio de origen y reenviarlo a revisión conservando los adjuntos que corresponda.
- Mantener bloqueada la descarga durante la revisión o corrección.
- Permitir validar un informe conforme con valores alterados según la decisión profesional simulada.
- Presentar la devolución como corrección del material. La necesidad de nueva muestra o repetición se decide en el servicio.

## Trazabilidad

- [SDD 004](../../../specs/004-carga-resultados-laboratorio/spec.md), límite de la carga y procedencia del informe.
- [SDD 005](../../../specs/005-validacion-medica/spec.md), revisión, decisión y corrección.
- [SDD 006](../../../specs/006-entrega-resultados-minio/spec.md), entrega posterior a la autorización.
- [Ficha P07](../../03-diseño-de-software/catalogo-pantallas-figma.md), presentación de la devolución para corrección.
