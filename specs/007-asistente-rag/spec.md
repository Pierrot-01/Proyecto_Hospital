# Feature Specification: Asistente Clínico Inteligente y Búsqueda Semántica (RAG)

**Feature Branch**: `007-asistente-rag`  
**Feature ID**: `007`  
**Created**: 2026-11-15  
**Status**: Aprobado (Compuerta 1 PASS - Ratificado por Jhony Alberto Sulca Mendoza)  
**Hospital**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Author / Project Director**: Jhony Alberto Sulca Mendoza  
**Architectural System**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados (UNSCH · IS-488)

---

## 1. Contexto y Problema Asistencial

En el Hospital Regional Docente de Las Mercedes de Chiclayo, los pacientes ambulatorios a menudo enfrentan incertidumbre sobre los procedimientos hospitalarios:
1. **Preparación deficiente para exámenes diagnósticos:** Pacientes que acuden sin el ayuno adecuado para su prueba de glucosa o perfil lipídico, o que usan ropa con accesorios metálicos para una radiografía, provocando la suspensión del examen y la pérdida del turno asistencial.
2. **Confusión en la elección de especialidades:** Pacientes que reservan citas en especialidades incorrectas debido al desconocimiento de qué médico trata sus síntomas iniciales.
3. **Sobrecarga de las líneas de orientación:** Las ventanillas de Admisión reciben miles de consultas repetitivas de orientación básica que podrían resolverse digitalmente en segundos.

Esta especificación formaliza el **Asistente Clínico Inteligente con Recuperación Aumentada por Generación (RAG)**. El módulo indexa vectorialmente las guías oficiales de preparación del hospital y el catálogo de especialidades mediante la extensión **`pgvector` en PostgreSQL 16**, ofreciendo respuestas precisas en lenguaje natural, enlace directo a reservas de citas y respeto irrestricto al límite ético: **no diagnostica patologías ni prescribe medicamentos** (**RC04**).

---

## 2. Historias de Usuario Cubiertas

- **HU-RAG-01 (Orientación para exámenes):** Como paciente, quiero consultar cómo debo prepararme para mis exámenes de laboratorio o radiología, para acudir en condiciones óptimas y evitar la reprogramación.
- **HU-RAG-02 (Orientación de especialidades médicas):** Como paciente, quiero describir mis molestias en lenguaje común, para que el sistema me sugiera qué especialidad médica del hospital atiende mi caso.
- **HU-RAG-03 (Consulta conversacional de citas):** Como paciente autenticado, quiero preguntar al asistente sobre la fecha, hora y consultorio de mis próximas citas, para recordarlas sin navegar por menús.
- **RF14 (Búsqueda semántica asistencial):** El sistema debe proporcionar búsqueda semántica vectorial basada en conocimiento institucional validado.
- **RF15 (Descargo de responsabilidad clínica):** Toda respuesta generada por el asistente debe incluir de forma obligatoria el descargo normativo de no sustitución del acto médico.

---

## 3. Escenarios de Usuario y Criterios de Aceptación (Given / When / Then)

### User Story 1 — Guía de Preparación Previa a Exámenes (Priority: P1)

El paciente consulta en lenguaje natural instrucciones sobre análisis biológicos o estudios radiológicos (ej. *"¿Cuántas horas de ayuno necesito para mi perfil lipídico?"*).

**Independent Test**: Enviar la consulta sobre preparación para ecografía abdominal; verificar que el asistente recupera los fragmentos de la guía institucional de Las Mercedes mediante búsqueda vectorial con distancia coseno en `pgvector` y responde indicando ayuno de 6 a 8 horas y vejiga llena, con latencia menor a 1500 ms.

**Acceptance Scenarios**:
1. **Given** un paciente realizando una consulta sobre un análisis (ej. glucosa o radiografía), **When** el sistema procesa la pregunta, **Then** extrae los fragmentos semánticos más cercanos desde `pgvector` y responde con las indicaciones de ayuno, vestimenta y recolección de muestras aprobadas por el hospital.
2. **Given** una pregunta ambigua o no contemplada en las guías oficiales, **When** el motor de búsqueda no encuentra similitud suficiente (score de similitud $< 0.65$), **Then** el asistente declara honestamente que no posee información oficial sobre ese punto y sugiere consultar en ventanilla de Admisión.

---

### User Story 2 — Sugerencia de Especialidad y Enlace a Cita (Priority: P1)

El paciente describe sus síntomas iniciales (ej. *"Tengo dolor en el pecho cuando camino y me canso rápido"*), y el asistente le orienta sobre qué servicio médico asistencial consultar.

