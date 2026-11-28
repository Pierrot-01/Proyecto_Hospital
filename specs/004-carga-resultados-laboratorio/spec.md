# Feature Specification: Carga de Resultados de Laboratorio e Imágenes Diagnósticas

**Feature Branch**: `004-carga-resultados-laboratorio`  
**Feature ID**: `004`  
**Created**: 2026-11-15  
**Status**: Aprobado (Compuerta 1 Superada)  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes de Chiclayo, los departamentos de **Patología Clínica (Laboratorio)** y **Diagnóstico por Imágenes** procesan diariamente cientos de análisis biológicos y exámenes radiológicos.  
Actualmente, el flujo manual en papel genera retrasos críticos:
1. **Extravío de resultados físicos:** Los informes impresos se traspapelan entre las áreas asistenciales y ventanilla de archivo.
2. **Viajes innecesarios de los pacientes:** Pacientes de zonas periféricas de Lambayeque viajan al hospital solo para consultar si su análisis de sangre o radiografía ya está lista.
3. **Falta de integridad documental:** No existe un control criptográfico que garantice que el informe entregado no haya sido alterado tras salir del laboratorio.

La presente especificación establece el módulo de **Carga e Ingesta Digital de Resultados**. Permite que el personal técnico de laboratorio y de imágenes adjunte los informes estructurados en PDF y las imágenes diagnósticas representativas, almacenándolos en **MinIO S3** con cálculo de huella digital SHA-256 y dejándolos en estado `PENDIENTE_VALIDACION` para su posterior revisión médica facultativa (Feature 005), blindando la base de datos relacional PostgreSQL contra el almacenamiento de archivos binarios pesados (**Regla 6 de la Constitución**).

---

### Aclaración del flujo acordada el 17 de noviembre de 2026

La carga corresponde al informe PDF preparado por el servicio y a las imágenes representativas del estudio. La toma, aceptación y procesamiento de muestras, y la comprobación técnica del examen, se realizan en el servicio hospitalario antes de esta etapa. El usuario que carga el archivo queda identificado como responsable de la carga. La autoría clínica y la autorización corresponden al profesional competente.

El recorrido definido para este portal recibe material pendiente de autorización facultativa y lo remite a la Feature 005. Para radiología, el informe debe proceder del profesional competente del servicio. La capacidad de adjuntar archivos por parte del personal técnico no otorga autoría ni facultad de firma médica.

**Decisión de alcance aprobada por Jhony el 2026-11-27:** este portal carga, valida y entrega únicamente resultados generados por los servicios del propio hospital. Los informes traídos de otras instituciones no se incorporan, verifican, almacenan ni publican en el sistema. Su recepción asistencial fuera del portal no forma parte de este proyecto. No se implementa un historial médico externo ni un circuito de informes externos previamente firmados. Esta exclusión resuelve la decisión antes pendiente; la propuesta se conserva solo como antecedente archivado. Las URLs prefirmadas de MinIO para descargar resultados propios siguen vigentes.

El reenvío de un estudio observado requiere revisar el motivo y adjuntar el material corregido que corresponda. La necesidad de repetir un examen o tomar otra muestra se decide en el servicio conforme a su procedimiento. La devolución del informe en el portal no ordena automáticamente una nueva toma.

El sustento, las responsabilidades y la secuencia documental se registran en [el acuerdo de flujo de resultados](../../documentacion_HRH/06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md).

## 2. Historias de Usuario Cubiertas

- **HU05 (Carga de resultados de laboratorio):** Como personal de laboratorio, quiero registrar resultados asociados a una orden y paciente, para enviarlos a validación facultativa.
- **HU06 (Asociación de informes e imágenes):** Como personal de imágenes, quiero asociar informes PDF e imágenes representativas a estudios diagnósticos, para completar el registro del estudio.
- **RF06 (Registro de resultados de laboratorio):** El sistema debe permitir registrar solicitudes y resultados de laboratorio asociados al paciente.
- **RF07 (Adjuntos de informes PDF e imágenes representativas):** El sistema debe permitir adjuntar informes PDF e imágenes representativas permitidas a estudios diagnósticos.
- **RF12 (Auditoría de ingesta clínica):** El sistema debe registrar auditoría de cada carga de archivo con hash criptográfico, usuario responsable y marca temporal.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Carga de Informes Analíticos de Laboratorio Clínico (Priority: P1)

