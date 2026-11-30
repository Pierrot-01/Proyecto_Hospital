import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRightIcon,
  CalendarIcon,
  CalendarPlusIcon,
  CheckCircleIcon,
  ClipboardListIcon,
  FileTextIcon,
  FlaskIcon,
  ImageIcon,
  KeyIcon,
  LaptopIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UsersIcon,
} from '../../../shared/ui/icons';
import { useSession } from '../hooks/use-session';
import { HOSPITAL } from '../../../shared/config/hospital';

interface QuickAction {
  to: string;
  title: string;
  description: string;
  cta: string;
  icon: ReactNode;
}

const ETIQUETA_ROL: Record<string, string> = {
  PACIENTE: 'Paciente',
  REPRESENTANTE: 'Representante legal',
  AGENTE_ADMISION: 'Agente de admisión',
  LABORATORIO: 'Personal de laboratorio',
  IMAGENES: 'Personal de imágenes',
  MEDICO: 'Médico',
  VALIDADOR: 'Médico informante',
  ADMINISTRADOR: 'Administrador',
  AUDITOR: 'Auditor',
};

export function HomePage(): React.JSX.Element {
  const { data: usuario } = useSession();
  const roles = usuario?.roles ?? [];

  const acciones: QuickAction[] = [];

  if (roles.some((r) => r === 'PACIENTE' || r === 'REPRESENTANTE')) {
    acciones.push(
      {
        to: '/app/appointments/book',
        title: 'Reservar cita médica',
        description: 'Consulte especialidades, horarios disponibles y reserve su turno.',
        cta: 'Ver horarios',
        icon: <CalendarPlusIcon size={22} />,
      },
      {
        to: '/app/appointments',
        title: 'Mis citas programadas',
        description: 'Revise sus próximas consultas, descargue su boleta o gestione cambios.',
        cta: 'Ver mis citas',
        icon: <CalendarIcon size={22} />,
      },
      {
        to: '/app/results',
        title: 'Mis resultados clínicos',
        description: 'Visualice y descargue informes de laboratorio e imágenes validados.',
        cta: 'Consultar resultados',
        icon: <FileTextIcon size={22} />,
      },
    );
  }

  if (roles.includes('AGENTE_ADMISION')) {
    acciones.push(
      {
        to: '/app/admission/register',
        title: 'Registrar paciente',
        description: 'Cree la cuenta del paciente en ventanilla y entregue su Boleta de acceso.',
        cta: 'Registrar',
        icon: <UserCheckIcon size={22} />,
      },
      {
        to: '/app/admission/verifications',
        title: 'Verificar identidades',
        description: 'Revise las fotos del DNI enviadas por los pacientes y habilite sus resultados.',
        cta: 'Revisar solicitudes',
        icon: <ShieldCheckIcon size={22} />,
      },
    );
  }

  if (roles.includes('LABORATORIO')) {
    acciones.push({
      to: '/app/diagnostics/laboratory',
      title: 'Carga de laboratorio',
      description: 'Registre informes analíticos en PDF y atienda devoluciones médicas.',
      cta: 'Abrir módulo',
      icon: <FlaskIcon size={22} />,
    });
  }

  if (roles.includes('IMAGENES')) {
    acciones.push({
      to: '/app/diagnostics/imaging',
      title: 'Carga de imágenes diagnósticas',
      description: 'Suba informes radiológicos y placas clave para revisión facultativa.',
      cta: 'Abrir módulo',
      icon: <ImageIcon size={22} />,
    });
  }

  if (roles.some((r) => r === 'VALIDADOR' || r === 'MEDICO')) {
    acciones.push({
      to: '/app/diagnostics/validation',
      title: 'Bandeja de validación médica',
      description: 'Revise estudios pendientes, firme resultados o solicite correcciones.',
      cta: 'Ir a revisión',
      icon: <ShieldCheckIcon size={22} />,
    });
  }

  if (
    roles.some(
      (r) =>
        r === 'PACIENTE' ||
        r === 'REPRESENTANTE' ||
        r === 'AGENTE_ADMISION' ||
        r === 'ADMINISTRADOR',
    )
  ) {
    acciones.push({
      to: '/app/representations',
      title: 'Representaciones legales',
      description: roles.includes('AGENTE_ADMISION')
        ? 'Verifique constancias y gestione solicitudes de representación presencial.'
        : 'Consulte los vínculos autorizados para citas y resultados familiares.',
      cta: 'Gestionar vínculos',
      icon: <UserCheckIcon size={22} />,
    });
  }

  if (roles.includes('ADMINISTRADOR')) {
    acciones.push(
      {
        to: '/app/admin/users',
        title: 'Usuarios y roles',
        description: 'Cree cuentas, active accesos, asigne roles y revoque sesiones.',
        cta: 'Administrar cuentas',
        icon: <UsersIcon size={22} />,
      },
      {
        to: '/app/admin/schedules',
        title: 'Programación médica',
        description: 'Configure especialidades, médicos, turnos semanales y bloqueos.',
        cta: 'Gestionar agendas',
        icon: <CalendarIcon size={22} />,
      },
    );
  }

  if (roles.includes('AUDITOR')) {
    acciones.push({
      to: '/app/audit',
      title: 'Bitácora de auditoría',
      description: 'Consulte el registro inmutable de accesos y operaciones clínicas.',
      cta: 'Ver registros',
      icon: <ClipboardListIcon size={22} />,
    });
  }

  return (
    <div className="stack stack--lg">
      <header className="page-header" style={{ marginBottom: 0 }}>
        <div>
          <span className="page-header__eyebrow">{HOSPITAL.nombre}</span>
          <h1>Bienvenido{usuario !== undefined ? `, ${usuario.firstName}` : ''}</h1>
          <p className="page-header__desc">
            Seleccione la tarea que desea realizar hoy. Su menú lateral refleja los módulos
            habilitados para su perfil.
          </p>
        </div>
      </header>

      {usuario?.accessLevel === 'N1' ? (
        <div className="alert alert--info" role="status">
          <ShieldCheckIcon size={20} />
          <div>
            <strong>Su cuenta permite reservar citas.</strong> Para ver sus resultados clínicos, verifique su
            identidad. <Link to="/app/verification">Verificar ahora</Link>
          </div>
        </div>
      ) : null}

      {roles.some((r) => r === 'PACIENTE' || r === 'REPRESENTANTE') ? (
        <section className="info-banner" aria-labelledby="programacion-heading">
          <div>
            <h2 id="programacion-heading" className="info-banner__title">
              Programación de consultorios externos
            </h2>
            <p className="info-banner__text">
              Los horarios siguen la programación semanal que publica el hospital en gob.pe. Para
              consultas sobre citas llame al {HOSPITAL.telefonoCitas}.
            </p>
          </div>
          <Link to="/app/appointments/book" className="info-banner__cta">
            <CalendarPlusIcon size={16} />
            <span>Reservar cita</span>
          </Link>
        </section>
      ) : null}

      {acciones.length > 0 ? (
        <section aria-label="Accesos directos según su rol">
          <div className="action-grid">
            {acciones.map((accion) => (
              <article key={accion.to} className="action-tile">
                <span className="action-tile__icon" aria-hidden="true">
                  {accion.icon}
                </span>
                <div>
                  <h2 className="action-tile__title">{accion.title}</h2>
                  <p className="action-tile__desc">{accion.description}</p>
                </div>
                <div style={{ marginTop: 'auto' }}>
                  <Link to={accion.to} className="action-tile__cta">
                    <span>{accion.cta}</span>
                    <ArrowRightIcon size={15} />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <div className="split-view">
        {usuario !== undefined ? (
          <section className="card stack" aria-labelledby="datos-cuenta-heading">
            <div className="row row--between">
              <h2 id="datos-cuenta-heading" style={{ margin: 0 }}>
                Datos de la cuenta
              </h2>
              <span className="badge badge--success">
                <CheckCircleIcon size={14} />
                <span>{usuario.status}</span>
              </span>
            </div>
            <dl className="kv-list">
              <dt>Documento</dt>
              <dd className="mono">
                {usuario.documentType} {usuario.documentNumber}
              </dd>

              <dt>Titular</dt>
              <dd>
                {usuario.firstName} {usuario.lastName}
              </dd>

              <dt>Correo</dt>
              <dd>{usuario.email ?? 'No registrado'}</dd>

              <dt>Perfil</dt>
              <dd>
                <div className="row" style={{ gap: 'var(--space-1)' }}>
                  {usuario.roles.map((rol) => (
                    <span key={rol} className="badge badge--info">
                      {ETIQUETA_ROL[rol] ?? rol}
                    </span>
                  ))}
                </div>
              </dd>
            </dl>
          </section>
        ) : null}

        <section className="card stack" aria-labelledby="seguridad-cuenta-heading">
          <h2 id="seguridad-cuenta-heading" style={{ margin: 0 }}>
            Cuidado de su cuenta
          </h2>
          <ul
            className="small"
            style={{
              margin: 0,
              paddingLeft: '1.2rem',
              display: 'grid',
              gap: 'var(--space-2)',
              color: 'var(--color-text-secondary)',
            }}
          >
            <li>Cierre sesión al alejarse del equipo, especialmente en equipos compartidos.</li>
            <li>No comparta su contraseña ni la escriba en dispositivos públicos.</li>
            <li>Revise periódicamente sus dispositivos conectados en «Mis sesiones».</li>
          </ul>
          <div className="row" style={{ marginTop: 'auto' }}>
            <Link className="btn btn--secondary btn--sm" to="/app/sessions">
              <LaptopIcon size={15} />
              <span>Revisar mis sesiones</span>
            </Link>
            <Link className="btn btn--ghost btn--sm" to="/app/change-password">
              <KeyIcon size={15} />
              <span>Cambiar contraseña</span>
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
