# Catálogo y Ficha Maestra de Pantallas para Diseño en Figma (Figma First)

**Sistema**: Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados  
**Institución**: Hospital Regional Docente de Las Mercedes (Chiclayo)  
**Director del Proyecto**: Jhony Alberto Sulca Mendoza  
**Asignatura**: IS-488 Arquitectura de Software · UNSCH  
**Stack de Interfaz**: React 19, Radix UI Primitives, Tailwind CSS con Tokens Institucionales, Motion, HTML5 Canvas API

---

## 1. Fundamentos del Sistema de Diseño (Design Tokens)

El diseño visual adopta la filosofía **"High Craft, Zero Clones"**, proyectando sobriedad clínica, accesibilidad universal para adultos mayores y fluidez técnica.

### 1.1 Paleta de Color Institucional
- **Brand Primary (`#0A4D68`)**: Identidad principal del hospital, botones principales y barra superior.
- **Brand Primary Hover (`#083C52`)**: Estado activo y hover de interacción primaria.
- **Brand Accent / Teal Quirúrgico (`#088395`)**: Indicadores de foco, enlaces y acentos visuales.
- **Dark Surface (`#051923`)**: Fondos de visores radiográficos y contrastes de alta densidad.
- **Clinical Validated / Success (`#00A896`)**: Informes firmados, citas confirmadas y estados válidos.
- **Clinical Pending / Warning (`#F4A261`)**: Informes en proceso, borrador preliminar o avisos de preparación.
- **Clinical Urgent / Danger (`#E76F51`)**: Alertas de triaje de emergencia 24h, citas canceladas y rechazos.
- **Neutral Background (`#F8FAFC`)**: Superficie limpia general para evitar fatiga ocular.
- **Card Background (`#FFFFFF`)**: Paneles de información clínica y modales.
- **Text Main (`#0F172A`)** y **Text Muted (`#64748B`)**: Jerarquía tipográfica de alto contraste ($> 7:1$).

### 1.2 Tipografía y Espaciado
- **Cuerpo y UI**: Inter / Geist Sans (12px, 14px, 16px, 18px, 24px, 32px).
- **Datos Técnicos y Forenses**: JetBrains Mono (CMP, RNE, hashes SHA-256, tokens de descarga).
- **Rejilla**: Sistema base de 8 pt (padding: 8px, 16px, 24px, 32px; radios: 8px, 12px, 16px).
- **Accesibilidad**: WCAG 2.2 Nivel AA estricto, navegación por teclado, focus rings visibles y lectores de pantalla (`aria-live`).

---

## 2. Catálogo Oficial de Pantallas (portada pública y 9 pantallas core)

```mermaid
flowchart TD
    subgraph PortalPublico["Portal Ciudadano y Autenticación"]
        P00["P00 · Presentación institucional pública"]
        P01["P01 · Autenticación Unificada y Recuperación"]
        P09["P09 · Asistente Clínico Inteligente RAG"]
    end

    subgraph PortalPaciente["Portal del Paciente y Familiares"]
        P02["P02 · Gestión de Dependientes (Alta Familiar)"]
        P03["P03 · Catálogo y Reserva de Citas (24 Especialidades)"]
        P04["P04 · Mis Citas y Boleta Imprimible con QR"]
        P05["P05 · Bandeja de Resultados Médicos e Informes"]
        P06["P06 · Visor Web Canvas de Diagnóstico por Imágenes"]
    end

    subgraph PortalAsistencial["Portal Asistencial y Administrativo"]
        P07["P07 · Bandeja Médica de Validación y Firma (Split-View)"]
        P08["P08 · Panel Administrativo de Horarios y Consultorios"]
    end

    P00 -->|Iniciar sesión| P01
    P01 -->|Volver al inicio| P00
    P01 --> P02
    P01 --> P03
    P01 --> P05
    P01 --> P07
    P01 --> P08
    P03 --> P04
    P05 --> P06
    P09 -.->|Botón directo| P03
```

