# Feature Specification: Validación Médica Facultativa y Firma de Informes

**Feature Branch**: `005-validacion-medica`  
**Feature ID**: `005`  
**Created**: 2026-11-15  
**Status**: Aprobado (Compuerta 1 Superada)  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes, la emisión de resultados diagnósticos tiene implicancias legales y médicas de máxima criticidad.  
Ningún análisis de sangre ni examen radiológico puede llegar a manos de un paciente o publicarse en el portal sin la revisión profesional de un médico facultativo competente:
* **En Laboratorio Clínico:** El médico especialista en Patología Clínica debe certificar la consistencia analítica, verificar rangos de alerta y validar los valores antes de su difusión.
* **En Diagnóstico por Imágenes:** El médico especialista en Radiología debe revisar las placas o ecografías, contrastarlas con el informe descriptivo y estampar su firma facultativa.

Actualmente, el flujo manual en papel provoca que informes con errores técnicos o placas borrosas sean entregados a los pacientes, o que resultados urgentes queden esperando días en escritorios físicos.  
Esta especificación define la **Bandeja de Validación Médica**. El profesional competente revisa el informe y sus adjuntos en estado `PENDIENTE_VALIDACION`. Si están conformes, firma y autoriza su publicación. Si identifica una incidencia que impide autorizar la entrega, devuelve el material con una observación justificada al servicio responsable, que determina la corrección necesaria.

**Aclaración acordada el 17 de noviembre de 2026.** La revisión precede a la firma. Un resultado fuera del rango de referencia puede ser válido. El rechazo de una muestra durante su recepción y la devolución de un informe durante la validación corresponden a etapas diferentes. El portal modela la revisión del material cargado y su autorización de entrega. El tratamiento de valores críticos se rige por el procedimiento asistencial del servicio. Los detalles de ese circuito requieren confirmación institucional. Véase [el acuerdo de flujo de resultados](../../documentacion_HRH/06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md).

---

## 2. Historias de Usuario Cubiertas

- **HU07 (Validación facultativa de resultados):** Como profesional validador (médico patólogo o radiólogo), quiero aprobar o rechazar informes antes de su publicación, para garantizar que solo se publiquen resultados científicamente revisados.
- **RF08 (Validación y autorización de publicación):** El sistema debe permitir la validación y autorización de publicación de resultados por un profesional competente con registro de firma.
- **RF12 (Auditoría de decisiones clínicas):** El sistema debe registrar en auditoría inmutable cada acto de aprobación o rechazo con la identidad del médico, CMP, fecha y motivo.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Bandeja de Revisión y Visualización Facultativa (Priority: P1)

El médico validador autenticado consulta su bandeja de estudios asignados según su especialidad (Patología Clínica o Radiología) para auditar los resultados que esperan validación.

**Independent Test**: Iniciar sesión con rol `VALIDADOR` (o `MEDICO` con especialidad correspondiente); consultar la bandeja de pendientes; verificar que el sistema lista los estudios en estado `PENDIENTE_VALIDACION` ordenados cronológicamente y permite previsualizar el PDF y las imágenes representativas sin emitir enlaces públicos.

**Acceptance Scenarios**:
1. **Given** un médico validador autenticado, **When** accede a su bandeja de trabajo, **Then** el sistema retorna la lista paginada de estudios con estado `PENDIENTE_VALIDACION` correspondientes a su ámbito asistencial.
2. **Given** un estudio seleccionado en la bandeja, **When** el médico solicita la previsualización, **Then** el sistema genera una URL temporal de visualización interna en MinIO S3 y permite la lectura completa del informe antes de tomar una decisión.
3. **Given** un usuario sin rol facultativo (ej. `PACIENTE`, `AGENTE_ADMISION`), **When** intenta acceder a la bandeja de validación médica, **Then** el sistema responde con error `403 Forbidden`.
4. **Given** una versión corregida y reenviada por laboratorio, **When** el médico validador de su ámbito consulta la bandeja de pendientes, **Then** encuentra la nueva versión en `PENDIENTE_VALIDACION`, puede revisar el material corregido y consultar el motivo del rechazo previo antes de aprobarla o rechazarla.

---

### User Story 2 — Aprobación y Firma Digital del Informe Clínico (Priority: P1)

El médico especialista aprueba el resultado, estampando su firma digital/facultativa institucional (nombre, CMP, RNE y sello de tiempo) y autorizando la publicación inmediata del resultado.

**Independent Test**: Aprobar un resultado en estado `PENDIENTE_VALIDACION`; verificar que su estado pasa a `VALIDADO`, se almacena el ID del médico y su firma en PostgreSQL, se emite un evento Outbox para notificar al paciente, y a partir de ese instante la Feature 006 permite la descarga.

**Acceptance Scenarios**:
1. **Given** un resultado en estado `PENDIENTE_VALIDACION`, **When** el médico validador confirma la aprobación, **Then** el sistema actualiza en una transacción el estado a `VALIDADO`, sella el hash SHA-256 del informe, genera la firma facultativa HMAC-SHA256 vinculada a su CMP/RNE y genera la carga útil del código QR forense (`HHRH|DOC|{resultId}|{cmp}|{sha256}`).
2. **Given** la aprobación exitosa de un resultado, **When** se confirma la transacción, **Then** el sistema inserta en la misma transacción un evento en la tabla `outbox` con tipo `DIAGNOSTIC_RESULT_PUBLISHED` para notificar al paciente por correo que su informe se encuentra listo.
3. **Given** un resultado que ya fue previamente `VALIDADO`, **When** se intenta validar nuevamente, **Then** el sistema rechaza la operación con error `409 Conflict` (El estudio ya se encuentra validado y sellado criptográficamente).
4. **Given** un resultado validado, **When** cualquier usuario (incluso administradores) intenta modificar el archivo o sus metadatos, **Then** el sistema bloquea cualquier alteración en base de datos preservando la inmutabilidad pericial.

