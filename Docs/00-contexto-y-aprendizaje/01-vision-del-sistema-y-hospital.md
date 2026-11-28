# 🏥 01. Visión del Sistema y Contexto del Hospital Las Mercedes
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes (Chiclayo) · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 1. El Problema Real que Resolvemos

El **Hospital Regional Docente de Las Mercedes** es el centro de salud público de referencia en el norte del país. Actualmente enfrenta dos problemas críticos que colapsan la atención:

1. **Las colas de las 05:00 AM para citas médicas:**  
   Los pacientes vulnerables (adultos mayores, madres gestantes y personas de bajos recursos) deben madrugar a la intemperie desde las 4 o 5 de la mañana para conseguir un cupo de atención. Cuando llegan a ventanilla, muchas veces los cupos ya se agotaron o el sistema manual se congeló.
2. **La entrega tardía y riesgosa de resultados de laboratorio y rayos X:**  
   Los resultados clínicos se imprimen en papel y se entregan de forma física en ventanilla, generando aglomeraciones, extravío de placas radiográficas y violaciones involuntarias a la privacidad del paciente.

```mermaid
flowchart LR
    A["Paciente madruga<br/>05:00 AM"] --> B["Cola presencial en ventanilla"]
    B --> C{"¿Hay cupos?"}
    C -->|No| D["Regresa otro día sin atención"]
    C -->|Sí| E["Cita en papel + segunda cola<br/>para recoger análisis"]

    style A fill:#fee,stroke:#e00
    style D fill:#fee,stroke:#e00
    style E fill:#efe,stroke:#090
```

---

## 2. La Solución Arquitectónica: Plataforma Digital Web HRA

Diseñamos e implementamos una plataforma web de alto rendimiento, accesible y segura que:

* Permite la **reserva de citas médicas en línea** con verificación en tiempo real de identidad (RENIEC / SIS) y candados de concurrencia para evitar la doble asignación de cupos.
* Entrega los **resultados de laboratorio y rayos X de forma digital** mediante un visor Canvas accesible en el navegador y descargas seguras con URLs temporales de 15 minutos (almacenadas en MinIO S3).
* Incorpora un **módulo de Inteligencia Artificial (RAG)** asistido por `pgvector` para ayudar a médicos y pacientes a consultar historiales clínicos con estricta anonimización.

---

## 3. Catálogo de Actores del Sistema

| Actor | Tipo | Rol en el Sistema |
| :--- | :--- | :--- |
| **Paciente** | Externo | Usuario principal. Reserva citas, consulta su historial y visualiza sus resultados clínicos. |
| **Representante Legal** | Externo | Familiar o tutor legal que gestiona citas y resultados para menores de edad o adultos mayores con carta poder o partida verificada. |
| **Personal de Admisión** | Interno | Operador que programa horarios médicos, valida solicitudes de representación y atiende ventanillas. |
| **Médico Especialista** | Interno | Profesional de la salud que atiende las citas, registra diagnósticos y valida análisis clínicos. |
| **Personal de Laboratorio / Imágenes** | Interno | Técnicos que suben informes en PDF y placas radiográficas (DICOM/PNG) al almacenamiento de objetos. |
| **Médico Validador** | Interno | Facultativo que firma y aprueba resultados de laboratorio antes de que sean visibles para el paciente. |
| **Administrador de TI** | Interno | Gestiona usuarios, asigna roles y mantiene la infraestructura. **No tiene acceso a fichas clínicas.** |
| **Auditor de Cumplimiento** | Interno | Visualiza metadatos de auditoría y trazas forenses inmutables bajo la Ley N° 29733. **No accede al contenido clínico.** |

---

## 4. Las 13 Historias de Usuario (Alcance Funcional)

* **HU01 - Reserva de Cita:** Paciente reserva cupo con médico y especialidad seleccionada.
* **HU02 - Cancelación de Cita:** Paciente libera su cupo con al menos 24 h de anticipación.
* **HU03 - Consulta y Descarga de Resultados:** Paciente visualiza sus análisis y radiografías.
* **HU04 - Carga de Resultados de Laboratorio:** Personal de laboratorio sube informes clínicos en PDF.
* **HU05 - Carga de Imágenes Radiográficas:** Personal de rayos X sube placas y estudios pesados.
* **HU06 - Validación Facultativa:** Médico validador firma y autoriza la publicación de resultados.
* **HU07 - Notificación Automática:** Paciente recibe alerta por correo/SMS cuando su resultado está listo.
* **HU08 - Programación de Turnos Médicos:** Admisión define la agenda mensual de los consultorios.
* **HU09 - Gestión de Catálogo de Especialidades:** Admisión mantiene servicios médicos y tarifas SIS.
* **HU10 - Representación de Pacientes:** Padres o tutores acreditan parentesco con documentos en MinIO.
* **HU11 - Autenticación Segura y Cierre de Sesión:** Acceso con DNI/contraseña y cookies seguras.
* **HU12 - Control de Acceso Basado en Roles (RBAC):** Cada usuario opera estrictamente dentro de su perfil.
* **HU13 - Auditoría Forense:** Registro append-only con hash SHA-256 de toda lectura o cambio clínico.

---

## 5. Los 7 Requisitos Funcionales Clave (RF)

1. **RF01 (Concurrencia Cero Doble Reserva):** Bloqueo atómico de cupos con Redlock en Redis antes de escribir en disco.
2. **RF02 (Gestión de Identidad y Sesión):** Tokens JWT en cookies `HttpOnly; SameSite=Strict; Secure` con expiración por inactividad de 15 minutos.
3. **RF03 (Entrega Segura de Binarios):** Archivos pesados almacenados en MinIO S3 con URLs prefirmadas de 15 min.
4. **RF04 (Auditoría Forense Inmutable):** Registro append-only en PostgreSQL blindado contra `UPDATE` y `DELETE` con cadena criptográfica.
5. **RF05 (Accesibilidad Web Universal):** Cumplimiento de WCAG 2.2 Nivel AA operable al 100% por teclado.
6. **RF06 (Resiliencia Asíncrona):** Outbox Pattern para garantizar que la caída del correo no anule una cita reservada.
7. **RF07 (Asistencia Clínica con IA):** Búsqueda semántica RAG con `pgvector` filtrada exclusivamente por `WHERE paciente_id = :id`.
