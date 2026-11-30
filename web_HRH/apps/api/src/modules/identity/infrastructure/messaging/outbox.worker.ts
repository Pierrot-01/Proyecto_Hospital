import {
  Inject,
  Injectable,
  Logger,
  Optional,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';
import { crearTransporteBrevo } from './brevo.transporter';
import { crearTransporteResend, type EnviadorCorreo } from './resend.transporter';
import type { Env } from '../../../../shared/config/env.schema';
import type { OutboxMessage, OutboxRepository } from '../../application/ports/outbox.repository';
import {
  OUTBOX_REPOSITORY,
  PACIENTE_PORT,
  USUARIO_REPOSITORY,
  REPRESENTACION_REPOSITORY,
} from '../../application/ports/tokens';
import type { PacientePort } from '../../application/ports/paciente.port';
import type { UsuarioRepository } from '../../application/ports/usuario.repository';
import type { RepresentacionRepository } from '../../application/ports/representacion.repository';
import type { AlcanceRepresentacion } from '../../domain/entities/representacion';

const INTERVALO_MS = 5_000;

/**
 * Formatea fechas/horas deterministamente en la zona horaria del hospital (America/Lima, UTC-5)
 * para presentación al usuario en correos electrónicos institucionales.
 */
export function formatearFechaHoraPerú(fechaOString: Date | string): string {
  if (!fechaOString) return '';
  const d = typeof fechaOString === 'string' ? new Date(fechaOString) : fechaOString;
  if (isNaN(d.getTime())) return String(fechaOString);

  // Si la entrada es estrictamente una fecha 'YYYY-MM-DD', formatear como DD/MM/YYYY
  if (typeof fechaOString === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(fechaOString.trim())) {
    const [y, m, dia] = fechaOString.trim().split('-');
    return `${dia}/${m}/${y}`;
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    hourCycle: 'h23',
  });

  const parts = formatter.formatToParts(d);
  const partMap: Record<string, string> = {};
  for (const p of parts) {
    partMap[p.type] = p.value;
  }

  const day = (partMap['day'] ?? '01').padStart(2, '0');
  const month = (partMap['month'] ?? '01').padStart(2, '0');
  const year = partMap['year'] ?? '1970';
  const hour = (partMap['hour'] ?? '00').padStart(2, '0');
  const minute = (partMap['minute'] ?? '00').padStart(2, '0');

  return `${day}/${month}/${year} ${hour}:${minute} (Hora de Perú, UTC-5)`;
}

