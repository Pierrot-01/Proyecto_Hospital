# Recomendación para los SDD de resultados clínicos

Mantener el comportamiento definido en 004 y ajustar la prueba de listado de 006. En 004, el paciente ve el estudio pendiente con la etiqueta «En proceso de validación médica». El botón de descarga está deshabilitado y la API deniega el acceso directo al archivo. La prueba de 006, en cambio, exige que en esa misma lista aparezcan exclusivamente estudios validados o publicados. [Historia US3 de 004](../../../specs/004-carga-resultados-laboratorio/spec.md) · [Historia US1 de 006](../../../specs/006-entrega-resultados-minio/spec.md)

## Texto propuesto para la prueba de 006

> Iniciar sesión como paciente con un estudio pendiente y otro publicado. Verificar que el pendiente aparece con la etiqueta «En proceso de validación médica», sin enlace de descarga ni detalles internos del informe. Descargar el informe publicado. Tras la aprobación médica del primer estudio, volver a consultar la bandeja y comprobar que su informe ya se puede descargar.

## Criterio pendiente para la repetición de un estudio

005 ya exige registrar el motivo del rechazo y enviar el estudio a la bandeja técnica de repetición. En 004, la tarea T018 permite sustituir archivos únicamente mientras el estudio está pendiente de validación. Conviene precisar cómo el técnico devuelve el material corregido al médico. [Historia US3 de 005](../../../specs/005-validacion-medica/spec.md) · [Tarea T018 de 004](../../../specs/004-carga-resultados-laboratorio/tasks.md)

Como propuesta para revisión, el técnico podría adjuntar una versión corregida vinculada al rechazo. La prueba de aceptación comprobaría que el médico recibe esa versión en su bandeja de pendientes, que se conserva el motivo del rechazo anterior y que el paciente solo puede descargar el informe después de la nueva aprobación.
