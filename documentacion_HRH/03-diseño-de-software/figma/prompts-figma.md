# Del SDD al prototipo Figma del Hospital Las Mercedes

Estos son prompts de lenguaje natural. Pega el bloque 0 una vez por conversación con la IA de diseño, proporciona las fuentes que indica y luego pega solo el bloque de la pantalla que quieres trabajar. Los nombres P01–P09 pertenecen al catálogo del proyecto. Los bloques de trabajo y los nombres de capas son propuestas para organizar tu archivo.

## 0 · Contexto que acompaña a todas las pantallas

```text
Diseña un prototipo editable en Figma para el Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados del Hospital Regional Docente de Las Mercedes (Chiclayo). Trabaja en español del Perú. Entrega el frame que solicito y sus variantes. Crea componentes y conexiones de prototipo cuando tu herramienta lo permita. Si solo puedes producir una descripción, identifícala como tal.

Te proporcionaré la ficha del catálogo y el fragmento de SDD de esta pantalla. Antes de dibujar, devuelve una tabla breve de actor, acción, condición de acceso, resultado, excepción y fuente. Si te falta el texto de una fuente, pídeme el fragmento concreto. Un nombre de archivo no demuestra que leíste su contenido. Cuando encuentres una contradicción, anótala al lado del frame y continúa con las partes confirmadas.

Usa la especificación para permisos, reglas y estados, y el catálogo Figma para composición. Emplea datos ficticios señalados en la página de anotaciones. No completes la lista institucional de especialidades de memoria. No generes escudos, sellos, fotografías atribuidas al hospital, teléfonos, instrucciones médicas, QR válidos, firmas ni identidades profesionales. Usa un espacio reservado con su propósito cuando falte un recurso. Añade acciones solo si puedes señalar qué fuente las autoriza.

En cada frame deja una acción principal identificable, etiquetas visibles, foco reconocible y mensajes junto al campo correspondiente. Usa componentes compartidos para entradas, botones, avisos, etiquetas de estado, selectores y diálogos. Indica en las anotaciones quién puede ejecutar cada acción y qué estado sigue. Mantén la navegación, colores y componentes del resto del archivo. No generes código de aplicación.
```

Fuentes para proporcionar: la ficha de la pantalla en el [catálogo Figma](../catalogo-pantallas-figma.md), la historia indicada debajo de cada prompt y, si se diseña sobre una interfaz existente, el contrato o una captura correspondiente. Puedes copiar solo esas secciones. No envíes datos de pacientes.

## 1 · Biblioteca visual

```text
Crea una página de fundamentos y otra de componentes. Usa la paleta del catálogo: primario #0A4D68, hover #083C52, acento #088395, visor #051923, validado #00A896, pendiente #F4A261, urgente #E76F51, fondo #F8FAFC, tarjeta #FFFFFF, texto #0F172A y secundario #64748B. Prueba combinaciones de texto y superficie antes de aplicarlas a las etiquetas de estado. Usa una etiqueta textual junto al indicador de color. Si el contraste es insuficiente, conserva el color clínico como acento y elige una pareja legible de la paleta.
Usa Inter para la interfaz y JetBrains Mono para identificadores técnicos visibles en la ficha. Escala tipográfica del catálogo: 12, 14, 16, 18, 24 y 32 px. Espaciado de 8, 16, 24 y 32 px y radios de 8, 12 y 16 px. Como punto de partida usa 16 px para el texto de lectura del paciente. Crea botones, campos, selectores, tarjetas, filas, etiquetas de estado y diálogos a medida que las pantallas los necesiten. Distingue reposo, foco, error, ocupado y deshabilitado donde correspondan. Muestra un ejemplo real de «En proceso de validación médica» con estos componentes.
```

La paleta, la tipografía y los radios de la web actual difieren del catálogo. Para este encargo de diseño se tomó el catálogo como referencia visual. Registra esta decisión en la entrega. [Guía visual](../../05-stack-tecnologico/01-frontend-design-system.md) · [CSS actual](../../../web_HRH/apps/web/src/shared/styles/tokens.css)

## 2 · Encargos por pantalla

### P05 · Resultados del paciente. Primer flujo recomendado

```text
Diseña HRH-SCR-005 a 1440×900 y 390×844. Coloca el selector de titular o dependiente acreditado antes de las pestañas Laboratorio e Imágenes. Muestra dos estudios de ejemplo en orden cronológico descendente. Uno está pendiente: presenta «En proceso de validación médica», sin detalles internos, informe, visor ni enlace utilizable. Otro está publicado: muestra los datos documentados y permite descargar el PDF. Para imágenes publicadas añade la acción de abrir P06. En móvil convierte cada fila en un registro con su acción y conserva visible a quién pertenece. Prototipa el paso del pendiente a disponible después de la aprobación. Incluye variantes de bandeja vacía y representación revocada. Al revocar el acceso, impide consultar los resultados y solicitar nuevas descargas. Anota el plazo documentado de 15 minutos para una URL emitida. No muestres la URL ni identificadores de almacenamiento en la interfaz.
```

