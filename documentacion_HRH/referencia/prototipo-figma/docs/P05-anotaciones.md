# P05 · Mis resultados — Anotaciones de diseño

Fuentes: catálogo, ficha P05 «Bandeja de Resultados Diagnósticos del Paciente»; SDD 004 (US3, bloqueo de acceso prematuro) y SDD 006 (US1, bandeja; US2, enlaces temporales).

## Acceso y contexto

- Se entra desde «Ver resultados de Mateo» en P02, con Mateo seleccionado.
- La barra superior identifica a Rosa como titular de la cuenta. Un aviso indica que se consultan los resultados de Mateo como representante y que el acceso queda registrado (SDD 006 · US1, escenario 2).
- El selector solo incluye a la titular y a los familiares con vínculo activo y alcance de resultados. Juana no aparece porque su vínculo solo autoriza citas; un texto bajo el selector lo explica. Su tarjeta en P02 tampoco tiene acción de resultados.

## Estudios

- Pestañas «Laboratorio» e «Imágenes». Orden del más reciente al más antiguo.
- Columnas de la ficha: fecha del estudio, tipo de prueba, médico firmante (CMP), estado y acciones. El área (por ejemplo, «Patología Clínica · Hematología») se muestra bajo el tipo de prueba para cubrir la especialidad que pide el SDD 006 · US1, escenario 1.
- Pendiente: etiqueta «En proceso de validación médica», sin tipo de prueba, médico firmante, detalles clínicos ni descarga (SDD 004 · US3; SDD 006 · US1, escenario 3).
- Publicado: datos completos y «Descargar informe PDF».

## Descarga simulada

- Al pulsar «Descargar informe PDF», el botón muestra «Generando enlace…» y luego un aviso con la cuenta atrás del enlace temporal: 15 minutos (900 s), según el SDD 006 · US2. Al llegar a cero, el aviso indica que el enlace expiró.
- No se descarga ningún archivo ni se llama a ninguna API; todo ocurre en memoria.

## Diferencias entre documentos

- Descarga de un pendiente: el SDD 004 · US3 pide el botón deshabilitado; el SDD 006 · US1 pide no ofrecer enlace. Se siguió la indicación de la revisión: sin botón.
- Texto del botón: la ficha dice «Descargar Informe PDF Firmado»; se usó «Descargar informe PDF» por indicación de la revisión.
- La ficha no incluye la columna de especialidad que pide el SDD 006.

## Pendiente

- Visor de imágenes P06 y la acción «Explorar placas en visor web» para la pestaña Imágenes.

## Datos de ejemplo

- Dos estudios ficticios de laboratorio de Mateo (`src/results.ts`): uno pendiente y un hemograma completo publicado. Rosa y los familiares nuevos no tienen resultados.
