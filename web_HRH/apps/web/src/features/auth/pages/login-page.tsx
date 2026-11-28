import { motion } from 'motion/react';
import { CheckIcon, HospitalMarkIcon } from '../../../shared/ui/icons';
import { useCsrf } from '../hooks/use-csrf';
import { LoginForm } from '../components/login-form';

export function LoginPage(): React.JSX.Element {
  // Mantiene un token CSRF en memoria antes del primer envío.
  useCsrf();

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="auth-hero__brand">
          <span className="auth-hero__badge" aria-hidden="true">
            <HospitalMarkIcon size={22} />
          </span>
          <div>
            <div className="auth-hero__org">Hospital Regional Docente de Las Mercedes</div>
            <div className="auth-hero__sub">Portal institucional de atención y gestión clínica</div>
          </div>
        </div>

        <div className="auth-hero__body">
          <h1>Atención organizada y acceso seguro a su información</h1>
          <p className="auth-hero__lead">
            Reserve citas médicas, consulte resultados validados por especialistas y gestione sus
            servicios hospitalarios desde un solo lugar.
          </p>
          <ul className="auth-hero__list">
            <li>
              <span className="auth-hero__check" aria-hidden="true">
                <CheckIcon size={14} />
              </span>
              <span>Reserva de citas por especialidad con confirmación inmediata.</span>
            </li>
            <li>
              <span className="auth-hero__check" aria-hidden="true">
                <CheckIcon size={14} />
              </span>
              <span>Consulta y descarga segura de exámenes de laboratorio e imágenes.</span>
            </li>
            <li>
              <span className="auth-hero__check" aria-hidden="true">
                <CheckIcon size={14} />
              </span>
              <span>Protección de datos personales y confidencialidad clínica garantizada.</span>
            </li>
          </ul>
        </div>

        <p className="auth-hero__footer">
          Hospital Regional Docente de Las Mercedes · Chiclayo. Todo acceso queda protegido bajo la
          Ley N° 29733.
        </p>
      </aside>

      <main className="auth-main">
        <motion.section
          className="auth-card"
          aria-labelledby="login-titulo"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
        >
          <div className="auth-card__header">
            <h2 id="login-titulo" style={{ marginBottom: 'var(--space-1)' }}>
              Iniciar sesión
            </h2>
            <p id="login-descripcion" className="auth-card__hint">
              Ingrese con el documento de identidad registrado en el hospital.
            </p>
          </div>
          <LoginForm />
        </motion.section>
      </main>
    </div>
  );
}
