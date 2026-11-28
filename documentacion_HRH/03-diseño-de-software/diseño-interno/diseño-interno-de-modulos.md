# Diseño interno de módulos

> **Proyecto:** Sistema de Gestión Hospitalaria (HRA) · **Backend:** TypeScript / NestJS (Fastify Adapter) · **Módulo de referencia:** Citas Médicas  
> **Enfoque arquitectónico:** Clean Architecture dentro de cada módulo del monolito modular  
> **Nivel C4:** 4 – Código · **Versión:** 1.0

---

## 1. Propósito

Este documento describe **cómo se organiza el código dentro de un módulo** del backend del sistema HRA. Tiene tres objetivos fundamentales:

- Que todos los módulos del sistema hospitalario (Pacientes, Citas, Atenciones, Diagnósticos, etc.) se construyan con la misma estructura y convención.
- Que las reglas de negocio médico y gestión de cupos queden estrictamente aisladas de la tecnología y proveedores externos.
- Que cualquier integrante del equipo de desarrollo sepa exactamente dónde ubicar cada archivo y qué dependencias tiene permitido importar.

---

## 2. Estructura de carpetas

A continuación se muestra la estructura del módulo de referencia **Citas**:

```text
src/
└── modules/
    └── citas/
        ├── dominio/
        │   ├── cita.ts                       Entidad Cita con reglas de validación y estados
        │   ├── horario-cupo.ts               Objeto de valor HorarioCupo (médico, fecha, hora)
        │   ├── estado-cita.ts                Enumeración EstadoCita (PROGRAMADA, CONFIRMADA, etc.)
        │   ├── cita-repository.ts            Interfaz (puerto) de persistencia de citas
        │   ├── notificador-port.ts           Interfaz (puerto) para notificar al paciente
        │   └── resultado-notificacion.ts     DTO de confirmación del envío de notificación
        ├── aplicacion/
        │   ├── reservar-cita.use-case.ts     Caso de uso ReservarCita
        │   ├── reservar-cita.command.ts      DTO de entrada validado para reservar cita
        │   └── cancelar-cita.use-case.ts     Caso de uso CancelarCita
        ├── infraestructura/
        │   ├── drizzle-cita.repository.ts    Implementación del repositorio con PostgreSQL y Drizzle ORM
        │   ├── redis-bloqueo-cupos.ts        Manejo de bloqueo concurrente de cupos en Redis
        │   └── smtp-notificador.adapter.ts   Implementación de notificación asíncrona (Outbox / Nodemailer)
        ├── presentacion/
        │   ├── cita.controller.ts            Controlador NestJS (traduce HTTP/Fastify ⇄ Casos de Uso)
        │   └── dtos/                         Esquemas Zod y DTOs validados
        ├── citas.module.ts                   Módulo NestJS configurando proveedores e inyección de dependencias
        └── index.ts                          API pública expuesta para otros módulos del monolito
```

### Responsabilidades por archivo

