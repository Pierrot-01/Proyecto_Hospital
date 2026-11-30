# Guion de presentación · Sprint 3 (máximo 5 minutos)

> **URL:** https://proyectohospital-production.up.railway.app
> **Repositorio:** https://github.com/Pierrot-01/Proyecto_Hospital
> Cuentas de demostración: `web_HRH/.env.demo.cuentas.txt` (archivo local, no se publica).

## Antes de presentar (5 minutos antes)

- [ ] Abrir la URL y `…/api/v1/health` para comprobar que todo responde.
- [ ] Tener abiertas tres pestañas: la URL pública, el panel de Railway y el repositorio en GitHub.
- [ ] Cerrar sesión en el portal para empezar la demo desde la presentación pública.

## Minuto a minuto

| Tiempo | Requisito | Qué mostrar | Qué decir |
|---|---|---|---|
| 0:00–0:45 | **Proyecto en funcionamiento** | La URL pública: portada, historia, servicios y normas | "Este es el portal del Hospital Regional de Ayacucho, desplegado y accesible desde cualquier navegador." |
| 0:45–1:45 | **Despliegue** | Panel de Railway: `Proyecto_Hospital`, `pgvector`, `Redis`, `Bucket` y `Console` en *Online* | "Está alojado en Railway. El servicio principal es una imagen Docker construida desde GitHub con la web React y el API NestJS; además hay PostgreSQL con pgvector, Redis y MinIO para archivos." |
| 1:45–2:15 | **Integración entre componentes** | `…/api/v1/health` con `database`, `redis` y `storage` en `up` | "El API verifica en vivo la comunicación con sus tres componentes." |
| 2:15–4:00 | **Flujo funcional** | Paciente (90000003): iniciar sesión → reservar cita con el filtro de especialidades → ver comprobante. Luego **Mis resultados** → abrir un informe | "La sesión vive en Redis, la cita se guarda en PostgreSQL y el informe se descarga desde MinIO con un enlace firmado que vence en 15 minutos." |
| 4:00–4:45 | **Evidencias (repositorio)** | GitHub: `web_HRH/Dockerfile`, `web_HRH/railway.json`, `documentacion_HRH/10-entrega-sprint-3/DESPLIEGUE.md` y el historial de commits | "Cada push a la rama desplegada vuelve a construir y publicar automáticamente; la documentación describe la arquitectura y el procedimiento." |
| 4:45–5:00 | Cierre | — | "El sistema está operativo, integrado y es reproducible desde el repositorio." |

## Si algo falla en vivo

- **La página tarda en cargar:** esperar unos segundos; Railway mantiene el servicio activo,
  pero el primer acceso puede tardar.
- **"Demasiados intentos" al iniciar sesión:** usar otra cuenta demo (por ejemplo, auditor
  90000008 o representante 90000004).
- **Plan B:** mostrar el health check y los registros (*Logs*) del servicio en Railway.
