# Cobertura del SDD en el prototipo frontend

Fecha: 18 de noviembre de 2026.

## Dictamen

**Cobertura parcial. No se puede dar por completo el prototipo respecto del SDD.** Están representadas las pantallas P00–P09 y el recorrido técnico de carga, pero faltan operaciones, estados y perfiles documentados. El catálogo de pantallas tampoco recoge por sí solo todas las historias de usuario de las especificaciones.

Se revisó el código de `prototipo-figma/src`, las siete especificaciones `specs/001` a `specs/007`, el catálogo de pantallas y los pendientes del plan 001. Se ejecutaron `npm.cmd run build` y `npx.cmd --no-install tsc --noEmit` dentro de `prototipo-figma`: ambos finalizaron correctamente. Vite advierte sobre compatibilidad futura de su cargador de configuración.

Esta revisión es documental y estática, con comprobación de compilación. No repite las pruebas interactivas de navegador del informe del 16 de noviembre, ni certifica accesibilidad, adaptación móvil, rendimiento o integración. Los hallazgos de aquel informe permanecen como antecedentes; no se dan por resueltos sin nueva evidencia.

## Matriz de cobertura

| SDD / pantalla | Representado en el código del prototipo | Pendiente para completar el diseño |
| --- | --- | --- |
| 001 / P00 | Portada, secciones institucionales, entrada a sesión, regreso y espacio de reclamaciones. | Validar contenido y recursos institucionales y destino del Libro de Reclamaciones. Su enlace está deshabilitado expresamente; no es un canal operativo. |
| 001 / P01 | Paciente/personal, código institucional de personal, error genérico del personal, mostrar contraseña, formulario de recuperación. | Recuperación completa, nueva contraseña y enlace vencido/usado; estados de bloqueo y sesión expirada; representar rechazo de credenciales del paciente. |
| 001 / P02 | Dependientes activos/pendientes, alcances y verificación automática simulada con derivación excepcional. | Revocar, vencer y rechazar vínculos; bandeja de Admisión para revisar excepciones y registrar decisión/constancia. |
| 001 / US4 y US5 | No se identificaron vistas ni rutas correspondientes. | Consulta filtrada de auditoría; crear/activar/desactivar/bloquear cuentas, asignar/retirar los nueve roles y revocar sesiones. Resolver también el primer acceso del personal. |
| 002 / P03–P04 | Catálogo, disponibilidad, reserva con conflicto simulado, citas, cancelación, boleta e impresión. | Duplicidad por paciente/especialidad/día, recorrido de reserva asistida en Admisión y catálogo institucional completo. QR representado como simulación no escaneable. |
| 003 / P08 | Seleccionar médico/especialidad/consultorio, añadir turno, rechazar cruces por franja y bloquear fecha con impacto en citas. | Alta/inactivación de especialidades, vinculación de médicos con CMP/RNE, administración de consultorios y configuración de inicio/fin con divisibilidad del intervalo. |
| 004 / carga técnica | Separación laboratorio/imágenes, PDF, límites de tamaño/formato, envío y corrección/versiones. | Buscar paciente por DNI, área/código de examen y relación con orden; exigir al menos una placa radiológica, conservar placas al corregir PDF y representar fallo de carga/reintento. |
| 005 / P07 | Bandeja por ámbito, paginación, lectura de PDF/placas, publicación simulada y devolución con motivo de al menos diez caracteres. | Alinear la confirmación de firma con el catálogo: RNE, ratificación y clave/PIN; resolver diferencias de estados y de presentación clínica señaladas más abajo. |
| 006 / P05–P06 | Resultados por paciente y área, pendientes sin descarga, visor Canvas con herramientas y caducidad simulada de descarga. | Recorrido de pérdida de autorización por revocación y estados de archivo ausente/servicio caído. Descarga temporal, firma y autorización efectiva se verifican con backend. |
| 007 / P09 | Chat por reglas, descargo, emergencia, negativa de tratamiento, orientación a reserva y consulta de citas ficticias. | Recorrido de preparación de exámenes con fuente institucional validada, presentación de fuentes y modo degradado. El motor RAG no existe en este prototipo. |

