# Sustentación del Proyecto HRA

**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
Hospital Regional Docente de Las Mercedes · Arquitectura de Software (IS-488) · UNSCH  
Jhony Alberto Sulca Mendoza

---

## Fase 01: Análisis de Sistema

### ¿Qué se hizo?
Se analizó el problema del hospital para entender **quiénes** usan el sistema, **qué** necesitan, **cómo** debe comportarse y **qué limitaciones** tiene. Todo esto antes de diseñar o programar. Sigue una cadena lógica estricta:
**Actores → Historias de Usuario → Requisitos Funcionales → (Atributos de Calidad + Restricciones) → Drivers Arquitectónicos → Decisiones (ADR) → Escenarios de Calidad**.

- **Metodología general que respalda el flujo:** **Attribute-Driven Design (ADD 3.0)** del Software Engineering Institute (SEI / Carnegie Mellon), propuesto en *"Software Architecture in Practice"* (Bass, Clements & Kazman). La norma **ISO/IEC/IEEE 42010** respalda la descripción y trazabilidad de arquitecturas.

---

### 1. Actores — ¿Quiénes van a usar el sistema?

Se identificaron **11 actores** (9 personas + 2 servicios externos).

- **¿Qué es?** Identificar a cada persona o sistema externo que interactúa con la plataforma.
- **¿Por qué se identificaron y por qué se separaron?**
  - Si no sabemos quién lo usa, no sabemos qué construir.
  - **Representante ≠ Paciente:** Un apoderado (ej. madre de un menor) actúa en nombre de otro sin usar sus credenciales (seguridad y consentimiento independiente).
  - **Laboratorio ≠ Imágenes:** Tienen flujos de trabajo diferentes (valores numéricos clínicos vs. archivos pesados de rayos X/ecografía).
  - **Validador ≠ Médico:** Un informe clínico debe tener firma/aprobación antes de publicarse al paciente (evita diagnósticos erróneos no revisados).
- **¿Cómo se realizaría?**
  - Mediante levantamiento de procesos actuales en el Hospital Las Mercedes, entrevistas a áreas (admisión, triaje, laboratorio, rayos X) y diagramas de flujo de trabajo.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **UML (Unified Modeling Language)** — Diagramas de Casos de Uso (Ivar Jacobson, 1992).
  - Clasificación de actores primarios (usuarios directos) y secundarios (sistemas externos como servicio SMTP y MinIO) según las mejores prácticas de **Ingeniería de Requisitos**.

---

### 2. Historias de usuario — ¿Qué necesita cada actor?

Se definieron **13 historias de usuario** (HU01–HU13).

- **¿Qué es?** Expresión concisa del valor que cada actor busca obtener del sistema en su día a día.
- **¿Por qué historias de usuario?**
  - Porque traducen las necesidades de cada actor en funcionalidades comprensibles, sin tecnicismos y orientadas al usuario final.
  - Formato: *"Como [actor], quiero [acción], para [beneficio]"*.
  - *Hallazgo durante el análisis:* Se detectó duplicidad en la descarga de resultados y se unificaron en HU03.
- **¿Cómo se realizaría?**
  - Talleres con usuarios clave (*workshops* con personal del hospital), redactando tarjetas con criterios de aceptación (*Definition of Done*) para cada actor identificado.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **Scrum / Agile Alliance** y el libro *"User Stories Applied"* de **Mike Cohn** (2004).
  - Criterios de calidad **INVEST** (Independent, Negotiable, Valuable, Estimable, Small, Testable) de Bill Wake.

---

### 3. Requisitos funcionales — ¿Qué debe hacer el sistema?

Se derivaron **13 requisitos funcionales** (RF01–RF13) a partir de las historias de usuario.

- **¿Qué es?** La formalización técnica y contractual de las capacidades del sistema (RF01 a RF13).
- **¿Por qué derivarlos de las historias?**
  - Las historias son narrativas de usuario; los requisitos funcionales son declaraciones técnicas precisas.
  - Varios RF ya anticipan retos de concurrencia: por ejemplo, RF04 exige *"prevención de doble asignación concurrente de cupos"*.