| Archivo | Capa | Responsabilidad | Importa de |
|---|---|---|---|
| `cita.ts` | Dominio | Crear citas válidas, controlar transiciones de estado, validar cancelaciones (RN-01 a RN-04) | Solo dominio |
| `horario-cupo.ts` | Dominio | Representar de forma inmutable el profesional, especialidad, fecha y franja horaria | Nada |
| `estado-cita.ts` | Dominio | Definir los estados válidos: `PROGRAMADA`, `CONFIRMADA`, `ATENDIDA`, `CANCELADA` | Nada |
| `cita-repository.ts` | Dominio | Declarar el contrato de persistencia para guardar, buscar y validar disponibilidad | `cita.ts`, `horario-cupo.ts` |
| `notificador-port.ts` | Dominio | Declarar el contrato de mensajería para avisar al paciente | `resultado-notificacion.ts` |
| `reservar-cita.use-case.ts` | Aplicación | Coordinar la reserva: verificar disponibilidad, crear cita, persistir y solicitar notificación | Dominio |
| `reservar-cita.command.ts` | Aplicación | DTO con los datos de entrada limpios requeridos para la reserva | Nada |
| `postgres-cita-repository.ts` | Infraestructura | Implementar consultas SQL transaccionales en PostgreSQL | Dominio + driver de BD / ORM |
| `redis-bloqueo-cupos.ts` | Infraestructura | Garantizar exclusión mutua para evitar sobreventa de cupos concurrentes | Dominio + cliente Redis |
| `smtp-notificador.adapter.ts` | Infraestructura | Traducir llamadas del dominio al protocolo SMTP / proveedor de correos | Dominio + cliente de correo |
| `cita.controller.ts` | Presentación | Recibir peticiones HTTP, parsear payload, invocar el caso de uso y formatear códigos de estado | Aplicación |
| `citas.routes.ts` | Presentación | Declarar middlewares de seguridad JWT y registrar rutas en el router web | Presentación |
| `citas.module.ts` | Composición | Ensamblar adaptadores con casos de uso e inyectar dependencias | Todas las capas |
| `index.ts` | Composición | Exponer únicamente los servicios permitidos para consumo de otros módulos | `citas.module.ts` |

---

## 3. Capas del módulo y regla de dependencia

<!-- imagen #04 — Regla de Dependencia: Capas de Clean Architecture con clases reales -->

```mermaid
flowchart TD

    subgraph PRESENTACION["PRESENTACIÓN — Controladores HTTP"]
        P1["<b>CitaController</b><br>POST /api/v1/citas<br>Traduce HTTP ⇄ Casos de Uso"]
        P2["<b>DTOs de Entrada y JWT Guards</b><br>Validación de esquemas y roles RBAC"]
    end

    subgraph APLICACION["APLICACIÓN — Casos de Uso (sin frameworks)"]
        A1["<b>ReservarCitaUseCase</b><br>Orquesta: candado → validar → guardar → notificar"]
        A2["<b>CancelarCitaUseCase</b><br>Libera cupo y notifica al paciente"]
        A3["<b>ReservarCitaCommand</b><br>DTO validado de entrada"]
    end

    subgraph DOMINIO["DOMINIO — Núcleo Puro (sin dependencias externas)"]
        D1["<b>Entidad: Cita</b><br>RN-01 a RN-08 · Estado · cancelar()"]
        D2["<b>Obj. de Valor: HorarioCupo</b><br>Inmutable · esFutura()"]
        D3["«interface» CitaRepository<br>guardar() · existeReserva()"]
        D4["«interface» NotificadorPort<br>notificarConfirmacion()"]
        D5["«interface» BloqueoCupoPort<br>adquirirBloqueo() · liberarBloqueo()"]
    end

    subgraph INFRAESTRUCTURA["INFRAESTRUCTURA — Adaptadores Concretos"]
        I1["<b>DrizzleCitaRepository</b><br>Implementa CitaRepository con Drizzle ORM"]
        I2["<b>RedisBloqueoAdapter</b><br>Implementa BloqueoCupoPort con SET con NX y expiración"]
        I3["<b>OutboxNotificadorAdapter</b><br>Implementa NotificadorPort con Outbox y Nodemailer"]
    end

    PRESENTACION -->|"Dependencia hacia adentro"| APLICACION
    APLICACION -->|"Dependencia hacia adentro"| DOMINIO
    I1 -.->|"DIP: implementa interfaz"| D3
    I2 -.->|"DIP: implementa interfaz"| D5
    I3 -.->|"DIP: implementa interfaz"| D4

    style DOMINIO fill:#065f46,stroke:#34d399,stroke-width:3px,color:#fff
    style APLICACION fill:#1e3a8a,stroke:#60a5fa,stroke-width:2px,color:#fff
    style INFRAESTRUCTURA fill:#78350f,stroke:#fbbf24,stroke-width:2px,color:#fff
    style PRESENTACION fill:#4c1d95,stroke:#c084fc,stroke-width:2px,color:#fff

    style P1 fill:#312e81,stroke:#a5b4fc,color:#fff
    style P2 fill:#312e81,stroke:#a5b4fc,color:#fff
    style A1 fill:#1e40af,stroke:#93c5fd,color:#fff
    style A2 fill:#1e40af,stroke:#93c5fd,color:#fff
    style A3 fill:#1e40af,stroke:#93c5fd,color:#fff
    style D1 fill:#047857,stroke:#6ee7b7,color:#fff
    style D2 fill:#047857,stroke:#6ee7b7,color:#fff
    style D3 fill:#065f46,stroke:#a7f3d0,color:#fff
    style D4 fill:#065f46,stroke:#a7f3d0,color:#fff
    style D5 fill:#065f46,stroke:#a7f3d0,color:#fff
    style I1 fill:#78350f,stroke:#fde68a,color:#fff
    style I2 fill:#78350f,stroke:#fde68a,color:#fff
    style I3 fill:#78350f,stroke:#fde68a,color:#fff
```