## Hallazgos verificables y criterios de cierre

### 1. Administración y auditoría ausentes

**Referencia:** 001 US4/US5, FR-025 y FR-028–030. **Evidencia:** `App.tsx`, unión `Screen`, `hashScreens` y selección de perfiles; no hay componentes de administración de cuentas ni consulta de auditoría. P08 administra horarios, no cuentas.

**Cierre:** representar los recorridos de cuentas y roles ya aprobados, filtros de auditoría y respuestas sin permisos. Agregar su trazabilidad al catálogo; no inventar nuevos roles.

### 2. Recuperación sin resultado e inicio de paciente simplificado

**Referencia:** 001 US1, FR-003–007. **Evidencia:** `App.tsx`, `LoginForm.submit` solo ejecuta `preventDefault`; `login` llama directamente a `onLogin("patient")` para pacientes. El personal utiliza cuentas ficticias y una contraseña de demostración de nueve caracteres, distinta de la política de doce caracteres.

**Cierre:** representar solicitud recibida con mensaje genérico, nueva contraseña válida/inválida, enlace vencido/usado, credenciales incorrectas, bloqueo e inactividad. Identificar explícitamente los accesos de demostración. Esto no requiere enviar correo real todavía.

### 3. Ciclo de representación incompleto

**Referencia:** 001 US3, FR-016–020; 006 US4. **Evidencia:** `Dependents.tsx`, tipo `Dependent.status`, admite únicamente `active | pending`. `App.tsx` filtra por estado y alcance, sin comprobar `validUntil`. No hay acción de revocación ni bandeja de aprobación manual.

**Cierre:** mostrar activa, pendiente, rechazada, revocada y vencida; simular revisión de Admisión y pérdida de acceso al revocar/vencer, incluidos los selectores de citas/resultados.

### 4. Se admite duplicidad asistencial

**Referencia:** 002 US2, escenario 4. **Evidencia:** `Booking.tsx`, `confirmBooking`, solo simula conflicto sobre un cupo; `App.tsx`, `addAppointment`, evita repetir el código, no la combinación paciente/especialidad/fecha.

**Cierre:** la segunda reserva activa de esa combinación debe mostrar un error, conservar la primera y no añadir otra cita. La concurrencia entre usuarios sigue siendo una prueba posterior del backend.

### 5. Catálogo y programación parciales

**Referencia:** catálogo P03; 003 US1–US3. **Evidencia:** `bookingData.ts` contiene nueve especialidades ficticias y aclara que no dispone de la lista oficial de veinticuatro. `Schedules.tsx` selecciona datos existentes y añade franjas fijas; no ofrece los formularios de alta/inactivación ni vinculación médica. Permite intervalos de veinte minutos en franjas de 330 o 270 minutos, sin validar la divisibilidad exacta exigida por US3.

**Cierre:** completar formularios y reglas con datos de demostración identificados; obtener la lista institucional antes de presentarla como oficial. Acordar y reflejar cómo se configuran franjas divisibles, sin alterar silenciosamente la regla.

### 6. Carga radiológica sin placas y pérdida al corregir

**Referencia:** 004 US2. **Evidencia:** `Clinical.tsx`, `submit`, comprueba máximo de tres imágenes y tamaños, pero no un mínimo. Para conservar placas usa `active.photos`; las placas iniciales viven en `active.images`. Al corregir únicamente el PDF de esos ejemplos reconstruye `images` como lista vacía.

**Cierre:** un alta radiológica sin placas debe fallar; una corrección solo del PDF debe conservar todas las placas anteriores. Laboratorio debe seguir admitiendo un PDF sin imágenes.

### 7. Formulario técnico reducido

**Referencia:** 004 HU05 y US1, escenario 1. **Evidencia:** `Clinical.tsx` utiliza una lista fija `persons`, nombre del estudio y adjuntos; no recoge todos los datos documentados de identificación del examen.