El personal con rol `LABORATORIO` registra el resultado de un análisis (Hematología, Bioquímica, Inmunología, Microbiología) asociándolo al DNI del paciente y cargando el informe estructurado en PDF.

**Independent Test**: Iniciar sesión con rol `LABORATORIO`; adjuntar un informe en PDF de "Perfil Lipídico" (tamaño 1.2 MB) para un paciente registrado; verificar que el archivo se transfiere a MinIO S3, se calcula su hash SHA-256, se crea el registro en PostgreSQL con estado `PENDIENTE_VALIDACION` y se emite evento de auditoría.

**Acceptance Scenarios**:
1. **Given** un usuario autenticado con rol `LABORATORIO`, **When** busca al paciente directamente por su número de DNI y sube un archivo PDF válido ($\le 10$ MB) indicando el área de laboratorio (ej. Hematología) y el código de examen, **Then** el sistema almacena el binario en MinIO, guarda los metadatos en PostgreSQL con estado `PENDIENTE_VALIDACION` y retorna el identificador único del resultado.
2. **Given** un archivo que supera el tamaño máximo permitido de 10 MB, **When** el laboratorista intenta subirlo, **Then** el sistema rechaza la carga en el cliente y en el servidor con error `413 Payload Too Large`.
3. **Given** un archivo con extensión no permitida o tipo MIME adulterado (ej. `.exe`, `.docx`, scripts), **When** se envía al endpoint, **Then** el sistema valida el *magic byte* y rechaza la solicitud con error `415 Unsupported Media Type`.
4. **Given** un error involuntario en el PDF adjuntado antes de la validación médica, **When** el laboratorista solicita la rectificación del archivo en estado `PENDIENTE_VALIDACION`, **Then** el sistema sustituye el objeto en MinIO, actualiza el hash SHA-256 en PostgreSQL y registra la corrección en auditoría inmutable.
5. **Given** un estudio de laboratorio en estado `RECHAZADO` con motivo técnico registrado, **When** el laboratorista adjunta la versión corregida y la reenvía al médico validador, **Then** la nueva versión queda en `PENDIENTE_VALIDACION`, vinculada a la anterior y a su motivo de rechazo. El sistema audita el reenvío y mantiene la descarga bloqueada hasta la aprobación médica.

---

### User Story 2 — Ingesta de Informes Radiológicos e Imágenes Clave (Priority: P1)

El personal con rol `IMAGENES` registra estudios de Radiología (Rayos X), Ecografía o Tomografía (TAC), adjuntando el informe médico en PDF y de 1 a 3 imágenes representativas optimizadas (JPEG/PNG) para visualización web accesible (**RC05 y RC06**).

**Independent Test**: Iniciar sesión con rol `IMAGENES`; registrar un estudio de "Radiografía de Tórax"; adjuntar el informe en PDF y 2 placas radiológicas en formato PNG (tamaño 2.5 MB cada una); verificar que todos los archivos se almacenan en MinIO con claves de objeto vinculadas y estado `PENDIENTE_VALIDACION`.

**Acceptance Scenarios**:
1. **Given** un usuario con rol `IMAGENES`, **When** registra un estudio radiológico adjuntando el informe PDF y hasta 3 imágenes representativas (JPEG/PNG $\le 5$ MB cada una), **Then** el sistema sube los archivos a MinIO en la ruta `imaging/{patient_id}/{study_id}/`, registra sus hashes individuales SHA-256 y asocia los punteros en la tabla `diagnostic_study_assets`.
2. **Given** un intento de subir más de 3 imágenes representativas para un mismo estudio, **When** se envía la solicitud, **Then** el sistema rechaza la carga indicando que excede el límite de imágenes clave permitidas por la directiva hospitalaria (RC06).
3. **Given** un fallo de red o desconexión hacia MinIO durante la subida de una de las imágenes, **When** la transacción falla, **Then** el sistema aborta la operación y no deja registros huérfanos ni inconsistentes en la base de datos relacional.
4. **Given** la necesidad de corregir un informe o imagen cargada erróneamente en borrador, **When** el técnico de imágenes actualiza el archivo en estado `PENDIENTE_VALIDACION`, **Then** el sistema actualiza el asset en MinIO y regenera el hash SHA-256 dejando constancia en auditoría.

---

### User Story 3 — Bloqueo de Acceso Prematuro para Pacientes (Priority: P1 · Seguridad Clínica)