> **Regla de dependencia:** El código solo puede importar hacia el centro (**Dominio**). El dominio no conoce bibliotecas HTTP, bases de datos ni servicios de correo externos.

| Capa | Contiene | Responsabilidad | Puede depender de | **No** puede depender de |
|---|---|---|---|---|
| **Dominio** | Entidades, objetos de valor, enumeraciones, interfaces (puertos) | Reglas del negocio de salud invariantes e independientes de cualquier tecnología | Nada externo | Aplicación, infraestructura, presentación, NestJS, Fastify, Drizzle ORM, Redis, SMTP |
| **Aplicación** | Casos de uso, comandos | Orquestar el flujo: validaciones de flujo, coordinación de repositorios y servicios | Dominio | Infraestructura, presentación, frameworks web |
| **Infraestructura** | Repositorios concretos, adaptadores externos, clientes caché | Implementar las interfaces del dominio con tecnologías concretas (Drizzle ORM, Redis, S3) | Dominio, librerías externas | Aplicación, presentación |
| **Presentación** | Controladores NestJS, Guards | Traducir peticiones HTTP/Fastify a comandos de aplicación y devolver códigos HTTP estándar | Aplicación, contratos Zod | Infraestructura, base de datos directa |
| **Composición** | `citas.module.ts` | Configurar el módulo NestJS e inyectar adaptadores y casos de uso | Todas las capas | — |

---

## 4. Diagrama de clases del módulo Citas

<!-- imagen #05 — Diagrama UML de Clases del Módulo Citas -->

```mermaid
classDiagram
    direction TB

    class CitaController {
        -reservarCitaUseCase: ReservarCitaUseCase
        +reservar(req: Request, res: Response): Promise~Response~
    }

    class ReservarCitaUseCase {
        -citaRepository: CitaRepository
        -notificadorPort: NotificadorPort
        +ejecutar(cmd: ReservarCitaCommand): Promise~string~
    }

    class ReservarCitaCommand {
        +pacienteId: string
        +profesionalId: string
        +especialidadId: string
        +fechaHora: Date
    }

    class Cita {
        -id: string
        -pacienteId: string
        -horario: HorarioCupo
        -estado: EstadoCita
        -codigoConfirmacion: string
        +crear(pacienteId: string, horario: HorarioCupo): Cita
        +confirmar(): void
        +cancelar(motivo: string, anticipacionHoras: number): void
        +getId(): string
    }

    class HorarioCupo {
        -profesionalId: string
        -especialidadId: string
        -fechaHora: Date
        +esFutura(): boolean
    }

    class EstadoCita {
        <<enumeration>>
        PROGRAMADA
        CONFIRMADA
        ATENDIDA
        CANCELADA
    }

    class CitaRepository {
        <<interface>>
        +guardar(cita: Cita): Promise~void~
        +existeReservaEnHorario(horario: HorarioCupo): Promise~boolean~
        +buscarPorId(id: string): Promise~Cita~
    }

    class NotificadorPort {
        <<interface>>
        +notificarConfirmacion(cita: Cita, contacto: string): Promise~ResultadoNotificacion~
    }

    class PostgresCitaRepository {
        -dbConnection: any
        +guardar(cita: Cita): Promise~void~
        +existeReservaEnHorario(horario: HorarioCupo): Promise~boolean~
        +buscarPorId(id: string): Promise~Cita~
    }

    class SmtpNotificadorAdapter {
        -mailer: any
        +notificarConfirmacion(cita: Cita, contacto: string): Promise~ResultadoNotificacion~
    }

    CitaController ..> ReservarCitaCommand : crea
    CitaController --> ReservarCitaUseCase : invoca
    ReservarCitaUseCase --> CitaRepository : usa
    ReservarCitaUseCase --> NotificadorPort : usa
    ReservarCitaUseCase ..> Cita : crea / manipula
    Cita *-- HorarioCupo : compone
    Cita --> EstadoCita : usa
    PostgresCitaRepository ..|> CitaRepository : implementa
    SmtpNotificadorAdapter ..|> NotificadorPort : implementa
```

