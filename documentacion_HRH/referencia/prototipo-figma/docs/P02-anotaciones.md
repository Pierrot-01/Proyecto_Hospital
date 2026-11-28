# P02 · Mis representados — Anotaciones de diseño

Fuentes: especificación 001 (actualización de US3 del 16 de noviembre de 2026) y catálogo, ficha P02 → «Modal de vinculación y verificación de representación».

## Alta de un nuevo vínculo

- La persona adulta se identifica por su sesión; el formulario solo pide los datos del menor (catálogo P02; US3, escenario 7).
- Un verificador simulado contrasta la filiación y la facultad de representación. La persona solicitante no elige el resultado (Clarifications, decisión del 16 de noviembre; FR-016).
- Con filiación y facultad confirmadas, la tarjeta aparece como «Vínculo activo», se suma un vínculo activo y se muestran solo las acciones autorizadas. Se registran el origen y la referencia de verificación, el alcance y la vigencia; para un menor, la vigencia simulada termina al cumplir 18 años (FR-016; US3, escenario 7).
- Si el resultado no es concluyente, si el servicio no está disponible o si se trata de una tutela, la tarjeta queda en «Pendiente de verificación por Admisión», el contador no cambia y solo se muestran los alcances solicitados.
- La coincidencia de datos de identidad por sí sola no concede permisos (FR-016). La declaración de veracidad por sí sola no autoriza el vínculo (catálogo P02).
- La validación de identidad y la verificación de filiación son comprobaciones distintas y ambas se simulan; no se presupone acceso a datos familiares de RENIEC (Assumptions). Implementación: `src/representationVerifier.ts`.
- La auditoría de la decisión no tiene representación visual en esta pantalla.

## Casos ficticios de prueba

Sesión de Rosa Elena Quispe Huamán (DNI 45872163), partiendo de 2 vínculos activos.

| Caso | Parentesco | DNI | Nombres completos | Fecha de nacimiento | Resultado esperado |
|---|---|---|---|---|---|
| Confirmado | Hijo(a) menor de edad | 73125846 | Lucas Quispe Rojas | 18/04/2016 | «Vínculo activo» · 3 activos |
| Solo coincide la identidad | Hijo(a) menor de edad | 74210593 | Sofía Quispe Rojas | 02/09/2019 | Pendiente · 2 activos |
| Servicio no disponible | Hijo(a) menor de edad | 79990001 | Cualquier nombre | Cualquier fecha | Pendiente · 2 activos |
| Tutela o evidencia adicional | Adulto mayor a cargo o Cónyuge/Familiar | Cualquiera | Cualquier nombre | Cualquier fecha | Pendiente · 2 activos |

Cualquier otro dato que no coincida con el registro ficticio da un resultado no concluyente y queda pendiente.