Ningún resultado de laboratorio ni estudio de imágenes puede ser visualizado ni descargado por el paciente o su apoderado mientras se encuentre en estado `PENDIENTE_VALIDACION` o `BORRADOR`.

**Independent Test**: Con un resultado recién cargado en estado `PENDIENTE_VALIDACION`, autenticarse con la cuenta del paciente titular e invocar el endpoint de descarga; verificar que el sistema deniega el acceso con error `404 Not Found` (o `403 Forbidden`) sin revelar detalles clínicos.

**Acceptance Scenarios**:
1. **Given** un resultado en estado `PENDIENTE_VALIDACION`, **When** el paciente o su representante consulta su lista de resultados en la web, **Then** dicho estudio se muestra con etiqueta informativa *"En proceso de validación médica"* y el botón de descarga se mantiene deshabilitado.
2. **Given** un intento directo de invocar la URL de descarga o API de un resultado no validado, **When** la solicitud llega al backend, **Then** la API deniega la emisión de la URL prefirmada de MinIO retornando error `403 Forbidden` e indicando que el informe requiere aprobación facultativa previa.

---

### User Story 4 — Trazabilidad Criptográfica y Auditoría Forense (Priority: P2)

Toda operación de carga de archivos clínicos debe quedar registrada de forma inmutable en PostgreSQL mediante política append-only.

**Acceptance Scenarios**:
1. **Given** una carga exitosa de resultado de laboratorio o imágenes, **When** se confirma la persistencia, **Then** el sistema inserta en `audit_events` el usuario que subió el archivo, el paciente asociado, el tipo de examen, el hash SHA-256 del binario, la fecha/hora UTC y la dirección IP de origen.
2. **Given** un intento de manipular o sobrescribir un resultado ya cargado sin autorización, **When** se detecta la solicitud, **Then** el sistema rechaza la operación y emite una alerta de seguridad en auditoría.

---

## 4. Requisitos No Funcionales y Restricciones Arquitectónicas

1. **Binarios Fuera de la Base de Datos (Regla 6 de la Constitución):**  
   PostgreSQL 16 **únicamente almacena metadatos** (UUIDs, nombres de archivo, tipos MIME, tamaño en bytes y hash SHA-256). Los archivos binarios residen exclusivamente en el bucket seguro de **MinIO S3** (`hospital-diagnostics`).
2. **Integridad Criptográfica (SHA-256 Obligatorio):**  
   Cada archivo subido es procesado mediante un *stream* que calcula su hash SHA-256 en memoria antes de guardarlo en MinIO. Este hash se verifica en las descargas posteriores para detectar cualquier alteración o corrupción de datos.
3. **Límites de Almacenamiento (RC05 y RC06):**  
   - Informes PDF: Tamaño máximo de **10 MB**.
   - Imágenes representativas: Formatos `image/jpeg` o `image/png`, tamaño máximo de **5 MB** por archivo, máximo 3 imágenes por estudio.
4. **Desacoplamiento de Roles (RBAC Estricto):**  
   - Solo usuarios con rol `LABORATORIO` pueden cargar análisis clínicos.
   - Solo usuarios con rol `IMAGENES` pueden cargar radiografías, ecografías y tomografías.
   - El rol `ADMINISTRADOR` carece de permisos para ver o cargar archivos médicos (Ley N° 29733).

---

## 5. Casos Límite y Matriz de Errores

| Caso Límite | Comportamiento Esperado | Código HTTP |
| :--- | :--- | :---: |
| Archivo superior al límite (PDF >10 MB o Imagen >5 MB) | Rechazo con mensaje de límite excedido | `413 Payload Too Large` |
| Tipo de archivo no permitido (ej. `.zip`, `.exe`, `.docx`) | Rechazo mediante inspección de cabeceras MIME y bytes | `415 Unsupported Media Type` |
| Intento de carga para un paciente inexistente en el hospital | Rechazo indicando que el DNI no cuenta con ficha activa | `404 Not Found` |
| Usuario con rol inadecuado (ej. Médico intentando cargar lab) | Rechazo por falta de rol operativo | `403 Forbidden` |
| Caída o indisponibilidad temporal de MinIO S3 | Aborto de transacción y respuesta de error de servicio | `502 Bad Gateway` |
| Intento de descarga por paciente de archivo pendiente | Denegación de URL prefirmada hasta validación facultativa | `403 Forbidden` |