Fuentes: [004 US3](../../../specs/004-carga-resultados-laboratorio/spec.md) y [006 US1–US4](../../../specs/006-entrega-resultados-minio/spec.md).

### P01 · Acceso y recuperación

```text
Diseña HRH-SCR-001 en escritorio 1440×900 y móvil 390×844. En escritorio usa el reparto visual 40/60 del catálogo; en móvil prioriza el formulario. Incluye tipo y número de documento, contraseña con control de visibilidad, inicio de sesión y recuperación por correo. Si usas las pestañas del catálogo, trátalas solo como presentación. Los permisos provienen de la cuenta. Prototipa envío, credenciales inválidas con mensaje genérico, bloqueo temporal y recuperación con respuesta genérica. El SDD define cinco fallos en 15 minutos y bloqueo de 15 minutos. El enlace de recuperación tiene una vigencia máxima de 30 minutos; si el plazo no es necesario en la pantalla, omítelo. Usa un marcador para la imagen institucional.
```

Fuentes: [001 US1 y FR-006](../../../specs/001-autenticacion-y-rbac/spec.md) · [Campos de acceso](../../../web_HRH/packages/contracts/src/auth.schemas.ts).

### P02 · Representación familiar

```text
Diseña HRH-SCR-002 a 1440×900 y 390×844. Usa el titular de la sesión y los alcances de citas y resultados. Prototipa dos desenlaces con ejemplos ficticios: si el verificador confirma filiación y facultad, activa el vínculo y actualiza el contador. Si solo coincide el DNI, falta evidencia, el servicio no responde o la tutela necesita revisión, deja la solicitud pendiente de Admisión y sin accesos. Mantén la revocación de vínculos vigentes según la facultad del actor. Identifica la simulación en las anotaciones del prototipo.
```

Fuente: [001, decisión sobre representación y US3](../../../specs/001-autenticacion-y-rbac/spec.md).

### P03 · Disponibilidad y reserva

```text
Diseña HRH-SCR-003 en escritorio 1440×900 y móvil 390×844. Ordena la tarea: paciente, especialidad, profesional, fecha y cupo, resumen y confirmación. Usa las especialidades suministradas y marcadores para datos de muestra. Respeta el horizonte de 30 días del catálogo y la duración configurada del cupo. En confirmación incluye fecha, hora, médico, consultorio y el aviso de asistencia literal de la ficha. Prototipa sin cupos, reserva en curso, éxito que abre P04 y cupo tomado por otra persona. En ese conflicto conserva el contexto y permite elegir otro cupo disponible. No muestres nombres de tecnologías al paciente.
```

Fuentes: [002 US1–US2](../../../specs/002-reserva-citas/spec.md) y [003 US3](../../../specs/003-programacion-medica/spec.md).

### P04 · Mis citas y boleta

```text
Diseña HRH-SCR-004 a 1440×900 y 390×844 con próximas citas, historial y versión imprimible de la boleta. Mantén asociados paciente, profesional, fecha, hora y consultorio. En el prototipo de cancelación prueba una cita a 24 horas y otra a menos de 24 horas; en el segundo caso explica la restricción. En la boleta representa el espacio de QR como muestra no escaneable y reproduce el aviso de asistencia de la ficha. Si se solicita reprogramación, identifícala como alcance acordado pendiente de implementación y distingue ese flujo del disponible actualmente.
```

Fuentes: [002 US3](../../../specs/002-reserva-citas/spec.md) · [Acuerdos de reprogramación](../../../README.md).

### P06 · Visor de imágenes

```text
Diseña HRH-SCR-006 para escritorio completo 1440×900 y tableta 1024×768. Entra desde un estudio de imágenes autorizado de P05. Usa fondo #051923, área central, barra de controles con etiquetas accesibles y hasta tres miniaturas. Prototipa cambio de imagen, zoom 1×–3×, paneo, inversión de contraste, rotación de 90°, restablecimiento y descarga individual. Toma brillo y gamma de la ficha si se incluye su barra completa. Usa marcadores de imagen. Incluye regreso al mismo estudio, enlace expirado y solicitud de un nuevo enlace con autorización vigente. Anota el objetivo de rendimiento para desarrollo.
```

Fuente: [006 US2–US4](../../../specs/006-entrega-resultados-minio/spec.md).

### P07 · Validación médica

