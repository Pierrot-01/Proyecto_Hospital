# 03. Persistencia, Concurrencia y Almacenamiento Desacoplado

## 1. Concurrencia e Integridad Transaccional (PostgreSQL + Redis)

El mayor desafío operativo en el Hospital Las Mercedes son los picos de concurrencia a las **07:00 AM**, cuando cientos de pacientes intentan apartar turnos médicos al mismo tiempo.

El sistema resuelve esto mediante una estrategia de **protección en tres niveles**:

```mermaid
sequenceDiagram
    autonumber
    actor P as Paciente
    participant API as NestJS Backend
    participant REDIS as Redis 7 (Memoria)
    participant PG as PostgreSQL 16 (Disco)

    P->>API: POST /citas (medico_id, fecha_hora)
    API->>REDIS: 1. Adquirir candado distribuido Redlock (medico:fecha)
    alt Candado ocupado (Otro paciente reservando al mismo tiempo)
        REDIS-->>API: Error: Turno en proceso de reserva
        API-->>P: 409 Conflict ("El turno está siendo seleccionado por otro usuario")
    else Candado adquirido (Exclusivo por 30 segundos)
        REDIS-->>API: Candado concedido
        API->>PG: 2. Transacción Serializable con Constraint UNIQUE
        PG-->>API: Cita guardada exitosamente
        API->>REDIS: 3. Liberar candado Redlock
        API-->>P: 201 Created (Cita Confirmada)
    end
```

---

## 2. Almacenamiento Desacoplado con MinIO (S3 Compatible)

* **El problema de salud pública:** Guardar PDFs de laboratorio y radiografías pesadas (10MB - 50MB) en PostgreSQL satura el almacenamiento de la base de datos, ralentiza los respaldos y degrada las consultas relacionales.
* **La solución arquitectónica:**  
  * Los archivos van directamente a **MinIO**.
  * La base de datos solo almacena el identificador: `s3://resultados/2026/informe-482.pdf`.
  * Cuando el paciente o el médico solicita descargar el archivo, el backend genera una **URL pre-firmada con expiración a 15 minutos**:
    ```typescript
    const presignedUrl = await minioClient.presignedGetObject(
      'resultados-medicos',
      'informe-482.pdf',
      15 * 60 // 15 minutos de vigencia
    );
    ```
  * El navegador descarga el archivo **directamente desde MinIO**, liberando al backend de procesar gigabytes de archivos binarios.

---

## 3. Resiliencia ante Fallos Externos: Transactional Outbox Pattern

* Si el servidor de correos (SMTP) se cae, la reserva de la cita **NO falla ni se revierte**.
* La cita se persiste en `citas` y el evento `CitaConfirmada` se guarda en la tabla `outbox_events` dentro de la **misma transacción de base de datos**.
* Un worker en segundo plano lee los eventos pendientes y reintenta el envío de correos cuando el servicio SMTP se recupere.