---

### User Story 3 — Rechazo y Observación Técnica de Estudios (Priority: P1)

Si el médico identifica una incidencia documentada que impide autorizar el informe, devuelve el material al servicio responsable con motivo obligatorio. Entre los casos están las inconsistencias analíticas que requieren verificación y las imágenes con artefactos o exposición insuficiente que impiden su evaluación. Los problemas de aceptación de muestras se gestionan en el servicio hospitalario. El alcance de la corrección puede ser documental o requerir actuación asistencial según el caso.

**Independent Test**: Devolver un estudio radiológico por motivo "Placa con artefacto de movimiento que impide su evaluación". Verificar el estado `RECHAZADO`, el registro del motivo, la descarga bloqueada y su aparición en la bandeja técnica de corrección. Comprobar que el servicio pueda reenviar el material corregido para una nueva revisión.

**Acceptance Scenarios**:
1. **Given** un resultado en revisión, **When** el médico validador ingresa una observación técnica justificada ($\ge 10$ caracteres) y confirma el rechazo, **Then** el sistema pasa el estado a `RECHAZADO`, registra `rejection_reason` y audita el evento.
2. **Given** un intento de rechazar un resultado sin ingresar motivo o con texto menor a 10 caracteres, **When** se envía la solicitud, **Then** el sistema rechaza la acción con error `422 Unprocessable Entity` exigiendo justificación técnica obligatoria.
3. **Given** un resultado en estado `RECHAZADO`, **When** el paciente o su apoderado consulta su portal web, **Then** dicho estudio no figura como disponible ni se expone la observación técnica interna mientras el servicio gestiona la corrección correspondiente.
4. **Dado** un informe con valores fuera del rango de referencia, **cuando** el profesional competente confirma su conformidad tras las comprobaciones correspondientes, **entonces** puede aprobarlo. La interfaz permite registrar la decisión profesional sin imponer un rechazo por el valor alterado.
5. **Dado** un informe devuelto con observación, **cuando** el servicio consulta el motivo, **entonces** la interfaz presenta el material como pendiente de corrección y permite su reenvío a revisión. La decisión de realizar una nueva toma corresponde al servicio hospitalario.

---

### User Story 4 — Trazabilidad Legal de la Decisión Médica (Priority: P2)

Todo acto de aprobación o rechazo genera una pista inmutable de auditoría forense vinculada al número de colegiatura del médico para fines periciales y de control de calidad hospitalaria.

**Acceptance Scenarios**:
1. **Given** la validación o rechazo de un resultado, **When** se confirma el cambio en base de datos, **Then** se inserta en `audit_events` el usuario médico, el CMP registrado, el resultado afectado, el hash SHA-256 del informe aprobado, la fecha UTC y la IP de origen.

---

## 4. Requisitos No Funcionales y Reglas de Calidad

1. **Inmutabilidad Post-Validación (Regla de Dominio):**  
   Una vez que un informe pasa a estado `VALIDADO`, queda **estrictamente prohibida cualquier modificación posterior** de sus archivos binarios o metadatos. El hash SHA-256 queda sellado.
2. **Latencia en Aprobación (Rendimiento):**  
   La transacción de validación médica (actualización de estado, estampado de firma y registro outbox) debe completarse en menos de **250 ms** ($p95$).
3. **Resiliencia de Avisos con Outbox (Regla 10 de la Constitución):**  
   La notificación al paciente de que su resultado fue publicado se gestiona vía `outbox` asíncrono; si el servidor SMTP falla, la aprobación médica no se bloquea ni se cae.
4. **Accesibilidad en la Bandeja Médica (WCAG 2.2 AA):**  
   La bandeja de validación debe soportar lectura ágil por teclado, botones de confirmación accesibles con confirmación de doble paso para evitar aprobaciones accidentales.

---

## 5. Casos Límite y Matriz de Errores

| Caso Límite | Comportamiento Esperado | Código HTTP |
| :--- | :--- | :---: |
| Intento de validar por usuario no médico (ej. Administrador o Técnico) | Denegación por falta de rol facultativo competente | `403 Forbidden` |
| Rechazo de resultado sin motivo técnico | Validación de contrato Zod exigiendo motivo | `422 Unprocessable Entity` |
| Intento de alterar un resultado ya validado | Rechazo por política de inmutabilidad clínica | `409 Conflict` |
| Intento de descarga por paciente de resultado rechazado | Denegación automática sin exposición de datos internos | `403 Forbidden` |
| Previsualización de archivo inexistente en MinIO S3 | Respuesta controlada sin fuga de trazas de servidor | `404 Not Found` |

## Delimitación de alcance ratificada — 2026-11-27

Por decisión expresa de Jhony, las Features 004–006 se limitan a resultados generados por los servicios del propio hospital y autorizados por el circuito interno. No se incorporan informes de otras instituciones ni se construye historial médico externo. La propuesta de informes externos queda archivada, sin implementación y sin bloquear la entrega actual. Se mantienen las URLs prefirmadas de MinIO para descargar resultados propios. Véase la aclaración vigente en specs/004-carga-resultados-laboratorio/spec.md.