### 4.1 Notación UML utilizada

| Símbolo | Significado | Ejemplo en el diagrama |
|---|---|---|
| Línea continua con flecha abierta (`-->`) | Asociación: una clase retiene referencia hacia otra | `ReservarCitaUseCase` → `CitaRepository` |
| Línea discontinua con flecha abierta (`..>`) | Dependencia: una clase crea o recibe como parámetro | `CitaController` ..> `ReservarCitaCommand` |
| Línea discontinua con triángulo hueco (`..|>`) | Realización: una clase implementa una interfaz | `PostgresCitaRepository` ..|> `CitaRepository` |
| Rombo relleno (`*--`) | Composición: ciclo de vida acoplado | `Cita` *-- `HorarioCupo` |
| `<<interface>>` | Interfaz (puerto sin implementación tecnológica) | `CitaRepository`, `NotificadorPort` |
| `-` / `+` | Visibilidad privada / pública | `- estado`, `+ confirmar()` |

---

## 5. Flujo de ejecución: reservar cita

<!-- imagen #06 — Diagrama de Secuencia: Flujo Reservar Cita Médica -->

```mermaid
sequenceDiagram
    autonumber
    actor Paciente as Paciente (Web)
    participant Ctrl as CitaController
    participant UC as ReservarCitaUseCase
    participant Entidad as Cita (Dominio)
    participant Repo as CitaRepository (PostgreSQL)
    participant Notif as NotificadorPort (SMTP)

    Paciente->>Ctrl: POST /api/v1/citas con datos de reserva
    Ctrl->>UC: ejecutar(cmd)
    UC->>Repo: existeReservaEnHorario(cmd.horario)
    alt Horario ocupado
        Repo-->>UC: true - ya existe cita
        UC-->>Ctrl: throw CupoNoDisponibleError
        Ctrl-->>Paciente: 409 Conflict Turno ya reservado
    else Horario libre
        Repo-->>UC: false
        UC->>Entidad: Cita.crear(cmd.pacienteId, cmd.horario)
        Entidad-->>UC: Instancia Cita estado PROGRAMADA
        UC->>Repo: guardar(cita)
        Repo-->>UC: OK Persistencia confirmada
        UC->>Notif: notificarConfirmacion(cita, emailPaciente)
        Notif-->>UC: OK Aviso encolado
        UC-->>Ctrl: citaId
        Ctrl-->>Paciente: 201 Created con citaId y detalles
    end
```