---

## 3. Ficha Técnica Detallada por Pantalla

### Pantalla P00 · Presentación institucional pública

* **Código de pantalla** `HRH-SCR-000`.
* **Acuerdo** 17 de noviembre de 2026. Documentación registrada, frontend pendiente.
* **Trazabilidad** Feature 001, recorrido público P00.
* **Formatos** Escritorio de 1440 × 900 px y móvil de 390 × 844 px, con contenido desplazable.
* **Destinatarios** Población general, pacientes y personal del hospital.
* **Cabecera** Identidad institucional, navegación hacia trayectoria y servicios, y botón «Iniciar sesión» a la derecha. En móvil, el acceso permanece visible y operable.
* **Presentación** Nombre del hospital, descripción institucional breve y fotografía oficial validada.
* **Trayectoria** Historia breve y años de servicio sustentados en una fecha de fundación verificada.
* **Servicios** Información descriptiva de los servicios proporcionados, basada en el catálogo institucional vigente confirmado.
* **Navegación** La portada abre P01 al pulsar «Iniciar sesión». P01 permite regresar a la portada.
* **Pie de página y atención a la ciudadanía** Incorporar el enlace público «Libro de Reclamaciones», con descripción «Accede al canal oficial del hospital», foco visible y disposición legible en escritorio y móvil. Su destino debe ser el canal institucional verificado del Hospital Regional Docente de Las Mercedes. Durante el diseño, marcar su destino como pendiente de activación hasta documentar la URL oficial. El alcance de P00 comprende el enlace de derivación.
* **Contenido pendiente** Confirmar fecha de fundación, descripción, servicios y recursos visuales oficiales antes de mostrar esos datos. Los datos pendientes se mantienen en documentación de trabajo.
* **Adaptación frontend de Stitch** Se incorpora la propuesta entregada en `stitch_portal_hospital_las_mercedes.zip` como maqueta de P00. Presentación, trayectoria, servicios y pie conservan los espacios editoriales pendientes. El HTML se adapta a React y a los estilos existentes del proyecto. La portada se convierte en la entrada inicial y sus botones de sesión abren P01.
* **Movimiento de P00** Entrada progresiva de 350–500 ms, aparición única de secciones al desplazarse y formas ambientales con entrada de 3 segundos hasta quedar estáticas. Parallax opcional de hasta 16 px sobre la imagen principal en escritorio, con control para desactivarlo. Las preferencias de movimiento reducido desactivan desplazamientos, parallax y scroll suave. El contenido permanece legible si la animación no se ejecuta.
* **Pie de la maqueta** Incluye orientación y contacto, privacidad y condiciones de uso como contenido pendiente de validación. El Libro de Reclamaciones permanece identificado como pendiente hasta comprobar su destino oficial. Estos espacios representan información de la maqueta.

### Pantalla P01 · Autenticación Unificada y Portal de Acceso
* **Código de Pantalla**: `HRH-SCR-001`
* **Frames Figma**: Desktop (1440 × 900 px) / Mobile (390 × 844 px)
* **Actores**: Pacientes, Médicos, Personal Administrativo, Auditores
* **Trazabilidad SDD**: Feature 001 (`specs/001-autenticacion-y-rbac/`)
* **Anatomía del Layout**:
  - Split lateral izquierdo (40% desktop): Hero visual con fotografía del Hospital Las Mercedes, sellos de acreditación MINSA y recordatorio de confidencialidad médica (Ley N° 29733).
  - Panel derecho (60% desktop): Formulario limpio de inicio de sesión centrado.
* **Componentes Clave**:
  - Campo de identificación: Selector DNI / Carnet de Extranjería con validación de longitud.
  - Campo de contraseña con botón accesible para revelar/ocultar caracteres.
  - Selector discreto de pestañas de rol ("Soy Paciente" / "Personal del Hospital").
  - Enlace de recuperación de cuenta con expiración de 15 minutos vía correo.
  - Banner informativo: *"Este portal utiliza cookies seguras HttpOnly para proteger su privacidad clínica."*
