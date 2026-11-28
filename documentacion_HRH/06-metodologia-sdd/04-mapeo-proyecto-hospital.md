# 04. Mapeo Práctico al Proyecto HRA (Hospital Las Mercedes)

Este documento demuestra cómo los artefactos ya elaborados en la **Fase 01 (Análisis de Sistema)** del curso de **Arquitectura de Software (IS-488 - UNSCH)** se trasladan de forma fluida y sin reprocesos hacia la metodología **Spec-Driven Development (SDD)**.

---

## 1. Equivalencia de Conceptos

```mermaid
flowchart LR
    subgraph Fase01["Fase 01: Análisis Actual (ADD 3.0)"]
        A1["ADRs + Atributos de Calidad"]
        A2["11 Actores + 13 Historias (HU01-13)"]
        A3["13 Requisitos Funcionales (RF01-13)"]
        A4["Escenarios de Calidad (SEI)"]
    end

    subgraph SDD["Metodología SDD (Spec Kit)"]
        B1[".specify/memory/constitution.md"]
        B2["specs/XXX/spec.md"]
        B3["specs/XXX/plan.md & contracts/"]
        B4["specs/XXX/tasks.md (Tests & Verificación)"]
    end

    A1 --> B1
    A2 --> B2
    A3 --> B3
    A4 --> B4
```

---

## 2. Propuesta de Módulos / Features para el Proyecto HRA

Siguiendo las mejores prácticas de SDD, el sistema del hospital se descompone en especificaciones modulares:

```text
specs/
├── 001-autenticacion-y-rbac/           # HU11, HU12, HU13: Gestión de accesos, roles y apoderados
├── 002-reserva-citas/                  # HU01, HU02: Reserva, visualización y cancelación de citas
├── 003-programacion-medica/            # HU08, HU09: Asignación de cupos, horarios y especialidades
├── 004-carga-resultados-laboratorio/   # HU04, HU05: Subida de resultados clínicos e imágenes
├── 005-validacion-medica/              # HU06, HU07: Firma/aprobación de informes antes de publicación
├── 006-entrega-resultados-minio/       # HU03, RF09: Descarga segura de informes con URLs firmadas
└── 007-asistente-rag/                  # Módulo Especial: Búsqueda semántica y orientación clínica (pgvector)
```

---

## 3. Ejemplo Real Aplicado: Módulo de Entrega de Resultados (`006-entrega-resultados-minio`)

Para ilustrar cómo se vería una especificación completa basada en lo analizado en la Fase 01:

### A. Especificación Funcional (`specs/006-entrega-resultados-minio/spec.md`)
* **Actor Principal:** Paciente / Apoderado (Representante legal).
* **Historia de Usuario (HU03):**  
  *Como paciente o apoderado autorizado, quiero descargar los resultados médicos de laboratorio e imágenes en formato digital, para contar con mis informes clínicos sin necesidad de desplazarme físicamente al hospital.*
* **Criterios de Aceptación:**
  1. Si el informe médico está en estado `VALIDADO`, el paciente puede visualizar el botón de descarga.
  2. Si el informe está en estado `PENDIENTE_VALIDACION`, el sistema indica que el resultado está en proceso de revisión médica y no permite la descarga.
  3. Los enlaces de descarga deben ser temporales (máximo 15 minutos de vigencia) por seguridad.

### B. Plan Técnico (`specs/006-entrega-resultados-minio/plan.md`)
* **Justificación Arquitectónica (ADR):**  
  No almacenar archivos binarios pesados (rayos X, tomografías, PDFs) en la base de datos relacional PostgreSQL. Se utiliza **MinIO** como Object Storage compatible con S3.
* **Flujo Técnico:**
  1. El cliente solicita la descarga de un resultado: `GET /api/v1/resultados/{id}/descargar`.
  2. La API comprueba que el resultado esté publicado y que el usuario sea el titular o tenga representación vigente con alcance de resultados para ese paciente.
  3. La API genera una URL pre-firmada (*presigned URL*) contra MinIO con expiración a 15 minutos.
  4. La API retorna un código `302 Redirect` o un JSON con la URL firmada para descarga directa desde MinIO, liberando ancho de banda del backend.

### C. Contrato API (`specs/006-entrega-resultados-minio/contracts/resultados-api.yaml`)
```yaml
openapi: 3.0.3
info:
  title: API Entrega de Resultados - Hospital Las Mercedes
  version: 1.0.0
paths:
  /api/v1/resultados/{id}/descargar:
    get:
      summary: Generar enlace seguro para descarga de resultado médico
      parameters:
        - name: id
          in: path
          required: true
          schema:
            type: string
            format: uuid
      responses:
        '200':
          description: Enlace pre-firmado temporal generado exitosamente
          content:
            application/json:
              schema:
                type: object
                properties:
                  downloadUrl:
                    type: string
                    format: uri
                  expiresInSeconds:
                    type: integer
                    example: 900
        '403':
          description: El usuario no tiene autorización para acceder a este informe médico
        '404':
          description: Resultado no encontrado o aún no validado
```

### D. Tareas de Implementación (`specs/006-entrega-resultados-minio/tasks.md`)
* `[ ] T001: Configurar cliente MinIO SDK en la capa de infraestructura del backend.`
* `[ ] T002: Implementar servicio de generación de presigned URLs con expiración configurable.`
* `[ ] T003: Crear middleware/guard de autorización para verificar parentesco o titularidad del paciente.`
* `[ ] T004: Exponer endpoint GET /api/v1/resultados/{id}/descargar.`
* `[ ] T005: Pruebas de integración verificando que informes no validados retornen 404/403.`

---

## 4. Beneficios para la Sustentación ante el Jurado

1. **Defensa Metodológica Sólida:** Podrás demostrar que tu proyecto no se programó improvisando prompts, sino que utilizó la metodología estándar de la industria (SDD) avalada por GitHub.
2. **Trazabilidad 100% Demostrable:** Si el jurado pregunta: *"¿Por qué implementaron MinIO con URLs prefirmadas en vez de servir archivos desde Node.js?"*, podrás mostrar la cadena directa:  
   `Atributo de Rendimiento/Seguridad` $\rightarrow$ `ADR` $\rightarrow$ `Constitution` $\rightarrow$ `Spec` $\rightarrow$ `Plan` $\rightarrow$ `Task`.