- **¿Cómo se realizaría?**
  - Creando una matriz donde cada HU genera al menos un RF, y cada RF tiene al menos una HU que lo justifica. No hay requisitos huérfanos.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **Estándar IEEE 830 / ISO/IEC/IEEE 29148** para Especificación de Requisitos de Software (SRS).
  - **Matriz de Trazabilidad de Requisitos (RTM)** para control de alcance y cobertura técnica.

---

### 4. Atributos de calidad — ¿Cómo debe comportarse el sistema?

Se identificaron **9 atributos de calidad** (AC01–AC09): Rendimiento, Escalabilidad, Disponibilidad, Seguridad, Integridad, Confiabilidad, Mantenibilidad, Accesibilidad y Recuperación.

- **¿Qué es?** Las cualidades no funcionales que determinan cómo de bien opera el sistema bajo condiciones normales y extremas.
- **¿Por qué son los más importantes en arquitectura?**
  - Dos sistemas con exactamente las mismas funciones pueden requerir arquitecturas opuestas dependiendo de sus atributos de calidad (ej. un sistema de 10 usuarios vs. un sistema hospitalario concurrente). Los atributos dictan la arquitectura, no los requisitos funcionales por sí solos.
- **¿Cómo se identificaron?**
  - Analizando los puntos críticos del hospital: horas pico de apertura de citas (concurrencia masiva), confidencialidad de datos médicos (ley peruana) y tolerancia a fallos en notificaciones.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **ISO/IEC 25010 (SQuaRE)** — Estándar internacional para la evaluación de la calidad del producto de software.
  - Marco conceptual de **Len Bass, Paul Clements y Rick Kazman** en *"Software Architecture in Practice"* (SEI Series in Software Engineering).

---

### 5. Restricciones — ¿Qué no se puede hacer?

Se identificaron **8 restricciones** (RC01–RC08).

- **¿Qué es?** Decisiones de diseño predeterminadas o límites que el equipo arquitectónico debe respetar sin poder negociarlos.
- **¿Por qué identificarlas?**
  - Delimitan el alcance real y previenen sobrecostos o sobreingeniería.
  - Ejemplos: RC01 (obligatorio app web responsiva), RC03 (Ley 29733 de Protección de Datos Personales de Perú), RC06 (manejo de PDFs/imágenes sin servidor PACS/DICOM comercial), RC07 (sin integración en línea con RENIEC/SIS por falta de APIs públicas hospitalarias disponibles en esta fase).
- **¿Cómo se identificaron?**
  - Análisis del contexto legal, infraestructura física del Hospital Las Mercedes, presupuesto y requerimientos de la asignatura IS-488.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - Metodología **ADD 3.0** (los *Constraints* son entradas fijas obligatorias).
  - **Nick Rozanski y Eoin Woods** en *"Software Systems Architecture"*, quienes definen las restricciones organizacionales, legales y técnicas como factores invariantes del diseño.

---

### 6. Drivers arquitectónicos — ¿Qué influye más en la arquitectura?

Se filtraron **7 drivers** (DA01–DA07) a partir de los atributos de calidad y restricciones.

- **¿Qué es?** La selección de los factores que tienen el **máximo impacto** en la estructura global del software.
- **¿Por qué no usar todos los atributos directamente?**
  - Porque no todos condicionan el diseño de la misma forma. Los drivers son los pocos elementos que "hacen que la arquitectura sea como es". Si cambias un driver, la arquitectura cambia por completo.
  - Ejemplos: DA02 (cupos únicos bajo concurrencia) obliga a transacciones ACID; DA04 (PDFs/imágenes fuera de BD relacional) obliga a MinIO/S3; DA05 (falla de correo no pierde cita) obliga a eventos asíncronos desacoplados.
- **¿Cómo se seleccionaron?**
  - Filtrando y priorizando mediante una matriz de impacto arquitectónico: si un requisito obliga a un patrón o tecnología específica, asciende a driver.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - Concepto de **Architectural Drivers** del **SEI (Software Engineering Institute)** dentro del método **ADD 3.0**.
  - Método **ATAM (Architecture Tradeoff Analysis Method)** para balancear trade-offs y concentrarse en los atributos prioritarios.

---