```text
Diseña HRH-SCR-007 para escritorio clínico 1440×900 y 1920×1080. Empieza por la bandeja de pendientes del ámbito del médico. Para radiología combina previsualización de imágenes y revisión del informe. Distingue aprobar y publicar de rechazar con justificación de al menos 10 caracteres. Prototipa la confirmación, el rechazo por motivo insuficiente y un estudio reenviado donde se vean la versión corregida y el motivo del rechazo previo. Esos datos pertenecen al personal autorizado. Usa marcadores para CMP/RNE. Si el catálogo sugiere PIN, edición diagnóstica o una clasificación clínica y el escenario aportado no define cómo funcionan, señala la discrepancia al margen antes de convertirla en un campo obligatorio.
```

Fuentes: [005 US1–US3](../../../specs/005-validacion-medica/spec.md) y [004 US1](../../../specs/004-carga-resultados-laboratorio/spec.md).

### P08 · Agendas y consultorios

```text
Diseña HRH-SCR-008 a 1440×900. Muestra calendario de agendas, consultorio, especialidad y profesional. Para el actor autorizado, prototipa crear un turno, detectar solapamiento del médico o del consultorio y bloquear una agenda por fuerza mayor. Antes de confirmar un bloqueo indica fecha, motivo y número de citas afectadas de muestra. Usa los horarios del SDD, mañana 07:30–13:00 y tarde 14:00–18:30. No deduzcas permisos de escritura por el cargo visible ni resuelvas el remanente de un turno con una regla propia. Sigue los permisos explícitos del plan.
```

Fuentes: [003 US3–US4](../../../specs/003-programacion-medica/spec.md) · [Plan 003, endpoints y roles](../../../specs/003-programacion-medica/plan.md).

### P09 · Asistente institucional

```text
Diseña HRH-SCR-009 como panel lateral de 420 px en escritorio 1440×900 y pantalla completa en móvil 390×844. Representa consulta institucional con fuente, sugerencia de especialidad enlazada a P03, solicitud de acceso para consultar citas propias y el estado de emergencia descrito en el SDD. En cada respuesta usa el aviso literal de 007 US3: «Aviso Institucional: Este asistente es exclusivamente orientativo y educativo. No reemplaza la evaluación presencial de un médico facultativo ni prescribe tratamientos farmacéuticos.» Emplea textos de muestra neutrales y marcadores para contenido clínico, documentos y contactos no suministrados o sin validar. No redactes instrucciones de preparación clínica ni inventes citas bibliográficas.
```

Fuente: [007 US1–US4](../../../specs/007-asistente-rag/spec.md).

## 3 · Cobertura fuera de las nueve fichas

El catálogo deja fuera flujos funcionales importantes. Usa estos prompts de ampliación si el entregable abarca todo el frontend. Identifica los frames por funcionalidad e historia hasta que el proyecto les asigne código oficial.

```text
Diseña el flujo técnico de 004 US1 y US2. Separa laboratorio e imágenes según el rol autorizado. Incluye identificación del paciente, PDF de hasta 10 MB, y para imágenes hasta tres JPEG/PNG de hasta 5 MB cada una. Muestra carga, error de formato o tamaño, envío a validación, rectificación en borrador y nueva versión tras rechazo con reenvío al médico. Conecta el resultado del reenvío con la bandeja P07 mediante una anotación entre actores.
```

```text
Diseña por separado los flujos de personal de 001. Para Admisión, muestra la verificación de representación y sus alcances según la decisión de alcance. Para Administración, usa US5 para gestionar cuentas, estado, roles y revocación de sesiones. Para Auditoría, usa US4 para consulta y filtros. Representa el acceso denegado y conserva las fronteras entre roles. Entrega una tabla de qué historia justifica cada acción.
```

## 4 · Comando de revisión y entrega

```text
Revisa el frame contra la ficha y los escenarios que te entregué. Lista cada botón y comprueba actor, condición, destino y respuesta ante error. Revisa datos de muestra, etiquetas, orden de foco y contraste en sus combinaciones reales. Recorre el flujo en cada tamaño diseñado. Devuelve una tabla de diferencia, fuente y ajuste, y señala qué no puedes comprobar en el prototipo. Para desarrollo entrega componentes y variantes usados, tokens, comportamiento responsive, textos exactos y decisiones abiertas. No declares operativos la firma, los correos, la seguridad de descarga ni el backend a partir de una animación.
```

La lista final del catálogo pide móvil para las nueve pantallas, mientras las fichas de P06–P08 priorizan tableta o escritorio clínico. Si la entrega incluye móvil para esas tres, añade una adaptación a 390×844 identificada como tal y conserva los frames específicos de cada ficha.