| Paso | Origen → Destino | Acción | Capa |
|---|---|---|---|
| 1 | Paciente Web → `CitaController` | Solicitud `POST /api/v1/citas` con token JWT y datos de reserva | Presentación |
| 2 | `CitaController` → `ReservarCitaUseCase` | Instancia comando y ejecuta `ejecutar(cmd)` | Presentación → Aplicación |
| 3 | `ReservarCitaUseCase` → `CitaRepository` | Invoca `existeReservaEnHorario(cmd.horario)` para verificar vacante | Aplicación → Dominio (interfaz) |
| 4 | `ReservarCitaUseCase` → `Cita` | Invoca `Cita.crear(pacienteId, horario)`; evalúa reglas de negocio | Aplicación → Dominio |
| 5 | `ReservarCitaUseCase` → `CitaRepository` | Invoca `guardar(cita)` para persistir en base de datos relacional | Aplicación → Dominio (interfaz) |
| 6 | `PostgresCitaRepository` → PostgreSQL | Ejecuta transacción `INSERT INTO citas ...` | Infraestructura → BD |
| 7 | `ReservarCitaUseCase` → `NotificadorPort` | Solicita envío de confirmación de reserva al paciente | Aplicación → Dominio (interfaz) |
| 8 | `SmtpNotificadorAdapter` → Servidor SMTP | Despacha correo electrónico con datos de la cita | Infraestructura → Externo |
| 9 | `CitaController` → Paciente Web | Responde `201 Created` con identificador y detalles de la cita | Presentación |
| Alt | Flujo alternativo | Si el cupo está ocupado, responde `409 Conflict` sin guardar nada | Dominio → Presentación |

---

## 6. Código de referencia del módulo Citas

### 6.1 Dominio · Entidades e interfaces de puertos

```typescript
// dominio/cita.ts
import { HorarioCupo } from './horario-cupo';
import { EstadoCita } from './estado-cita';
import { ReglaNegocioError } from '../../../shared/errores';

export class Cita {
  private constructor(
    readonly id: string,
    readonly pacienteId: string,
    private readonly horario: HorarioCupo,
    private estado: EstadoCita,
    private motivoCancelacion?: string
  ) {}

  static crear(pacienteId: string, horario: HorarioCupo): Cita {
    if (!pacienteId) {
      throw new ReglaNegocioError('RN-01: La cita médica debe tener un paciente asignado');
    }
    if (!horario.esFutura()) {
      throw new ReglaNegocioError('RN-02: La fecha y hora de la cita deben ser posteriores al momento actual');
    }
    return new Cita(crypto.randomUUID(), pacienteId, horario, EstadoCita.PROGRAMADA);
  }

  confirmar(): void {
    if (this.estado !== EstadoCita.PROGRAMADA) {
      throw new ReglaNegocioError('RN-03: Solo una cita en estado PROGRAMADA puede confirmarse');
    }
    this.estado = EstadoCita.CONFIRMADA;
  }

  cancelar(motivo: string, anticipacionHoras: number): void {
    if (this.estado === EstadoCita.ATENDIDA) {
      throw new ReglaNegocioError('RN-04: No es posible cancelar una cita que ya fue atendida');
    }
    if (anticipacionHoras < 2) {
      throw new ReglaNegocioError('RN-05: La cancelación debe realizarse con un mínimo de 2 horas de anticipación');
    }
    this.estado = EstadoCita.CANCELADA;
    this.motivoCancelacion = motivo;
  }

  getEstado(): EstadoCita {
    return this.estado;
  }
}
```

```typescript
// dominio/cita-repository.ts
import { Cita } from './cita';
import { HorarioCupo } from './horario-cupo';

export interface CitaRepository {
  guardar(cita: Cita): Promise<void>;
  existeReservaEnHorario(horario: HorarioCupo): Promise<boolean>;
  buscarPorId(id: string): Promise<Cita | null>;
}
```

```typescript
// dominio/notificador-port.ts
import { Cita } from './cita';
import { ResultadoNotificacion } from './resultado-notificacion';

export interface NotificadorPort {
  notificarConfirmacion(cita: Cita, correoDestino: string): Promise<ResultadoNotificacion>;
}
```

### 6.2 Aplicación · Caso de uso