### 7. Decisiones arquitectónicas — ¿Qué se decidió y por qué?

Se formalizaron **9 decisiones** (ADR-001 a ADR-009) directamente trazables a los 7 drivers.

- **¿Qué es?** Elecciones formales de estilo, patrones y tecnologías para resolver cada driver.
- **Las 9 decisiones clave:**
  1. **ADR-001:** Monolito modular + workers (DA01, DA06: simplicidad operativa para ~1000 usuarios sin la sobrecarga de microservicios).
  2. **ADR-002:** Spring Boot 3 + Spring Modulith (DA06: límites modulares verificables en tiempo de compilación/test).
  3. **ADR-003:** Clean Architecture (DA06: desacoplamiento del dominio frente a frameworks y bases de datos).
  4. **ADR-004:** PostgreSQL 16 + Transacciones ACID (DA02: aislamiento e integridad contra reservas duplicadas concurrentes).
  5. **ADR-005:** Autorización granular por objeto + Auditoría (DA03: control estricto de acceso por historia clínica/estudio y trazabilidad).
  6. **ADR-006:** Almacenamiento S3 / MinIO (DA04: archivos binarios pesados fuera de tablas transaccionales).
  7. **ADR-007:** Eventos de dominio asíncronos (DA05: resiliencia ante caídas del servidor SMTP).
  8. **ADR-008:** API REST + OpenAPI 3.0 (DA03, DA06: contratos documentados e interoperabilidad).
  9. **ADR-009:** Pruebas de carga con k6 + Observabilidad (DA01: validar con datos empíricos antes de pasar a producción).
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - Formato **ADR (Architecture Decision Records)** propuesto por **Michael Nygard** (2011).
  - Principios de diseño de **Robert C. Martin (Clean Architecture, 2017)** y patrones de modularidad empresarial descritos por **Martin Fowler**.

---

### 8. Escenarios de calidad — ¿Cómo se verifica que se cumple?

Se definieron **9 escenarios** (EQ-01 a EQ-09) con métricas cuantificables.

- **¿Qué es?** Especificaciones concretas compuestas por 6 partes: fuente, estímulo, artefacto, ambiente, respuesta y **medida de respuesta**.
- **¿Por qué?**
  - Decir "el sistema debe ser rápido y seguro" es una expresión vaga e inverificable. Un escenario dice: *"Con 200 usuarios concurrentes, el 95% de las respuestas debe ser menor a 3 segundos"*. Si se cumple la métrica, la arquitectura es válida; si no, reprueba.
- **¿Cómo se verificaría cada escenario?**
  - EQ-01 / EQ-02 (Carga/Escalabilidad): Scripts en **k6 (Grafana Labs)** simulando picos de 200 y 1000 usuarios.
  - EQ-04 (Seguridad): Pruebas de penetración e intentos de acceso a IDs ajenos vía endpoints protegidos con JWT y roles.
  - EQ-05 (Integridad de cupo): Test concurrente disparando 100 hilos simultáneos al mismo cupo en BD relacional (debe arrojar 1 éxito HTTP 201 y 99 HTTP 409 Conflict).
  - EQ-06 (Confiabilidad): Test de integración apagando el contenedor de correo; la reserva debe guardarse y registrar evento pendiente para reintento.
  - EQ-08 (Accesibilidad): Auditoría automatizada con **Lighthouse / axe-core** validando WCAG 2.2 AA.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - Plantilla formal de **Quality Attribute Scenarios** del **SEI / Carnegie Mellon** (*Bass, Clements & Kazman*).
  - Herramientas estándar en la industria: **k6**, **Grafana**, **OpenTelemetry**, **Spring Actuator + Micrometer**.

---

### Trazabilidad del análisis

Todo se conecta en una cadena rigurosa:

```
Actores → Historias de usuario → Requisitos funcionales
                                        ↓
                              Atributos de calidad + Restricciones
                                        ↓
                              Drivers arquitectónicos
                                        ↓
                              Decisiones arquitectónicas (ADRs)
                                        ↓
                              Escenarios de calidad (Verificación k6/ACID)
```