* **Estados de la Pantalla**: Default, Validación en tiempo real (Zod), Cargando (Spinner elástico), Error de credenciales con contador de reintentos restantes (bloqueo tras 5 intentos).

---

### Pantalla P02 · Gestión de Dependientes y Declaración Familiar
* **Código de Pantalla**: `HRH-SCR-002`
* **Frames Figma**: Desktop (1440 × 900 px) / Mobile (390 × 844 px)
* **Actores**: Paciente (Padre, Madre o Tutor Legal)
* **Trazabilidad SDD**: Feature 001 (`specs/001-autenticacion-y-rbac/`)
* **Anatomía del Layout**:
  - Encabezado con perfil del titular autenticado.
  - Sección *"Mis Representados / Familiares Vinculados"*.
  - Cuadrícula de tarjetas de dependientes registrados (nombre, DNI, parentesco, fecha de vinculación).
  - Botón principal flotante o superior: *"+ Vincular Nuevo Hijo o Dependiente"*.
* **Modal de vinculación y verificación de representación**:
  - Selector de parentesco: Hijo(a) menor de edad, Adulto mayor a cargo, Conyuge/Familiar.
  - Ingreso de DNI, nombres completos y fecha de nacimiento del menor. El adulto se identifica por su sesión.
  - Selección de alcances delegados: Checkbox *"Gestionar Citas Médicas"* y Checkbox *"Consultar Resultados de Laboratorio e Imágenes"*.
  - Al enviar, representar dos desenlaces simulados. Con filiación y facultad confirmadas, mostrar «Vínculo activo», sumar un vínculo activo y habilitar solo las acciones autorizadas. Si la verificación no es concluyente, no está disponible o corresponde revisar una tutela, mostrar «Pendiente de verificación por Admisión», conservar el contador de activos y mostrar solo los alcances solicitados. La declaración de veracidad por sí sola no autoriza el vínculo.
* **Acciones Rápidas por Tarjeta**: Botón *"Sacar Cita para [Nombre]"*, *"Ver Resultados de [Nombre]"*, *"Revocar Vínculo"*.

---

### Pantalla P03 · Catálogo y Reserva de Citas Médicas (24 Especialidades)
* **Código de Pantalla**: `HRH-SCR-003`
* **Frames Figma**: Desktop (1440 × 900 px) / Mobile (390 × 844 px)
* **Actores**: Paciente Titular o Apoderado Autorizado
* **Trazabilidad SDD**: Feature 002 (`specs/002-reserva-citas/`) y Feature 003 (`specs/003-programacion-medica/`)
* **Anatomía del Layout**:
  - **Selector de Paciente**: Dropdown superior para alternar entre el titular o sus dependientes vinculados.
  - **Catálogo de 24 Especialidades**: Filtros por categoría (Clínicas, Quirúrgicas, Apoyo) con buscador dinámico instantáneo y tarjetas con icono descriptivo.
  - **Panel de Disponibilidad (Split o Drawer)**:
    - Selector del profesional médico (nombre, CMP, consultorio físico asignado).
    - Calendario interactivo con horizonte móvil de 30 días.
    - Cuadrícula de turnos y cupos horarios referenciales (intervalos de 20 min).
* **Modal de Confirmación de Reserva**:
  - Resumen clínico: Especialidad, Médico, Fecha, Hora estimada y Consultorio.
  - **Aviso Mandatorio de Tolerancia**:  
    *«Presentarse con 15 minutos de anticipación. Se otorga una tolerancia máxima de 10 minutos respecto a su horario programado; transcurrido este tiempo se marcará condición de AUSENTE y se procederá con el siguiente paciente.»*
  - Recordatorio de política de cancelación: Cancelación libre permitida hasta 24 horas antes.
  - Botón de confirmación con bloqueo concurrente en tiempo real (`SETNX` Redis).