```typescript
// aplicacion/reservar-cita.use-case.ts
import { Cita } from '../dominio/cita';
import { HorarioCupo } from '../dominio/horario-cupo';
import { CitaRepository } from '../dominio/cita-repository';
import { NotificadorPort } from '../dominio/notificador-port';
import { ReservarCitaCommand } from './reservar-cita.command';
import { ReglaNegocioError } from '../../../shared/errores';

export class ReservarCitaUseCase {
  constructor(
    private readonly citaRepository: CitaRepository,     // Puerto de persistencia
    private readonly notificadorPort: NotificadorPort      // Puerto de notificación
  ) {}

  async ejecutar(cmd: ReservarCitaCommand): Promise<string> {
    const horario = new HorarioCupo(cmd.profesionalId, cmd.especialidadId, cmd.fechaHora);

    const ocupado = await this.citaRepository.existeReservaEnHorario(horario);
    if (ocupado) {
      throw new ReglaNegocioError('El cupo seleccionado ya se encuentra reservado por otro paciente.');
    }

    const cita = Cita.crear(cmd.pacienteId, horario);
    await this.citaRepository.guardar(cita);

    // Notificación asíncrona desacoplada
    await this.notificadorPort.notificarConfirmacion(cita, cmd.emailPaciente);

    return cita.id;
  }
}
```

### 6.3 Infraestructura · Adaptador Drizzle ORM

```typescript
// infraestructura/drizzle-cita.repository.ts
import { CitaRepository } from '../dominio/cita-repository';
import { Cita } from '../dominio/cita';
import { HorarioCupo } from '../dominio/horario-cupo';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../shared/database/schema';
import { eq, and } from 'drizzle-orm';

export class DrizzleCitaRepository implements CitaRepository {
  constructor(private readonly db: NodePgDatabase<typeof schema>) {}

  async existeReservaEnHorario(horario: HorarioCupo): Promise<boolean> {
    const filas = await this.db
      .select({ id: schema.citas.id })
      .from(schema.citas)
      .where(
        and(
          eq(schema.citas.medicoId, horario.profesionalId),
          eq(schema.citas.fechaHora, horario.fechaHora),
          eq(schema.citas.estado, 'PROGRAMADA')
        )
      )
      .limit(1);

    return filas.length > 0;
  }

  async guardar(cita: Cita): Promise<void> {
    await this.db.insert(schema.citas).values({
      id: cita.id,
      pacienteId: cita.pacienteId,
      estado: cita.getEstado(),
      medicoId: cita.horario.profesionalId,
      fechaHora: cita.horario.fechaHora,
    });
  }

  async buscarPorId(id: string): Promise<Cita | null> {
    const fila = await this.db.query.citas.findFirst({
      where: eq(schema.citas.id, id),
    });
    return fila ? Cita.reconstituir(fila) : null;
  }
}
```

### 6.4 Presentación · Controlador NestJS

```typescript
// presentacion/cita.controller.ts
import { Controller, Post, Body, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { ReservarCitaUseCase } from '../aplicacion/reservar-cita.use-case';
import { ReservarCitaCommand } from '../aplicacion/reservar-cita.command';
import { AuthGuard } from '../shared/guards/auth.guard';
import { CurrentUser } from '../shared/decorators/current-user.decorator';

@Controller('api/v1/citas')
@UseGuards(AuthGuard)
export class CitaController {
  constructor(private readonly reservarCitaUseCase: ReservarCitaUseCase) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async reservar(
    @CurrentUser() usuario: { id: string; email: string },
    @Body() body: { profesionalId: string; especialidadId: string; fechaHora: string },
  ) {
    const cmd: ReservarCitaCommand = {
      pacienteId: usuario.id,
      profesionalId: body.profesionalId,
      especialidadId: body.especialidadId,
      fechaHora: new Date(body.fechaHora),
      emailPaciente: usuario.email,
    };

    const citaId = await this.reservarCitaUseCase.ejecutar(cmd);
    return { id: citaId, mensaje: 'Cita médica reservada exitosamente' };
  }
}
```