**📚 ¿Qué estándar respalda la trazabilidad?**
- **ISO/IEC/IEEE 42010** (Sistemas y diseño de software — Descripción de la arquitectura).
- Matriz de Trazabilidad Bidireccional de **CMMI-DEV** (Requirements Management).
- **Attribute-Driven Design (ADD 3.0)**: no existe ninguna decisión sin un driver que la justifique, ni driver que no responda a un problema real del hospital.

---

## Fase 02: Arquitectura de Software

### ¿Qué se hizo?
Con los drivers y decisiones del análisis de sistema, se definió **cómo se estructura formalmente el software**: estilo arquitectónico, enfoque de capas, tecnologías, descomposición modular y mecanismos de comunicación intermodular.

---

### 9. Estilo: Monolito Modular + Workers Asíncronos

- **¿Qué es?** Una arquitectura de despliegue único (*single deployable unit*) pero con fronteras modulares estrictas en el código, complementada con hilos de trabajo asíncronos para tareas en segundo plano.
- **¿Por qué monolito modular?**
  - DA01 (rendimiento) y DA06 (mantenibilidad) exigen alta cohesión y bajo acoplamiento.
  - **¿Por qué NO microservicios?** Para ~1000 usuarios concurrentes proyectados en el Hospital Las Mercedes, una arquitectura de microservicios añadiría latencia de red, complejidad de transacciones distribuidas (Saga), orquestadores (Kubernetes) y altos costos operativos injustificados para el equipo.
  - **¿Por qué NO monolito tradicional?** Porque degenera en un *"Big Ball of Mud"* donde cualquier cambio en Admisión puede romper Laboratorio.
- **¿Cómo se realizaría?**
  - Módulos organizados por bounded contexts (`com.hospital.identidad`, `citas`, `laboratorio`, `imagenes`, `notificaciones`, `auditoria`, `administracion`), donde cada módulo expone únicamente una API pública interna y oculta sus detalles.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - Principio **"Monolith First"** de **Martin Fowler** (2015) y recomendaciones de **Sam Newman** en *"Building Microservices"* (2ª ed., 2021).
  - Patrón **Modular Monolith** documentado por **Simon Brown** (creador del Modelo C4) y Oliver Drotbohm (arquitecto de Spring).

---

### 10. Enfoque: Clean Architecture (Arquitectura Limpia)

- **¿Qué es?** Separación del sistema en círculos concéntricos regidos por la **Regla de Dependencia**: el código interno nunca conoce nada del código externo.
- **Estructura de capas:**
  1. **Dominio (Núcleo):** Entidades puras, *Value Objects* y reglas de negocio del hospital (sin `@Entity`, sin librerías de Spring, sin SQL).
  2. **Aplicación:** Casos de uso (ej. `ReservarCitaUseCase`, `PublicarResultadoUseCase`) y puertos (interfaces `ICitaRepository`, `INotificadorService`).
  3. **Infraestructura:** Adaptadores tecnológicos (PostgreSQL con Spring Data JPA, MinIO Client, JavaMailSender, Redis Template).
  4. **Presentación:** Controladores REST (`@RestController`) que reciben HTTP/JSON y ejecutan casos de uso.
- **¿Por qué Clean Architecture?**
  - Cumple estrictamente **DA06**: Si mañana el hospital cambia PostgreSQL por Oracle, o SMTP por WhatsApp, **el Dominio y los Casos de Uso no sufren ni una sola modificación**.
- **¿Cómo se realizaría?**
  - Inversión de dependencias (DIP de SOLID): la capa de aplicación define la interfaz; la infraestructura la implementa.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **Robert C. Martin ("Uncle Bob")** — *"Clean Architecture: A Craftsman's Guide to Software Structure and Design"* (2017).
  - **Alistair Cockburn** — Arquitectura Hexagonal (*Ports and Adapters*, 2005).
  - **Eric Evans** — *Domain-Driven Design (DDD)* para la modelación del dominio.

---

### 11. Tecnologías Elegidas — ¿Por qué y qué las respalda?

