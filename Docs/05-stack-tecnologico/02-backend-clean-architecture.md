# 02. Capa de Backend: Monolito Modular y Clean Architecture

## 1. Filosofía Arquitectónica: Desacoplamiento del Dominio

El backend está construido sobre **NestJS con el motor Fastify**, estructurado bajo los principios de **Clean Architecture (Arquitectura Hexagonal)**.

La regla de oro del backend es:  
**La lógica de negocio y las reglas médicas residen en TypeScript puro dentro de `domain/`, completamente agnósticas de NestJS, de la base de datos o de librerías externas.**

---

## 2. Estructura de Capas por Módulo

Cada módulo de negocio (ej. `citas`, `resultados`, `identidad`) implementa tres capas concéntricas:

```mermaid
flowchart TD
    subgraph Infra["3. Infraestructura (Exterior)"]
        Ctrl["Controlador HTTP (Fastify)"]
        Repo["Repositorio Drizzle SQL"]
        MinioClient["Adaptador MinIO S3"]
    end

    subgraph App["2. Aplicación (Casos de Uso)"]
        UC["ReservarCitaUseCase"]
        ValUC["ValidarInformeUseCase"]
        DTO["DTOs y Mapeadores"]
    end

    subgraph Domain["1. Dominio (TypeScript Puro - Inmutable)"]
        Ent["Entidad CitaMedica"]
        VO["Value Object FechaHoraCita"]
        Rules["Regla: No doble reserva de médico"]
    end

    Infra --> App
    App --> Domain
```

---

## 3. Ejemplo de Dominio Puro vs. Infraestructura

### Dominio Puro (`src/modules/citas/domain/cita-medica.ts`):
```typescript
// Cero decoradores de NestJS, cero decoradores de ORM
export class CitaMedica {
  constructor(
    public readonly id: string,
    public readonly pacienteId: string,
    public readonly medicoId: string,
    public readonly fechaHora: Date,
    private _estado: 'PROGRAMADA' | 'CONFIRMADA' | 'ATENDIDA' | 'CANCELADA'
  ) {}

  public cancelar(motivo: string, horasAnticipacion: number): void {
    if (this._estado === 'ATENDIDA') {
      throw new Error('No se puede cancelar una cita que ya fue atendida.');
    }
    if (horasAnticipacion < 24) {
      throw new Error('Las citas deben cancelarse con al menos 24 horas de anticipación.');
    }
    this._estado = 'CANCELADA';
  }

  public get estado() {
    return this._estado;
  }
}
```

### Capa de Aplicación (`src/modules/citas/application/reservar-cita.usecase.ts`):
Orquesta el caso de uso invocando interfaces (puertos), sin saber si los datos vienen de PostgreSQL o de memoria.

### Capa de Infraestructura (`src/modules/citas/infra/`):
Contiene el controlador Fastify que recibe la petición HTTP y el repositorio que ejecuta la consulta SQL mediante Drizzle ORM.