---

### Pantalla P04 · Mis Citas, Historial y Boleta de Atención Imprimible
* **Código de Pantalla**: `HRH-SCR-004`
* **Frames Figma**: Desktop (1440 × 900 px) / Mobile (390 × 844 px)
* **Actores**: Paciente / Apoderado
* **Trazabilidad SDD**: Feature 002 (`specs/002-reserva-citas/`)
* **Anatomía del Layout**:
  - Filtro por pestañas: *"Próximas Citas"* / *"Historial Asistencial"*.
  - Tarjetas de cita con badge de estado clínico:
    - Verde: `PROGRAMADA`
    - Azul: `ATENDIDA`
    - Naranja: `CANCELADA_PACIENTE`
    - Gris: `CANCELADA_HOSPITAL`
    - Rojo: `AUSENTE`
  - Acciones por tarjeta:
    - Botón *"Ver Boleta / Imprimir"*.
    - Botón *"Cancelar Cita"* (habilitado solo con $\ge 24$ horas de antelación).
* **Boleta de Cita Médica (Diseño Dual: Pantalla y `@media print`)**:
  - Membrete oficial: Hospital Regional Docente de Las Mercedes (Chiclayo).
  - Datos del Paciente: Nombres, DNI, número de historia clínica o ticket.
  - Datos de Atención: Especialidad, Consultorio, Médico, Fecha y Hora exacta.
  - **Código QR Forense**: Permite al personal de triaje escanear y validar la autenticidad del turno al ingresar al pabellón.
  - Instrucciones de asistencia y tolerancia de 10 minutos.

---

### Pantalla P05 · Bandeja de Resultados Diagnósticos del Paciente
* **Código de Pantalla**: `HRH-SCR-005`
* **Frames Figma**: Desktop (1440 × 900 px) / Mobile (390 × 844 px)
* **Actores**: Paciente / Apoderado
* **Trazabilidad SDD**: Feature 004 (`specs/004-carga-resultados-laboratorio/`) y Feature 006 (`specs/006-entrega-resultados-minio/`)
* **Anatomía del Layout**:
  - Selector superior de titular o dependiente.
  - Pestañas principales:
    - **Pestaña 1: Laboratorio Clínico** (Hemograma, Bioquímica, Perfil Lipídico, Urianálisis).
    - **Pestaña 2: Diagnóstico por Imágenes** (Radiografías de Tórax, Ecografías, Tomografías).
  - Tabla / Grid accesible con columnas: Fecha del Estudio, Tipo de Prueba, Médico Firmante (CMP), Estado (`PUBLICADO`, `PENDIENTE_VALIDACION`), Acciones.
* **Acciones de Descarga Segura**:
  - Botón *"Descargar Informe PDF Firmado"* $\rightarrow$ Invoca backend, genera URL temporal prefirmada S3 (expiración estricta de 15 minutos / 900 s) y descarga directa sin sobrecargar la API.
  - Botón *"Explorar Placas en Visor Web"* (solo disponible para estudios de imágenes).

---

### Pantalla P06 · Visor Web Canvas de Diagnóstico por Imágenes
* **Código de Pantalla**: `HRH-SCR-006`
* **Frames Figma**: Desktop Fullscreen (1440 × 900 px) / Tablet (1024 × 768 px)
* **Actores**: Paciente, Médico Especialista, Radiólogo
* **Trazabilidad SDD**: Feature 006 (`specs/006-entrega-resultados-minio/`)
* **Anatomía del Layout**:
  - Fondo oscuro de alta densidad (`#051923`) optimizado para lectura radiológica sin reflejos.
  - **Barra de Herramientas Accesible (`role="toolbar"`)**:
    - Zoom digital fluido (1x a 3x con rueda del ratón o atajos `+` / `-`).
    - Paneo con cursor de mano y arrastre fluido a 60 FPS.
    - Inversión de contraste (negativo/positivo radiológico).
    - Control deslizante de brillo y gamma.
    - Rotación de imagen en incrementos de 90°.
    - Botón de restablecer vista original (`Reset`).
  - **Área Central de Renderizado**: Canvas HTML5 nativo acelerado por GPU.
  - **Carrusel Inferior de Miniaturas**: Hasta 3 imágenes representativas asociadas al estudio ($\le 5$ MB cada una).
  - **Botón de Descarga Individual**: Descarga del activo JPEG/PNG original en alta definición.