@Injectable()
export class OutboxWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxWorker.name);
  private timer: NodeJS.Timeout | undefined;
  private procesando = false;
  private readonly transporter: EnviadorCorreo;
  private readonly remitente: string;

  constructor(
    @Inject(OUTBOX_REPOSITORY) private readonly outbox: OutboxRepository,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
    @Optional() @Inject(PACIENTE_PORT) private readonly pacientePort?: PacientePort,
    @Optional() @Inject(USUARIO_REPOSITORY) private readonly usuarioRepo?: UsuarioRepository,
    @Optional() @Inject(REPRESENTACION_REPOSITORY) private readonly representacionRepo?: RepresentacionRepository,
    @Optional() customTransporter?: Transporter,
  ) {
    const brevoApiKey = this.config.get('BREVO_API_KEY', { infer: true });
    const resendApiKey = this.config.get('RESEND_API_KEY', { infer: true });
    this.transporter =
      customTransporter ??
      (brevoApiKey ? crearTransporteBrevo(brevoApiKey) : undefined) ??
      (resendApiKey ? crearTransporteResend(resendApiKey) : undefined) ??
      nodemailer.createTransport({
        host: this.config.get('SMTP_HOST', { infer: true }),
        port: this.config.get('SMTP_PORT', { infer: true }),
        secure: false,
      });
    const correoRemitente = this.config.get('SMTP_FROM', { infer: true });
    this.remitente = `Hospital Regional de Ayacucho <${correoRemitente}>`;
  }

  onModuleInit(): void {
    if (
      this.config.get('NODE_ENV', { infer: true }) === 'test' ||
      process.env.NODE_ENV === 'test'
    ) {
      return;
    }
    this.timer = setInterval(() => {
      void this.procesar();
    }, INTERVALO_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async procesar(): Promise<void> {
    if (this.procesando) return;
    this.procesando = true;
    try {
      const lote = await this.outbox.claimBatch(10);
      for (const mensaje of lote) {
        try {
          if (mensaje.eventType === 'PASSWORD_RESET_REQUESTED') {
            const expiresAt = typeof mensaje.payload.expira_en === 'string'
              ? Date.parse(mensaje.payload.expira_en) : Number.NaN;
            if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
              await this.outbox.markFailed(mensaje.id, 'Enlace vencido o sin caducidad válida.', 5);
              continue;
            }
          }
          await this.despachar(mensaje);
          await this.outbox.markSent(mensaje.id);
        } catch (error) {
          const detalle = mensaje.eventType === 'PASSWORD_RESET_REQUESTED'
            ? 'No se pudo enviar el enlace de contraseña; detalle sensible omitido.'
            : error instanceof Error ? error.message : String(error);
          this.logger.error(`Fallo al procesar outbox ${mensaje.id} (${mensaje.eventType}): ${detalle}`);
          await this.outbox.markFailed(mensaje.id, detalle, mensaje.attempts);
        }
      }
    } catch (error) {
      this.logger.error(
        `Fallo al reclamar lote de outbox: ${error instanceof Error ? error.message : String(error)}`,
      );
    } finally {
      this.procesando = false;
    }
  }

  private async resolverDestinatarioPaciente(
    patientId: string,
    alcanceRequerido: AlcanceRepresentacion,
    candidatoRepresentanteUserId?: string,
  ): Promise<string> {
    const idPaciente = typeof patientId === 'string' ? patientId.trim() : '';
    if (!idPaciente) {
      throw new Error('Identificador de paciente obligatorio para resolver destinatario autorizado.');
    }

    if (!this.pacientePort || !this.usuarioRepo) {
      throw new Error('Puertos de identidad no configurados para validar destinatario autorizado del paciente.');
    }

    // 1. Verificar existencia del paciente en registros autorizados y consultar su cuenta de usuario vinculada
    const paciente = await this.pacientePort.findById(idPaciente);
    if (!paciente) {
      throw new Error(
        `No se encontró dirección de correo autorizada para el paciente ${idPaciente}: paciente no registrado.`,
      );
    }

    if (paciente.userId) {
      const usuario = await this.usuarioRepo.findById(paciente.userId);
      if (
        usuario &&
        (!('estado' in usuario) || usuario.estado !== 'INACTIVO') &&
        usuario.email &&
        usuario.email.includes('@')
      ) {
        return usuario.email;
      }
    }

    // 2. Si el paciente no cuenta con usuario/correo registrado (menor de edad o sin acceso digital),
    // verificar si existe una representación legal ACTIVA, vigente y con el alcance requerido.
    if (this.representacionRepo) {
      const ahora = new Date();

      // Priorizar el candidato a representante únicamente si acredita vínculo ACTIVO, vigente y con alcance
      if (candidatoRepresentanteUserId) {
        const rep = await this.representacionRepo.findActive(idPaciente, candidatoRepresentanteUserId);
        if (rep && rep.estaVigente(ahora) && rep.cubreAlcance(alcanceRequerido)) {
          const usuarioRep = await this.usuarioRepo.findById(rep.representanteUsuarioId);
          if (
            usuarioRep &&
            (!('estado' in usuarioRep) || usuarioRep.estado !== 'INACTIVO') &&
            usuarioRep.email &&
            usuarioRep.email.includes('@')
          ) {
            return usuarioRep.email;
          }
        }
      }

      // Buscar entre las representaciones activas registradas para el paciente
      const listado = await this.representacionRepo.list({
        usuarioId: '',
        roles: ['ADMINISTRADOR'],
        pacienteId: idPaciente,
        estado: 'ACTIVA',
        page: 1,
        pageSize: 50,
      });

      for (const rep of listado.items) {
        if (rep.estaVigente(ahora) && rep.cubreAlcance(alcanceRequerido)) {
          const usuarioRep = await this.usuarioRepo.findById(rep.representanteUsuarioId);
          if (
            usuarioRep &&
            (!('estado' in usuarioRep) || usuarioRep.estado !== 'INACTIVO') &&
            usuarioRep.email &&
            usuarioRep.email.includes('@')
          ) {
            return usuarioRep.email;
          }
        }
      }
    }

    // NUNCA usar correos arbitrarios del payload ni enviar al personal de admisión u otros actores no autorizados
    throw new Error(
      `No se encontró dirección de correo autorizada para el paciente ${idPaciente} ni representantes legales vigentes con alcance ${alcanceRequerido}.`,
    );
  }

  private async resolverEmailAlertaSeguridad(payload: Record<string, unknown>): Promise<string> {
    const userId =
      typeof payload.usuario_id === 'string' && payload.usuario_id.trim() !== ''
        ? payload.usuario_id.trim()
        : typeof payload.userId === 'string' && payload.userId.trim() !== ''
          ? payload.userId.trim()
          : '';

    if (userId && this.usuarioRepo) {
      const usuario = await this.usuarioRepo.findById(userId);
      if (usuario?.email && usuario.email.includes('@')) {
        return usuario.email;
      }
    }

    if (typeof payload.email === 'string' && payload.email.includes('@')) {
      return payload.email;
    }

    throw new Error('No se encontró dirección de correo autorizada para la alerta de seguridad.');
  }

  async despachar(mensaje: OutboxMessage): Promise<void> {
    switch (mensaje.eventType) {
      case 'APPOINTMENT_CONFIRMED': {
        const payload = mensaje.payload as Record<string, string | undefined>;
        const email = await this.resolverDestinatarioPaciente(
          payload.patientId ?? '',
          'CITAS',
          payload.actorUserId,
        );
        const code = payload.appointmentCode ?? 'CIT-0000';
        const specialty = payload.specialtyName ?? 'Especialidad Médica';
        const doctor = payload.doctorName ?? 'Médico Especialista';
        const fechaHoraFormateada = formatearFechaHoraPerú(payload.dateTime ?? '');
        const consultorio = payload.consultorio ?? 'Consultorio del Hospital';

        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Confirmación de Cita Médica — Hospital Regional de Ayacucho',
          text: `Estimado(a) paciente,\n\nSu cita médica ha sido confirmada exitosamente. A continuación el detalle de su atención:\n\n- Código de Cita: ${code}\n- Especialidad: ${specialty}\n- Profesional Médico: ${doctor}\n- Fecha y Hora: ${fechaHoraFormateada}\n- Consultorio: ${consultorio}\n\nRecomendaciones:\n- Presentarse 15 minutos antes de la hora programada portando su documento de identidad.\n- Puede gestionar o cancelar su cita desde el portal oficial hasta 24 horas antes de la atención.\n\nAtentamente,\nOficina de Admisión y Citas\nHospital Regional de Ayacucho`,
        });
        return;
      }

      case 'APPOINTMENT_CANCELLED': {
        const payload = mensaje.payload as Record<string, string | undefined>;
        const email = await this.resolverDestinatarioPaciente(
          payload.patientId ?? '',
          'CITAS',
          payload.actorUserId,
        );
        const code = payload.appointmentCode ?? 'CIT-0000';
        const fechaHoraFormateada = formatearFechaHoraPerú(payload.dateTime ?? '');
        const reason = payload.cancellationReason ?? 'Cancelación solicitada por el usuario';
        const canceladoEnFormateado = formatearFechaHoraPerú(payload.cancelledAt ?? '');

        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Cancelación de Cita Médica — Hospital Regional de Ayacucho',
          text: `Estimado(a) paciente,\n\nLe informamos que su cita médica ${code} programada para la fecha ${fechaHoraFormateada} ha sido cancelada satisfactoriamente.\n\n- Motivo de cancelación: ${reason}\n- Fecha de cancelación: ${canceladoEnFormateado}\n\nSi requiere una nueva cita, puede programarla directamente a través de nuestro portal web oficial o en ventanillas de Admisión.\n\nAtentamente,\nOficina de Admisión y Citas\nHospital Regional de Ayacucho`,
        });
        return;
      }

      case 'PASSWORD_RESET_REQUESTED': {
        const email = typeof mensaje.payload.email === 'string' ? mensaje.payload.email : '';
        const token = typeof mensaje.payload.token === 'string' ? mensaje.payload.token : '';
        if (!email || !token) throw new Error('Payload de recuperación incompleto.');
        const enlace = new URL('/reset-password', this.config.get('WEB_PUBLIC_ORIGIN', { infer: true }) ?? 'http://localhost:5173');
        enlace.hash = new URLSearchParams({ token }).toString();
        const ttl = this.config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true }) ?? 30;
        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Establecer contraseña — Hospital Regional de Ayacucho',
          text: `Para establecer su contraseña, abra este enlace de un solo uso:\n${enlace.toString()}\nSu vigencia es de ${ttl} minutos desde la solicitud. Si ya venció, solicite un nuevo enlace desde el portal. No comparta este correo.`,
        });
        return;
      }

      case 'SECURITY_ALERT': {
        const email = await this.resolverEmailAlertaSeguridad(mensaje.payload);
        const detalle =
          typeof mensaje.payload.detalle === 'string'
            ? mensaje.payload.detalle
            : 'Se detectó un evento de seguridad.';
        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Alerta de seguridad — Hospital Regional de Ayacucho',
          text: detalle,
        });
        return;
      }

      case 'APPOINTMENT_CANCELLED_BY_HOSPITAL': {
        const payload = mensaje.payload as Record<string, string | undefined>;
        const email = await this.resolverDestinatarioPaciente(
          payload.patientId ?? '',
          'CITAS',
        );
        const code = payload.appointmentCode ?? 'CIT-0000';
        const specialty = payload.specialtyName ?? 'Especialidad Médica';
        const doctor = payload.doctorName ?? 'Médico Especialista';
        const date = payload.date ? formatearFechaHoraPerú(payload.date) : '';
        const reason = payload.reason ?? 'Fuerza mayor institucional';
        const notice =
          payload.notice ??
          'Puede reprogramar su cita desde el portal web o en ventanillas de Admisión sin penalización.';

        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Aviso Institucional: Cancelación de cita médica — Hospital Regional de Ayacucho',
          text: `Estimado(a) paciente,\n\nLe informamos que su cita ${code} para la especialidad de ${specialty} con ${doctor} programada para el día ${date} ha sido cancelada por razones de fuerza mayor institucional (${reason}).\n\n${notice}\n\nAtentamente,\nOficina de Admisión y Citas\nHospital Regional de Ayacucho`,
        });
        return;
      }

      case 'DIAGNOSTIC_RESULT_PUBLISHED': {
        const payload = mensaje.payload as Record<string, string | undefined>;
        const email = await this.resolverDestinatarioPaciente(
          payload.patientId ?? '',
          'RESULTADOS',
        );
        const service = payload.serviceType ?? 'DIAGNOSTICO';
        const exam = payload.examName ?? 'Examen Clínico';
        const doctor = payload.doctorName ?? 'Médico Validador';
        const cmp = payload.doctorCmp ?? '';

        // Importante: No incluir datos clínicos sensibles, patologías ni diagnósticos
        await this.transporter.sendMail({
          from: this.remitente,
          to: email,
          subject: 'Resultado de examen clínico disponible — Hospital Regional de Ayacucho',
          text: `Estimado(a) paciente,\n\nLe comunicamos que su resultado de ${exam} (${service}), validado por ${doctor} (${cmp}), se encuentra publicado y disponible en el portal oficial del Hospital Regional de Ayacucho.\n\nPuede acceder con sus credenciales al portal para consultar y descargar su informe oficial en formato PDF.\n\nAtentamente,\nDepartamento de Ayuda al Diagnóstico\nHospital Regional de Ayacucho`,
        });
        return;
      }

      default:
        throw new Error(`Tipo de evento outbox desconocido o sin manejador asignado: ${mensaje.eventType}`);
    }
  }
}
