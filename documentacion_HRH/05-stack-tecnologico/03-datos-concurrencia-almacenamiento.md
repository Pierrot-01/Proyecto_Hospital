# 03. Persistencia, Concurrencia y Almacenamiento Desacoplado

## 1. Concurrencia e Integridad Transaccional (PostgreSQL + Redis)

Al abrirse una agenda, varios pacientes pueden solicitar el mismo cupo. Redis coordina los intentos mediante un candado temporal por médico y hora. PostgreSQL conserva la garantía de unicidad incluso si el candado expira. Su índice único parcial permite volver a reservar un cupo cancelado.

```mermaid
sequenceDiagram
    autonumber
    actor P as Paciente
    participant API as NestJS Backend
    participant REDIS as Redis 7 (Memoria)
    participant PG as PostgreSQL 16 (Disco)

    P->>API: Solicitar reserva
    API->>REDIS: Adquirir candado por médico y hora con expiración
    alt Candado ocupado (Otro paciente reservando al mismo tiempo)
        REDIS-->>API: Error: Turno en proceso de reserva
        API-->>P: 409 Conflict ("El turno está siendo seleccionado por otro usuario")
    else Candado adquirido
        REDIS-->>API: Candado concedido
        API->>PG: Insertar reserva bajo índice único parcial
        alt Cupo ya ocupado
            PG-->>API: Conflicto de unicidad
            API->>REDIS: Liberar candado si conserva el token
            API-->>P: 409 Conflict
        else Reserva confirmada
            PG-->>API: Cita guardada
            API->>REDIS: Liberar candado si conserva el token
            API-->>P: 201 Created
        end
    end
```

---

## 2. Almacenamiento Desacoplado con MinIO (S3 Compatible)

* **El problema de salud pública:** Guardar PDFs de laboratorio y radiografías pesadas (10MB - 50MB) en PostgreSQL satura el almacenamiento de la base de datos, ralentiza los respaldos y degrada las consultas relacionales.
* **La solución arquitectónica:**  
  * Los archivos van directamente a **MinIO**.
  * La base de datos solo almacena el identificador: `s3://resultados/2026/informe-482.pdf`.
  * En el portal, la API comprueba que el resultado esté publicado y que el solicitante sea el titular o tenga representación vigente con alcance de resultados para ese paciente. Tras autorizarlo, firma la clave del objeto asociado al informe. El enlace expira a los 15 minutos.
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