---

### Pantalla P07 · Bandeja Médica de Validación y Firma Digital (Split-View)
* **Código de Pantalla**: `HRH-SCR-007`
* **Frames Figma**: Desktop Clínico (1440 × 900 px / 1920 × 1080 px)
* **Actores**: Médico Patólogo Clínico, Médico Radiólogo
* **Trazabilidad SDD**: Feature 005 (`specs/005-validacion-medica/`)
* **Anatomía del Layout**:
  - **Modo Split-View para Radiología (50% / 50%)**:
    - Mitad Izquierda: Visor Canvas interactivo con las placas cargadas por el tecnólogo.
    - Mitad Derecha: Formulario del informe diagnóstico con hallazgos, conclusiones clínicas y diagnóstico sugerido (CIE-10).
  - **Modo Panel para Patología**:
    - Tabla analítica de valores biológicos con resaltado automático de rangos alterados (en naranja o rojo).
* **Modal de Firma Digital Server-Side Criptográfica (RC07)**:
  - Información precargada: Nombres del especialista, número de CMP y RNE institucional.
  - Checkbox de ratificación facultativa del informe bajo fe médica.
  - Campo de confirmación de clave o PIN de firma.
  - Botón principal: *"Firmar Digitalmente y Publicar Resultado"*.
  - Generación de firma HMAC-SHA256, estampado de sello forense y código QR.
* **Devolución del informe para corrección** (acuerdo del 17 de noviembre de 2026)
  - Acción visible «Devolver para corrección», vinculada al estado interno `RECHAZADO` de la Feature 005.
  - Campo de observación obligatoria de al menos 10 caracteres y confirmación de la decisión.
  - El servicio de origen consulta el motivo en su bandeja de corrección y reenvía el material para revisión. Determina si corresponde corregir el documento, verificar el análisis o realizar otra actuación asistencial.
  - El profesional revisa el PDF y las imágenes antes de firmar. Los valores alterados requieren juicio profesional y pueden formar parte de un informe válido.
  - Criterios y recorrido en [el acuerdo de flujo de resultados](../06-metodologia-sdd/decisiones/flujo-resultados-acuerdo-2026-11-17.md). La adecuación del prototipo frontend queda pendiente.

---

### Pantalla P08 · Panel Administrativo de Horarios y Consultorios
* **Código de Pantalla**: `HRH-SCR-008`
* **Frames Figma**: Desktop (1440 × 900 px)
* **Actores**: Personal de Admisión, Jefatura de Consulta Externa, Administrador
* **Trazabilidad SDD**: Feature 003 (`specs/003-programacion-medica/`)
* **Anatomía del Layout**:
  - Selector de Especialidad Asistencial (de las 24 oficiales de Las Mercedes).
  - Filtro por profesional médico y rango de fechas.
  - **Visualizador Semanal / Mensual de Consultorios**:
    - Grilla tipo Gantt o calendario por bloques de consultorios físicos (ej. Consultorio 101, 102, 104 Pabellón A).
    - Bloques de turnos con código de color por médico.
    - **Validación Visual de No Solapamiento**: Detección inmediata en tiempo real si un consultorio o médico tiene conflicto de horario.
* **Modal de Creación y Edición de Agenda**:
  - Asignación de días de la semana, hora de inicio (`07:30`) y fin (`13:00` o `19:00`).
  - Duración de intervalo referencial estimada (ej. 20 min).