| Tecnología | Justificación y Driver | 📚 Respaldo Técnico / Estándar |
|------------|------------------------|--------------------------------|
| **PostgreSQL 16** | **DA02 (Integridad):** Garantiza transacciones **ACID** y restricciones de unicidad (`UNIQUE (medico_id, fecha_hora) WHERE estado != 'CANCELADO'`) para impedir matemáticamente doble reserva. | Modelo Relacional de **Edgar F. Codd** y estándar ANSI SQL-92 / ISO/IEC 9075. |
| **Redis 7** | **DA01 + DA02 (Rendimiento y Bloqueo Concurrente):** Caché de alta velocidad en memoria RAM y candados distribuidos para reservar cupos en milisegundos. | Algoritmo **Redlock** de Salvatore Sanfilippo; estructura clave-valor In-Memory. |
| **MinIO (S3)** | **DA04 + RC06 (Almacenamiento Desacoplado):** Guarda PDFs de laboratorio e imágenes de rayos X/ecografía fuera de la BD relacional, evitando degradar las consultas SQL. | Estándar de facto de la industria **Amazon S3 API Object Storage**. |
| **Spring Boot 3 + Spring Modulith** | **DA06 (Mantenibilidad y Modularidad):** Framework empresarial líder en Java. Spring Modulith verifica en pruebas unitarias que ningún módulo importe clases no públicas de otro módulo. | Especificación oficial de **VMware Tanzu / Spring Framework** liderada por Oliver Drotbohm. |
| **Angular 18** | **RC01 + AC08 (Web y Accesibilidad):** SPA reactiva con componentes independientes (*Standalone Components*), control de estado predictivo y diseño responsivo para móviles. | Framework oficial de **Google**; cumplimiento de pautas **WCAG 2.2 AA** (W3C). |

---

### 12. Comunicación Entre Módulos: Contratos y Eventos

- **¿Qué es?** Los módulos no acceden a las tablas ni a las clases internas de otros módulos. Se comunican exclusivamente mediante dos mecanismos:
  1. **Contratos (Llamadas directas síncronas en memoria):** Cuando Citas necesita verificar si un paciente existe, llama a la interfaz `IIdentidadService` provista por el módulo Identidad.
  2. **Eventos Asíncronos de Dominio:** Cuando ocurre una acción con efectos colaterales (ej. `CitaConfirmadaEvent`, `ResultadoValidadoEvent`), el módulo publica un evento.
- **¿Por qué eventos asíncronos?**
  - **DA05 (Confiabilidad):** Si el servidor de correos se cae, la reserva de la cita **NO falla ni se cancela**. La cita se guarda en la BD y el evento de notificación queda en una tabla de eventos pendientes para reintentarse en cuanto el servicio de correo vuelva.
- **¿Cómo se realizaría?**
  - Con el soporte de eventos de **Spring Modulith** (`@ApplicationModuleListener` y patrón **Transactional Event Publication / Outbox Pattern**), donde el evento se persiste en la misma transacción de la base de datos de la cita.
- **📚 ¿Qué lo respalda? (Respuesta para el jurado):**
  - **Event-Driven Architecture (EDA)** y el patrón **Transactional Outbox** documentado por **Chris Richardson** (*Microservices Patterns*).

---

### Resumen Final para la Sustentación Oral

> *"Nuestro proyecto de Arquitectura de Software para el Hospital Las Mercedes no partió de suposiciones técnicas. Siguiendo el método **Attribute-Driven Design (ADD 3.0)** y la norma **ISO/IEC/IEEE 42010**, cada decisión técnica está matemáticamente justificada:*  
> *Identificamos **11 actores**, derivamos **13 historias de usuario** y **13 requisitos funcionales**, los cuales filtramos junto a **8 restricciones** y **9 atributos de calidad (ISO 25010)** para obtener **7 drivers arquitectónicos**.*  
> *Para resolver esos drivers sin sobrecostos, diseñamos un **Monolito Modular con Clean Architecture** respaldado por **PostgreSQL (ACID)** para evitar doble cupo, **Redis** para concurrencia, **MinIO S3** para desacoplar documentos, y **Eventos de Dominio con Outbox Pattern** para garantizar que una caída de correo jamás anule una cita médica.*  
> *Finalmente, cada decisión cuenta con un **ADR (Michael Nygard)** y se valida empíricamente mediante **9 escenarios de calidad verificables con k6**."*
