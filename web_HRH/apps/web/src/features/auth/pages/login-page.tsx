import { motion } from 'motion/react';
import { Link, Navigate } from 'react-router-dom';
import { HOSPITAL } from '../../../shared/config/hospital';
import { CheckIcon, HospitalMarkIcon } from '../../../shared/ui/icons';
import { useCsrf } from '../hooks/use-csrf';
import { useSession } from '../hooks/use-session';
import { LoginForm } from '../components/login-form';

const BENEFICIOS = [
  'Citas por especialidad según la programación oficial de consultorios externos.',
  'Resultados de laboratorio e imágenes validados por un médico.',
  'Datos personales protegidos según la Ley N.° 29733.',
];

export function LoginPage(): React.JSX.Element {
  // Mantiene un token CSRF en memoria antes del primer envío.
  useCsrf();
  // Con una sesión vigente (por ejemplo, al volver desde la página de inicio) no se pide
  // ingresar de nuevo: se lleva al usuario directo a su portal.
  const sesion = useSession();
  if (sesion.data !== undefined && !sesion.isError) {
    return <Navigate to="/app" replace />;
  }

  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <div className="auth-hero__brand">
          <span className="auth-hero__badge" aria-hidden="true">
            <HospitalMarkIcon size={22} />
          </span>
          <div>
            <div className="auth-hero__org">{HOSPITAL.nombre}</div>
            <div className="auth-hero__sub">
              {HOSPITAL.eponimo} · {HOSPITAL.ciudad}
            </div>
          </div>
        </div>

        <div className="auth-hero__body">
          <span className="auth-hero__tag">
            Portal del paciente y del personal · Categoría {HOSPITAL.categoria}
          </span>
          <h1>Su atención en el {HOSPITAL.nombreCorto}, en un solo lugar</h1>
          <p className="auth-hero__lead">
            Reserve citas en consultorios externos, consulte resultados validados por especialistas y
            gestione su cuenta de forma segura.
          </p>
          <ul className="auth-hero__list">
            {BENEFICIOS.map((texto) => (
              <li key={texto}>
                <span className="auth-hero__check" aria-hidden="true">
                  <CheckIcon size={14} />
                </span>
                <span>{texto}</span>
              </li>
            ))}
          </ul>
        </div>

        <Link to="/" className="auth-hero__back">
          ← Conocer el hospital, sus servicios y las normas del portal
        </Link>

        <p className="auth-hero__footer">
          <strong>Citas de consultorios externos: {HOSPITAL.telefonoCitas}</strong>
          <br />
          {HOSPITAL.ciudad}, {HOSPITAL.region} · Perú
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
