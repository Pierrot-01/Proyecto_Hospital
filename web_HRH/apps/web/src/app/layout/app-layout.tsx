import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AsistenteWidget } from '../../features/asistente/components/asistente-widget';
import { useLogout } from '../../features/auth/hooks/use-logout';
import { useSession } from '../../features/auth/hooks/use-session';
import { Button } from '../../shared/ui/button';
import {
  CalendarIcon,
  CalendarPlusIcon,
  ClipboardListIcon,
  CloseIcon,
  FileTextIcon,
  FlaskIcon,
  HomeIcon,
  HospitalMarkIcon,
  ImageIcon,
  KeyIcon,
  LaptopIcon,
  LogOutIcon,
  MenuIcon,
  PlusIcon,
  ShieldCheckIcon,
  UserCheckIcon,
  UsersIcon,
} from '../../shared/ui/icons';
import { HOSPITAL } from '../../shared/config/hospital';

const enlaceClase = ({ isActive }: { isActive: boolean }): string =>
  isActive ? 'app-sidebar__link app-sidebar__link--active' : 'app-sidebar__link';

const ETIQUETA_ROL: Record<string, string> = {
  PACIENTE: 'Paciente',
  REPRESENTANTE: 'Representante',
  AGENTE_ADMISION: 'Admisión',
  LABORATORIO: 'Laboratorio',
  IMAGENES: 'Imágenes',
  MEDICO: 'Médico',
  VALIDADOR: 'Validador',
  ADMINISTRADOR: 'Administrador',
  AUDITOR: 'Auditor',
};

function iniciales(firstName: string, lastName: string): string {
  const a = firstName.trim().charAt(0).toUpperCase();
  const b = lastName.trim().charAt(0).toUpperCase();
  return `${a}${b}` || 'HM';
}

