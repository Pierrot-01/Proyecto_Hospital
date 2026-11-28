# Swagger UI y Postman — demostración de API

Complemento independiente de la entrega del Sprint 2. No modifica el backend,
los contratos, los secretos ni el informe principal que está siendo reconciliado.

## 1. Mostrar Swagger UI

Desde la raíz del repositorio:

```powershell
npm --prefix web_HRH/tools/api-demo ci --ignore-scripts
npm --prefix web_HRH/tools/api-demo start
```

Abre **http://127.0.0.1:8088**. Selecciona Identidad, Citas o Diagnósticos
en el selector superior. Puedes buscar rutas y desplegar campos, respuestas
y esquemas. Swagger lee directamente los tres YAML existentes; no mantiene
copias ni genera otra fuente de verdad. No necesita Docker ni una API activa.

El visor no ofrece `Try it out`: las operaciones reales se realizan en Postman.
Esto evita introducir un proxy, cambiar CORS o transportar sesiones desde un
nuevo origen. Los recursos Swagger se sirven localmente (versión 5.36.0 fijada
en el paquete independiente), sin CDN ni validador remoto.

## 2. Importar Postman

Importa estos dos archivos desde esta carpeta:

- [Colección](HRH-Sprint2.postman_collection.json).
- [Entorno local sin secretos](HRH-local.postman_environment.json).

Selecciona el entorno importado. `baseUrl` apunta por defecto a
`http://localhost:3010/api/v1`, reservado al entorno aislado. La URL no demuestra
por sí sola qué base de datos utiliza el servidor: comprueba su configuración
antes de habilitar escrituras. No inicies pruebas de carga para esta exposición.

Para consultas sobre DEMO puede usarse `http://localhost:3000/api/v1`, manteniendo
`allowMutations=false`. No ejecutes el catálogo completo con Collection Runner:
contiene operaciones de varios roles, con IDs y cuerpos que deben prepararse.

### Primera demostración: peticiones públicas

Ejecuta la carpeta **00 · Lectura pública (sin credenciales)**:

1. Obtener CSRF: espera HTTP 200 y estructura del token (no lo copies a documentación).
2. Fecha inválida: espera HTTP 422 con Problem Details.

### Inicio de sesión

1. Completa `documentNumber` y `password` solo localmente con una cuenta DEMO.
   El cuerpo inicial usa DNI; ajusta el tipo en el cuerpo si tu cuenta utiliza otro.
2. En la carpeta auth, envía `POST /auth/login`.
3. Postman conserva las cookies automáticamente; no deshabilites su cookie jar.
4. Envía `GET /auth/me` y comprueba usuario y roles.
5. Antes de cambiar de cuenta, ejecuta `POST /auth/logout` y luego otro login.

Cada mutación obtiene un CSRF nuevo mediante `pm.sendRequest` usando el contexto
de cookies actual. No se exporta ni persiste el token como variable. Mantén
el mismo hostname en todas las peticiones y no relajes cookies/CSRF del backend.
Si tus cookies están configuradas como Secure, este perfil HTTP local no aplica:
no cambies seguridad para adaptarlo; prepara otro perfil autorizado.

### Recorrido de citas

Con paciente DEMO: consulta `GET /availability`, elige un cupo del resultado y
completa los campos de `POST /appointments` conforme al contrato. Para reservar
o cancelar, confirma primero el entorno aislado y establece localmente
`allowMutations=true` e `isolatedEnvironmentConfirmed=true`. Después consulta
`GET /appointments`. Copia el ID devuelto a la variable específica que muestra
la petición de ticket o cancelación. No uses IDs de ejemplo como registros reales.

### Recorrido clínico

1. LABORATORIO: `POST /diagnostics/laboratory/results`; completa los metadatos y
   selecciona un PDF local DEMO en Body → form-data.
2. VALIDADOR/MEDICO autorizado: consulta pendientes, completa el ID de la petición
   de vista previa y revisa. Para validar, completa decisión y versión vigente
   según el contrato; no reutilices versiones antiguas.
3. PACIENTE correspondiente: consulta contextos y resultados; solicita la URL
   de descarga con el ID recibido.
4. Abre la URL prefirmada mientras siga vigente. No la guardes como evidencia
   pública ni envíes cookies o contraseñas de la API a esa URL.

En Imágenes, selecciona el PDF y los archivos de placas con los nombres de campo
definidos en el contrato. Postman debe generar el boundary multipart: no añadas
manualmente un encabezado Content-Type para esas peticiones.

Las pruebas de cada operación esperan un código exitoso documentado. Si ejecutas
deliberadamente un caso negativo, su aserción de éxito fallará: registra entonces
el código esperado del caso, sin confundir ese fallo intencional con una regresión.
El catálogo no aprovisiona pacientes, médicos, horarios ni archivos.

## 3. Regeneración y comprobación

Si cambian los OpenAPI, regenera (los archivos exportados se sobrescriben;
guarda tus valores privados únicamente en Postman, no en los JSON del repositorio):

```powershell
node web_HRH/tools/api-demo/generate-postman.mjs
node web_HRH/tools/api-demo/verify-postman.mjs
```

Con la API activa, puedes ejecutar únicamente las dos peticiones públicas:

```powershell
npx newman@6.2.1 run documentacion_HRH/09-entrega-sprint-2/api-demo/HRH-Sprint2.postman_collection.json -e documentacion_HRH/09-entrega-sprint-2/api-demo/HRH-local.postman_environment.json --env-var baseUrl=http://localhost:3000/api/v1 --folder "00 · Lectura pública (sin credenciales)"
```

No exportes un entorno después de introducir credenciales sin limpiar sus valores.
Las capturas del guion tampoco deben mostrar cookies, claves o datos personales.

## 4. Evidencia y límites — 2026-11-28

- Generación desde contratos actuales: **58 operaciones** (31 identidad, 14 citas,
  13 diagnósticos) y dos peticiones públicas adicionales de demostración.
  Es un recuento de operaciones en YAML, no una auditoría nueva de cobertura de
  controladores. No sustituye el inventario del informe principal (54/54), que
  debe reconciliarse por separado si corresponde.
- Chromium real: renderizados los tres contratos, sin errores JavaScript y sin
  botones de ejecución. [Captura del visor](swagger-ui.png).
- No se cambió código de API, frontend, contratos ni configuración del entorno.
- La API en localhost:3000 no estaba disponible (ECONNREFUSED) y Docker estaba
  apagado al intentar las peticiones públicas. La verificación HTTP de Postman
  queda pendiente; no se acredita aquí login, reserva ni descarga reales.
- Las comprobaciones aisladas del script verifican sintaxis, exclusión de
  destinos externos, bloqueo de escrituras y obtención de CSRF. No sustituyen
  pruebas de integración ni usan pacientes.

## Referencias de las herramientas

- [Configuración Swagger UI](https://swagger.io/docs/open-source-tools/swagger-ui/usage/configuration/).
- [Scripts de peticiones Postman](https://learning.postman.com/docs/tests-and-scripts/write-scripts/postman-sandbox-reference/pm-send-request/).
- [Cookies en Postman](https://learning.postman.com/docs/use/send-requests/response-data/cookies/).