* **Acción de Contingencia (Cancelación Masiva por Fuerza Mayor)**:
  - Botón de suspensión temporal de turnos con motivo institucional.
  - Alerta de impacto: Muestra el número de citas afectadas y dispara eventos de notificación vía Transactional Outbox.

---

### Pantalla P09 · Asistente Clínico Inteligente RAG (Widget y Panel)
* **Código de Pantalla**: `HRH-SCR-009`
* **Frames Figma**: Desktop (1440 × 900 px con Drawer lateral derecho) / Mobile (390 × 844 px Pantalla Completa)
* **Actores**: Pacientes, Familiares, Ciudadanos en General
* **Trazabilidad SDD**: Feature 007 (`specs/007-asistente-rag/`)
* **Anatomía del Layout**:
  - Botón flotante circular en esquina inferior derecha con icono de estetoscopio / chat y badge de disponibilidad.
  - Panel conversacional desplegable (Drawer lateral de 420px de ancho).
  - Encabezado con identidad del hospital y botón de minimizar/cerrar.
* **Componentes de la Conversación**:
  - Burbujas de chat con tipografía legible y soporte ARIA (`aria-live="polite"`).
  - **Burbuja de Respuesta del Asistente**:
    - Texto explicativo sintetizado a partir de las guías oficiales de preparación de Las Mercedes.
    - Listado de fuentes institucionales consultadas (ej. *"Guía Técnica de Exámenes de Laboratorio 2026"*).
    - **Botón de Acción Directo**: *"Reservar Cita en [Especialidad Sugerida]"* $\rightarrow$ Enlaza directamente a P03 con la especialidad preseleccionada.
  - **Banner de Alerta Roja de Emergencia 24h**:
    - Si el paciente describe síntomas de paro, dolor precordial o disnea severa, se ocultan las sugerencias y se despliega un banner de alto contraste con el botón *"Llamar a Emergencias (074) 237021"*.
  - **Pie de Mensaje Obligatorio (RC04 / RF15)**:
    - *«Aviso Institucional: Este asistente es exclusivamente orientativo. No sustituye la consulta médica presencial ni prescribe fármacos.»*

---

## 4. Guía de Interacciones y Animaciones Fluidas (Motion)

| Transición / Flujo | Comportamiento Visual (Motion) | Duración / Curva |
| :--- | :--- | :---: |
| Apertura de Modales y Drawers | Fade-in suave del backdrop + Scale-up sutil (0.96 $\rightarrow$ 1.0) | `200ms cubic-bezier(0.16, 1, 0.3, 1)` |
| Selección de Especialidad Médica | Expansión orgánica de la tarjeta para desplegar el calendario y médicos | `250ms layout-animation` |
| Cambio de Pestañas de Resultados | Deslizamiento horizontal de indicador activo (pill slider) | `150ms ease-out` |
| Interacción en Visor Canvas | Suavizado inercial de arrastre y zoom elástico | `60 FPS hardware accelerated` |
| Notificaciones Toast y Alertas | Deslizamiento superior/inferior con física de resorte | `180ms spring` |

---

## 5. Checklist de Verificación para Figma (Figma First Gate)

- [ ] Todas las 9 pantallas cuentan con versión Desktop (1440px) y Mobile (390px).
- [ ] La paleta de color respeta estrictamente los contrastes WCAG 2.2 AA ($> 4.5:1$ texto normal, $> 3:1$ UI).
- [ ] Los 24 servicios y especialidades médicas del Hospital Las Mercedes están representados en los selectores.
- [ ] La boleta de cita incluye el código QR y el aviso de **10 minutos de tolerancia**.
- [ ] El visor radiográfico cuenta con todos los controles de la barra de herramientas accesible.
- [ ] El modal de firma médica refleja el número de CMP y RNE institucional con QR forense.
- [ ] El asistente RAG incluye el descargo normativo visible (RC04 / RF15) y el banner de emergencia 24h.