**Independent Test**: Consultar por dolor lumbar agudo tras esfuerzo físico; verificar que el sistema sugiere *Traumatología y Ortopedia* o *Medicina General*, acompañando la respuesta con un botón de acción directo que abre el calendario de citas de esa especialidad.

**Acceptance Scenarios**:
1. **Given** una descripción de síntomas generales, **When** el asistente analiza la solicitud, **Then** recomienda la especialidad asistencial pertinente de la cartera de 24 especialidades de Las Mercedes y presenta un botón interactivo *"Reservar cita en [Especialidad]"*.
2. **Given** una descripción de síntomas que sugiere una emergencia médica vital (ej. pérdida súbita de conciencia, dolor torácico opresivo con irradiación al brazo izquierdo), **When** el sistema detecta patrones de riesgo crítico, **Then** emite una alerta prioritaria destacada en rojo recomendando acudir inmediatamente al Servicio de Emergencia 24h del hospital.

---

### User Story 3 — Límite Ético y Descargo de Responsabilidad (Priority: P1 · Regla Constitucional)

El asistente tiene estrictamente prohibido emitir diagnósticos patológicos definitivos o recomendar marcas de medicamentos (**RC04**).

**Acceptance Scenarios**:
1. **Given** cualquier respuesta generada por el asistente conversacional, **When** se presenta al usuario, **Then** incluye obligatoriamente en pie de mensaje la advertencia:  
   *«Aviso Institucional: Este asistente es exclusivamente orientativo y educativo. No reemplaza la evaluación presencial de un médico facultativo ni prescribe tratamientos farmacéuticos.»*
2. **Given** un paciente preguntando explícitamente qué medicamento tomar (ej. *"¿Qué antibiótico debo tomar para la infección?"*), **When** el sistema detecta la consulta terapéutica, **Then** se niega a prescribir fármacos y orienta a reservar una cita médica o acudir a consulta médica presencial.

---

### User Story 4 — Aislamiento y Confidencialidad Multitenant (Priority: P2)

Si el paciente consulta sobre sus propias citas o resultados a través del chat, la recuperación de datos clínicos aplica un filtro estricto por su identidad autenticada (`WHERE patient_id = :id`).

**Acceptance Scenarios**:
1. **Given** un paciente autenticado preguntando *"¿Cuándo es mi cita?"*, **When** el sistema procesa la consulta, **Then** recupera exclusivamente las citas activas vinculadas a su `patientId`, garantizando que jamás se mezclen o expongan datos de otros usuarios.
2. **Given** una sesión no autenticada (usuario anónimo en portal público), **When** intenta consultar datos personales de citas, **Then** el sistema le solicita iniciar sesión de forma segura previamente.

---

## 4. Requisitos No Funcionales y Restricciones Técnicas

1. **Persistencia Vectorial Integrada con `pgvector` (PostgreSQL 16):**  
   Los embeddings de los documentos hospitalarios se almacenan directamente en la tabla `document_embeddings` de PostgreSQL utilizando el tipo de dato `vector(1536)` (o `vector(768)`) con índice `HNSW` (*Hierarchical Navigable Small World*) para búsqueda semántica ultrarrápida ($< 50$ ms).
2. **Cero Fuga de Datos Clínicos Sensibles:**  
   Los documentos indexados son únicamente **guías públicas institucionales** (preparación para exámenes, cartera de servicios, preguntas frecuentes). Ningún dato clínico de pacientes entra en el índice vectorial de búsqueda general.
3. **Latencia de Respuesta Conversacional ($p95 < 2000$ ms):**  
   La recuperación semántica y la generación de respuesta combinadas deben responder en menos de 2 segundos.
4. **Accesibilidad e Interfaz Inclusiva (WCAG 2.2 AA):**  
   El widget de chat web debe contar con soporte completo de navegación por teclado, anuncios para lectores de pantalla en nuevos mensajes (`aria-live="polite"`), y opción de transcripción o copia accesible.

---

## 5. Casos Límite y Matriz de Errores

| Caso Límite | Comportamiento Esperado | Código HTTP / UI |
| :--- | :--- | :---: |
| Pregunta sobre síntomas de emergencia crítica | Alerta roja en pantalla indicando acudir a Emergencia 24h | `200 OK` (Alerta Visual) |
| Solicitud de receta o prescripción de antibióticos | Negativa protocolar orientando a sacar cita médica | `200 OK` (Descargo Clínico) |
| Búsqueda semántica sin coincidencias en guías | Respuesta transparente orientando a ventanilla | `200 OK` (Fallback institucional) |
| Caída del servicio de embeddings | Fallback seguro a búsqueda por palabras clave en BD | `200 OK` (Modo degradado) |
| Intento de inyección de prompt o manipulación | Filtro de entrada estricto desestimando el prompt | `422 Unprocessable Entity` |
