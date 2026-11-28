# 🎯 05. Tablero de Control del Director del Proyecto
**Sistema Web para la Gestión de Citas Médicas y Entrega de Resultados**  
*Hospital Regional Docente de Las Mercedes · IS-488 Arquitectura de Software · UNSCH*  
**Director del Proyecto:** Jhony Alberto Sulca Mendoza

---

## 1. Estado General de las Features (Catálogo Oficial)

```mermaid
pie title Estado de Features del Proyecto HRA
    "001-Autenticación y RBAC (MVP Construido)" : 40
    "002-Reserva de Citas (Pendiente)" : 15
    "003-Programación Médica (Pendiente)" : 10
    "004-Resultados Laboratorio (Pendiente)" : 10
    "005-Validación Médica (Pendiente)" : 10
    "006-Entrega MinIO (Pendiente)" : 10
    "007-Asistente RAG IA (Pendiente)" : 5
```

| ID | Feature | Historias Cubiertas | Estado | Siguiente Paso |
| :---: | :--- | :--- | :---: | :--- |
| **001** | **Autenticación, RBAC y Representación** | HU11, HU12, HU13 | 🟡 **MVP Listo (T001-T105)** | Validar Docker (T106) y arrancar US2 (T107) |
| **002** | **Reserva y Cancelación de Citas** | HU01, HU02 | ⚪ En catálogo SDD | Redactar `spec.md` con candados Redlock |
| **003** | **Programación Médica y Agendas** | HU08, HU09 | ⚪ En catálogo SDD | Definición de turnos por consultorio |
| **004** | **Carga de Resultados de Laboratorio** | HU04, HU05 | ⚪ En catálogo SDD | Integración con bucket MinIO S3 |
| **005** | **Validación Médica Facultativa** | HU06, HU07 | ⚪ En catálogo SDD | Firma digital de resultados |
| **006** | **Entrega Segura de Resultados** | HU03, RF03 | ⚪ En catálogo SDD | Visor Canvas y URLs temporales de 15 min |
| **007** | **Asistente Clínico RAG con IA** | Módulo Especial | ⚪ En catálogo SDD | Embeddings con `pgvector` en PostgreSQL |

---

## 2. Estado de la Feature 001 (`specs/001-autenticacion-y-rbac/`)

| Fase | Tareas | Responsable | Estado | Contenido |
| :--- | :---: | :---: | :---: | :--- |
| **Fase 1: Setup** | T001–T014 | OpenCode | ✅ **COMPLETO** | Monorepo pnpm, TypeScript estricto, ESLint, dependency-cruiser, Docker Compose y scaffolds. |
| **Fase 2: Foundational** | T015–T069 | OpenCode | ✅ **COMPLETO** | Dominio puro (7 entidades), puertos, 14 tablas Drizzle, 6 migraciones SQL, Outbox y UI base. |
| **Fase 3: US1 (Sesión Segura)** | T070–T105 | OpenCode | ✅ **COMPLETO** | Casos de uso de login, rotación de sesiones, bloqueo por fuerza bruta, recuperación y vistas web. |
| **Checkpoint: T106** | T106 | OpenCode | ⏸️ **PAUSADO** | Pruebas de integración y E2E (espera inicio de Docker). |
| **Fase 4: US2 (RBAC y Objetos)** | T107–T122 | Por asignar | ⏳ **PENDIENTE** | Roles (`PACIENTE`, `MEDICO`, `AUDITOR`, etc.) y filtrado SQL por `patient_id`. |
| **Fase 5: US3 (Representación)** | T123–T147 | Por asignar | ⏳ **PENDIENTE** | Acreditación de padres/tutores y subida de evidencias a MinIO S3. |
| **Fase 6: US4 (Auditoría Forense)** | T148–T166 | Por asignar | ⏳ **PENDIENTE** | Registro inmutable append-only con encadenamiento SHA-256. |
| **Fase 7: US5 (Administración)** | T167–T182 | Por asignar | ⏳ **PENDIENTE** | Panel administrativo de usuarios y asignación de roles. |
| **Fase 8: Polish y Calidad** | T183–T196 | Por asignar | ⏳ **PENDIENTE** | Pruebas de accesibilidad con axe, tests de carga k6 y HSTS. |

---

## 3. Decisiones que Jhony Debe Tomar Ahora (Tú Tienes el Control)

Para que ningún agente avance sin tu dirección, estas son las 3 decisiones inmediatas:

### 🔘 Decisión 1: ¿Cuándo levantar la base de datos local con Docker?
* **Contexto:** T106 requiere PostgreSQL, Redis, MinIO y MailHog corriendo en tu máquina.
* **Comando para cuando estés listo:**  
  ```powershell
  docker compose -f infra/docker-compose.yml up -d
  ```
* **Impacto:** Permite correr las 11 pruebas de integración y verificar la conexión a base de datos. Si no tienes Docker instalado o abierto en este momento, podemos omitir T106 temporalmente y continuar con el código de la siguiente fase.

### 🔘 Decisión 2: ¿Autorizar el inicio del siguiente bloque de código: US2 (T107–T122)?
* **Contexto:** La historia de usuario 2 (**US2**) implementa el Control de Acceso Basado en Roles (RBAC) y la seguridad a nivel de objeto (un paciente solo ve sus propias citas y resultados).
* **Tu decisión:** Si autorizas, OpenCode implementará las tareas T107 a T122 paso a paso.

### 🔘 Decisión 3: Realizar el commit de consolidación en Git
* **Contexto:** Se ha limpiado el proyecto (borrado `Img/`, `sustentacion` y `boilerplate-angular`) y se ha creado este centro de aprendizaje.
* **Tu decisión:** Autorizar hacer un commit formal para dejar el repositorio limpio y registrado en el historial de Git.