export function AppLayout(): React.JSX.Element {
  const { data: usuario } = useSession();
  const logout = useLogout();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const salir = (): void => {
    void navigate('/app', { replace: true });
    logout.mutate(undefined, {
      onSettled: () => {
        void navigate('/login', { replace: true, state: null });
      },
    });
  };

  const roles = usuario?.roles ?? [];
  const esPacienteORep = roles.some((r) => r === 'PACIENTE' || r === 'REPRESENTANTE');
  const esLaboratorio = roles.includes('LABORATORIO');
  const esImagenes = roles.includes('IMAGENES');
  const esValidador = roles.some((r) => r === 'VALIDADOR' || r === 'MEDICO');
  const puedeRepresentaciones = roles.some(
    (r) =>
      r === 'PACIENTE' ||
      r === 'REPRESENTANTE' ||
      r === 'AGENTE_ADMISION' ||
      r === 'ADMINISTRADOR',
  );
  const esAdmin = roles.includes('ADMINISTRADOR');
  const esAuditor = roles.includes('AUDITOR');
  const esAgente = roles.includes('AGENTE_ADMISION');
  // Spec 008: cuentas web sin verificar (N1) ven el acceso a «Verificar identidad».
  const sinVerificar = esPacienteORep && usuario?.accessLevel === 'N1';
  const tieneClinico = esLaboratorio || esImagenes || esValidador;
  const tieneGestion = esAdmin || esAuditor;

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <header className="app-topbar">
        <div className="app-topbar__brand">
          <span className="app-sidebar__mark" aria-hidden="true">
            <HospitalMarkIcon size={18} />
          </span>
          <span className="app-topbar__title">{HOSPITAL.nombre}</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="app-topbar__menu-btn"
          aria-expanded={drawerOpen}
          aria-controls="app-sidebar"
          aria-label={drawerOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
          onClick={() => setDrawerOpen((prev) => !prev)}
        >
          {drawerOpen ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
          <span>Menú</span>
        </Button>
      </header>

      {drawerOpen ? (
        <div
          className="app-drawer-backdrop"
          aria-hidden="true"
          onClick={() => setDrawerOpen(false)}
        />
      ) : null}

      <aside
        id="app-sidebar"
        className={`app-sidebar${drawerOpen ? ' app-sidebar--open' : ''}`}
      >
        <div className="app-sidebar__brand">
          <span className="app-sidebar__mark" aria-hidden="true">
            <HospitalMarkIcon size={20} />
          </span>
          <div>
            <p className="app-sidebar__title">{HOSPITAL.nombreCorto}</p>
            <p className="app-sidebar__subtitle">
              de {HOSPITAL.region} · {HOSPITAL.ciudad}
            </p>
          </div>
          <button
            type="button"
            className="app-drawer-close"
            aria-label="Cerrar menú"
            onClick={() => setDrawerOpen(false)}
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <nav aria-label="Navegación principal" className="app-sidebar__nav">
          <div className="app-sidebar__group">
            <span className="app-sidebar__group-label">Principal</span>
            <NavLink to="/app" end className={enlaceClase}>
              <HomeIcon size={18} />
              <span>Inicio</span>
            </NavLink>
            {esPacienteORep ? (
              <>
                <NavLink to="/app/appointments/book" className={enlaceClase}>
                  <CalendarPlusIcon size={18} />
                  <span>Reservar cita</span>
                </NavLink>
                <NavLink to="/app/appointments" end className={enlaceClase}>
                  <CalendarIcon size={18} />
                  <span>Mis citas</span>
                </NavLink>
                <NavLink to="/app/results" className={enlaceClase}>
                  <FileTextIcon size={18} />
                  <span>Mis resultados</span>
                </NavLink>
                {sinVerificar ? (
                  <NavLink to="/app/verification" className={enlaceClase}>
                    <ShieldCheckIcon size={18} />
                    <span>Verificar identidad</span>
                  </NavLink>
                ) : null}
              </>
            ) : null}
            {puedeRepresentaciones ? (
              <NavLink to="/app/representations" className={enlaceClase}>
                <UserCheckIcon size={18} />
                <span>Representaciones</span>
              </NavLink>
            ) : null}
          </div>

          {tieneClinico ? (
            <div className="app-sidebar__group">
              <span className="app-sidebar__group-label">Área clínica</span>
              {esLaboratorio ? (
                <NavLink to="/app/diagnostics/laboratory" className={enlaceClase}>
                  <FlaskIcon size={18} />
                  <span>Carga de laboratorio</span>
                </NavLink>
              ) : null}
              {esImagenes ? (
                <NavLink to="/app/diagnostics/imaging" className={enlaceClase}>
                  <ImageIcon size={18} />
                  <span>Carga de imágenes</span>
                </NavLink>
              ) : null}
              {esValidador ? (
                <NavLink to="/app/diagnostics/validation" className={enlaceClase}>
                  <ShieldCheckIcon size={18} />
                  <span>Validación médica</span>
                </NavLink>
              ) : null}
              {esValidador ? (
                <NavLink to="/app/doctor/agenda" className={enlaceClase}>
                  <CalendarIcon size={18} />
                  <span>Mi agenda</span>
                </NavLink>
              ) : null}
            </div>
          ) : null}

          {esAgente ? (
            <div className="app-sidebar__group">
              <span className="app-sidebar__group-label">Admisión</span>
              <NavLink to="/app/admission/register" className={enlaceClase}>
                <PlusIcon size={18} />
                <span>Registrar paciente</span>
              </NavLink>
              <NavLink to="/app/admission/verifications" className={enlaceClase}>
                <ShieldCheckIcon size={18} />
                <span>Verificar identidades</span>
              </NavLink>
            </div>
          ) : null}

          {tieneGestion ? (
            <div className="app-sidebar__group">
              <span className="app-sidebar__group-label">Gestión hospitalaria</span>
              {esAdmin ? (
                <>
                  <NavLink to="/app/admin/users" className={enlaceClase}>
                    <UsersIcon size={18} />
                    <span>Usuarios y roles</span>
                  </NavLink>
                  <NavLink to="/app/admin/schedules" className={enlaceClase}>
                    <CalendarIcon size={18} />
                    <span>Programación médica</span>
                  </NavLink>
                </>
              ) : null}
              {esAuditor ? (
                <NavLink to="/app/audit" className={enlaceClase}>
                  <ClipboardListIcon size={18} />
                  <span>Auditoría</span>
                </NavLink>
              ) : null}
            </div>
          ) : null}

          <div className="app-sidebar__group">
            <span className="app-sidebar__group-label">Mi cuenta</span>
            <NavLink to="/app/sessions" className={enlaceClase}>
              <LaptopIcon size={18} />
              <span>Mis sesiones</span>
            </NavLink>
            <NavLink to="/app/change-password" className={enlaceClase}>
              <KeyIcon size={18} />
              <span>Cambiar contraseña</span>
            </NavLink>
          </div>
        </nav>

        <div className="app-sidebar__footer">
          {usuario !== undefined ? (
            <div className="app-sidebar__user">
              <span className="app-sidebar__avatar" aria-hidden="true">
                {iniciales(usuario.firstName, usuario.lastName)}
              </span>
              <div className="app-sidebar__user-meta">
                <p className="app-sidebar__user-name">
                  {usuario.firstName} {usuario.lastName}
                </p>
                <p className="app-sidebar__user-role">
                  {usuario.roles.map((r) => ETIQUETA_ROL[r] ?? r).join(' · ')}
                </p>
              </div>
            </div>
          ) : null}
          <Button
            variant="secondary"
            size="sm"
            className="app-sidebar__logout"
            onClick={salir}
            loading={logout.isPending}
          >
            <LogOutIcon size={16} />
            <span>Salir</span>
          </Button>
        </div>
      </aside>

      <main id="main-content" className="app-content" tabIndex={-1}>
        <motion.div
          key={location.pathname}
          className="app-content__inner"
          initial={{ y: 4 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.14, ease: 'easeOut' }}
        >
          <Outlet />
        </motion.div>
      </main>
      {/* Asistente informativo solo para pacientes y representantes */}
      {esPacienteORep ? <AsistenteWidget enPortal /> : null}
    </div>
  );
}