**Cierre:** representar búsqueda por DNI, paciente inexistente, área/código de examen y asociación a orden conforme al alcance; mostrar errores de transferencia y recuperación sin duplicar el estudio.

### 8. Firma y estados pendientes de alineación

**Referencia:** catálogo P07; 005 US2; acuerdo de resultados del 17 de noviembre. **Evidencia:** `Clinical.tsx` muestra nombre/CMP y confirmación de firma simulada, sin RNE ni clave/PIN. `finish` pasa directamente a `PUBLICADO`, mientras 005 describe `VALIDADO`. La devolución ya utiliza el texto acordado y comprueba el motivo; ese cambio sí está representado.

**Cierre:** documentar si VALIDADO y PUBLICADO son estados distintos o una equivalencia de presentación; alinear catálogo y maqueta con la decisión. Aclarar también el formulario de hallazgos/CIE-10 y tabla analítica descritos en el catálogo frente al recorrido más reciente de revisión de PDF preparado por el servicio. No introducir edición clínica solo para imitar un catálogo desactualizado.

### 9. Asistente parcial

**Referencia:** 007 US1 y restricciones de accesibilidad. **Evidencia:** `Assistant.tsx`, `ask`, responde por expresiones regulares; «Preparación de exámenes» cae en ausencia de guía. No realiza búsqueda semántica ni presenta una guía oficial recuperada. El identificador del paciente de ejemplo es fijo.

**Cierre:** diseñar respuesta sustentada, ausencia de fuente y modo degradado con ejemplos claramente simulados. No inventar instrucciones médicas ni atribuirlas al hospital. La recuperación real y el aislamiento por identidad se verifican después de integrar.

## Pendientes documentales y de verificación

- El catálogo todavía dice «frontend pendiente» para P00, aunque `PublicHome.tsx` ya existe. También declara pendiente la adecuación de la devolución de informes, ya representada parcialmente. Actualizar estos estados con evidencia.
- El checklist exige versiones móviles para todas las pantallas, mientras las fichas P06–P08 delimitan otros formatos. Acordar el alcance responsive y repetir pruebas a 390 px, teclado y foco. No se ha cerrado el desbordamiento documentado el 16 de noviembre.
- El plan 001 ya registra diferencias con contratos/modelo/quickstart para verificación automática, código institucional, P00 y primer acceso. Completar la maqueta no cierra estas diferencias.
- `specs/002-reserva-citas/spec.md` dice «Implemented & Verified». Esa etiqueta no demuestra que el prototipo cubra la duplicidad ni que esté verificada la integración completa. No usarla como aprobación automática.
- El prototipo depende de React/Tailwind; su `package.json` no incluye Radix, Motion, TanStack Query o Zod, presentes en el diseño del frontend objetivo. La maqueta no acredita la adopción del stack final ni cambia por sí sola la arquitectura acordada.

## Orden de cierre propuesto

1. Conciliar catálogo, especificaciones y acuerdos posteriores donde se contradicen; conservar los requisitos ya aprobados.
2. Completar administración, auditoría, Admisión y estados de autenticación/representación.
3. Corregir duplicidad de citas, requisitos y conservación de placas; completar programación y formulario técnico.
4. Completar los estados de resultados y asistente, manteniendo las simulaciones identificadas y el contenido institucional pendiente de validación.
5. Recorrer cada criterio en navegador, incluyendo errores, móvil y teclado; registrar evidencia antes de declarar completa la maqueta.
6. Alinear plan, modelo, contratos y tareas de cada entrega y comenzar la implementación integrada por funcionalidad.

Las cookies seguras, permisos por objeto, transacciones, Redis, MinIO, firma, correo, auditoría inmutable y RAG real pertenecen a implementación e integración. En esta etapa corresponde representar sus efectos visibles y errores; no implementarlos dentro de la maqueta para aparentar cobertura.
