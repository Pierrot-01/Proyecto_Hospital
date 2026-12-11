import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HOSPITAL } from '../../../shared/config/hospital';
import {
  ActivityIcon,
  ArrowRightIcon,
  BedIcon,
  CalendarPlusIcon,
  CheckIcon,
  CloseIcon,
  DropletIcon,
  ExternalLinkIcon,
  FileTextIcon,
  HeartPulseIcon,
  HospitalMarkIcon,
  LockIcon,
  MailIcon,
  MapPinIcon,
  MenuIcon,
  PhoneIcon,
  ShieldCheckIcon,
  UserCheckIcon,
} from '../../../shared/ui/icons';
import {
  CIFRAS,
  DERECHOS,
  ESPECIALIDADES,
  HISTORIA,
  IDENTIDAD,
  NORMAS_PORTAL,
  PASOS_PORTAL,
  PERFILES,
  RECOMENDACIONES,
  VALORES,
} from '../content';
import '../landing.css';
import { AsistenteWidget } from '../../asistente/components/asistente-widget';

const SECCIONES = [
  { id: 'hospital', etiqueta: 'El hospital' },
  { id: 'historia', etiqueta: 'Historia' },
  { id: 'servicios', etiqueta: 'Servicios' },
  { id: 'portal', etiqueta: 'Cómo usar el portal' },
  { id: 'normas', etiqueta: 'Normas' },
  { id: 'contacto', etiqueta: 'Contacto' },
];

const ICONOS_PASOS = [LockIcon, CalendarPlusIcon, FileTextIcon, UserCheckIcon];

const SERVICIOS_APOYO = [
  { titulo: 'Emergencia', texto: 'Atención las 24 horas', Icono: HeartPulseIcon },
  { titulo: 'Hospitalización', texto: '200 camas hospitalarias', Icono: BedIcon },
  { titulo: 'Cuidados intensivos', texto: 'Adultos, quemados y niños', Icono: ActivityIcon },
  { titulo: 'Hemodiálisis', texto: '8 equipos, tres turnos', Icono: DropletIcon },
];

export function LandingPage(): React.JSX.Element {
  const [menuAbierto, setMenuAbierto] = useState(false);

  return (
    <div className="landing">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>

      <header className="lp-nav">
        <div className="lp-container lp-nav__inner">
          <a className="lp-brand" href="#inicio" aria-label={`${HOSPITAL.nombre}, inicio`}>
            <span className="lp-brand__mark" aria-hidden="true">
              <HospitalMarkIcon size={20} />
            </span>
            <span>
              <span className="lp-brand__name">{HOSPITAL.nombre}</span>
              <span className="lp-brand__sub">
                {HOSPITAL.eponimo} · {HOSPITAL.ciudad}
              </span>
            </span>
          </a>

          <button
            type="button"
            className="lp-nav__toggle"
            aria-expanded={menuAbierto}
            aria-controls="lp-menu"
            aria-label={menuAbierto ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setMenuAbierto((v) => !v)}
          >
            {menuAbierto ? <CloseIcon size={20} /> : <MenuIcon size={20} />}
            <span aria-hidden="true">Menú</span>
          </button>

          <nav
            id="lp-menu"
            className={menuAbierto ? 'lp-nav__menu lp-nav__menu--open' : 'lp-nav__menu'}
            aria-label="Secciones de la presentación"
          >
            {SECCIONES.map((s) => (
              <a key={s.id} href={`#${s.id}`} onClick={() => setMenuAbierto(false)}>
                {s.etiqueta}
              </a>
            ))}
            <Link to="/login" className="lp-btn lp-btn--primary">
              Ingresar al portal
            </Link>
          </nav>
        </div>
      </header>

      <main id="contenido">
        {/* ------------------------------------------------------------ Hero */}
        <section id="inicio" className="lp-hero" aria-labelledby="hero-titulo">
          <img
            className="lp-hero__img"
            src="/img/hra/fachada-letrero.jpg"
            alt="Fachada de la sede del Hospital Regional de Ayacucho con su letrero institucional."
            fetchPriority="high"
          />
          <div className="lp-container lp-hero__content">
            <span className="lp-pill">
              Hospital de categoría {HOSPITAL.categoria} · Al servicio de Ayacucho desde 1964
            </span>
            <h1 id="hero-titulo">Salud especializada para toda la región de Ayacucho</h1>
            <p className="lp-hero__lead">
              Conozca el Hospital Regional {HOSPITAL.eponimo}, sus servicios y las normas del portal
              antes de reservar su cita o consultar sus resultados.
            </p>
            <div className="lp-hero__actions">
              <Link to="/login" className="lp-btn lp-btn--light">
                Ingresar al portal
                <ArrowRightIcon size={16} />
              </Link>
              <a href="#hospital" className="lp-btn lp-btn--ghost">
                Conocer el hospital
              </a>
            </div>
          </div>
        </section>

        <aside className="lp-strip" aria-label="Teléfonos de atención">
          <div className="lp-container lp-strip__inner">
            <div className="lp-strip__item lp-strip__item--alert">
              <span>Emergencias SAMU</span>
              <a href={`tel:${HOSPITAL.samu}`}>
                {HOSPITAL.samu} · {HOSPITAL.telefonoSamu}
              </a>
            </div>
            <div className="lp-strip__item">
              <span>Citas de consultorios externos</span>
              <a href={`tel:${HOSPITAL.telefonoCitas}`}>{HOSPITAL.telefonoCitas}</a>
            </div>
            <div className="lp-strip__item">
              <span>Central telefónica</span>
              <a href={`tel:${HOSPITAL.telefonoCentral}`}>{HOSPITAL.telefonoCentral}</a>
            </div>
            <div className="lp-strip__item">
              <span>Salud mental</span>
              <a href={`tel:${HOSPITAL.telefonoSaludMental}`}>{HOSPITAL.telefonoSaludMental}</a>
            </div>
          </div>
        </aside>

        {/* ------------------------------------------------------- Hospital */}
        <section id="hospital" className="lp-section lp-section--white" aria-labelledby="hospital-titulo">
          <div className="lp-container">
            <header className="lp-head">
              <span className="lp-eyebrow">El hospital</span>
              <h2 id="hospital-titulo">El establecimiento de mayor complejidad de Ayacucho</h2>
              <p>
                Es centro de referencia para patologías complejas de provincias y distritos de
                Ayacucho, Huancavelica, Cusco y Apurímac. Atiende hospitalización, consultorios
                externos, emergencias, servicios centrales y estrategias de salud pública.
              </p>
            </header>

            <ul className="lp-stats" aria-label="Capacidad de la sede inaugurada en 2019">
              {CIFRAS.map((c) => (
                <li key={c.etiqueta} className="lp-stat">
                  <span className="lp-stat__value">{c.valor}</span>
                  <span className="lp-stat__label">{c.etiqueta}</span>
                </li>
              ))}
            </ul>
            <p className="lp-source">
              Capacidad de la sede según el Ministerio de Salud, nota de prensa del 5 de agosto de
              2019.
            </p>

            <div className="lp-identity">
              {IDENTIDAD.map((i) => (
                <article key={i.titulo} className="lp-card">
                  <h3>{i.titulo}</h3>
                  <p>{i.texto}</p>
                </article>
              ))}
              <article className="lp-card">
                <h3>Valores</h3>
                <dl className="lp-values">
                  {VALORES.map((v) => (
                    <div key={v.nombre}>
                      <dt>{v.nombre}</dt>
                      <dd>{v.texto}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            </div>
          </div>
        </section>

        {/* -------------------------------------------------------- Historia */}
        <section id="historia" className="lp-section" aria-labelledby="historia-titulo">
          <div className="lp-container">
            <header className="lp-head">
              <span className="lp-eyebrow">Nuestra historia</span>
              <h2 id="historia-titulo">Más de seis décadas cuidando a Ayacucho</h2>
              <p>
                Cuando abrió, Ayacucho tenía unos veinte mil habitantes y el hospital empezó con tres
                médicos y poco más de cinco enfermeras. Hoy atiende a una población que supera el
                medio millón de personas.
              </p>
            </header>

            <div className="lp-history">
              <figure className="lp-history__photo">
                <img
                  src="/img/hra/fachada-sede-2019.jpg"
                  alt="Edificio principal de la sede del hospital inaugurada en 2019, con jardines y explanada."
                  loading="lazy"
                />
                <figcaption>Sede actual del hospital, en funcionamiento desde 2019.</figcaption>
              </figure>

              <ol className="lp-timeline">
                {HISTORIA.map((h) => (
                  <li key={h.anio} className="lp-timeline__item">
                    <span className="lp-timeline__year">{h.anio}</span>
                    <div>
                      <h3>{h.titulo}</h3>
                      <p>{h.detalle}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------------- Servicios */}
        <section id="servicios" className="lp-section lp-section--white" aria-labelledby="servicios-titulo">
          <div className="lp-container">
            <header className="lp-head">
              <span className="lp-eyebrow">Servicios</span>
              <h2 id="servicios-titulo">Atención general y especializada</h2>
              <p>
                Emergencias, hospitalización y consultorios externos, con salas de operaciones y
                cuidados intensivos con equipos de alta tecnología.
              </p>
            </header>

            <div className="lp-services">
              <article className="lp-service">
                <img
                  src="/img/hra/oftalmologia.jpg"
                  alt="Niña en una evaluación oftalmológica con lámpara de hendidura en un consultorio del hospital."
                  loading="lazy"
                />
                <div className="lp-service__body">
                  <h3>Consultorios externos</h3>
                  <p>
                    Más de 30 especialidades con programación semanal publicada en gob.pe. Algunas de
                    ellas:
                  </p>
                  <ul className="lp-tags" aria-label="Especialidades de consulta externa">
                    {ESPECIALIDADES.map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                  <a className="lp-link" href={HOSPITAL.enlaces.programacion} target="_blank" rel="noreferrer">
                    Ver programación oficial de consultorios
                    <ExternalLinkIcon size={14} />
                  </a>
                </div>
              </article>

              <article className="lp-service">
                <img
                  src="/img/hra/centro-quirurgico.jpg"
                  alt="Equipo quirúrgico del hospital durante una intervención en sala de operaciones."
                  loading="lazy"
                />
                <div className="lp-service__body">
                  <h3>Centro quirúrgico</h3>
                  <p>
                    Salas de operaciones para cirugía especializada, incluida una para emergencias,
                    con salas de recuperación y de parto.
                  </p>
                </div>
              </article>
            </div>

            <ul className="lp-support">
              {SERVICIOS_APOYO.map(({ titulo, texto, Icono }) => (
                <li key={titulo} className="lp-support__item">
                  <span className="lp-support__icon" aria-hidden="true">
                    <Icono size={20} />
                  </span>
                  <span>
                    <strong>{titulo}</strong>
                    <span>{texto}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ---------------------------------------------------------- Portal */}
        <section id="portal" className="lp-section lp-section--tint" aria-labelledby="portal-titulo">
          <div className="lp-container">
            <header className="lp-head">
              <span className="lp-eyebrow">Guía del portal</span>
              <h2 id="portal-titulo">¿Qué puede hacer en el portal?</h2>
              <p>
                Su cuenta está vinculada a su documento de identidad. Estos son los pasos para
                aprovecharla.
              </p>
            </header>

            <ol className="lp-steps">
              {PASOS_PORTAL.map((p, i) => {
                const Icono = ICONOS_PASOS[i] ?? CheckIcon;
                return (
                  <li key={p.titulo} className="lp-step">
                    <span className="lp-step__num" aria-hidden="true">
                      {i + 1}
                    </span>
                    <span className="lp-step__icon" aria-hidden="true">
                      <Icono size={22} />
                    </span>
                    <h3>{p.titulo}</h3>
                    <p>{p.texto}</p>
                  </li>
                );
              })}
            </ol>

            <div className="lp-profiles">
              <h3>Cada perfil ve solo lo que necesita</h3>
              <ul>
                {PERFILES.map((p) => (
                  <li key={p.rol}>
                    <strong>{p.rol}</strong>
                    <span>{p.texto}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lp-cta">
              <div>
                <h3>¿Aún no tiene cuenta?</h3>
                <p>
                  Créela en línea en un minuto para reservar citas, o solicítela en Admisión con su
                  DNI y reciba su Boleta de acceso.
                </p>
              </div>
              <div className="lp-cta__acciones">
                <Link to="/register" className="lp-btn lp-btn--primary">
                  Crear cuenta
                  <ArrowRightIcon size={16} />
                </Link>
                <Link to="/login" className="lp-btn lp-btn--ghost">
                  Ya tengo cuenta
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ---------------------------------------------------------- Normas */}
        <section id="normas" className="lp-section lp-section--white" aria-labelledby="normas-titulo">
          <div className="lp-container">
            <header className="lp-head">
              <span className="lp-eyebrow">Normas y derechos</span>
              <h2 id="normas-titulo">Reglas para un uso seguro y responsable</h2>
            </header>

            <div className="lp-rules">
              <article className="lp-rules__col">
                <h3>
                  <ShieldCheckIcon size={20} /> Normas del portal
                </h3>
                <ul className="lp-checklist">
                  {NORMAS_PORTAL.map((n) => (
                    <li key={n}>
                      <CheckIcon size={16} />
                      <span>{n}</span>
                    </li>
                  ))}
                </ul>
              </article>
              <article className="lp-rules__col lp-rules__col--tint">
                <h3>
                  <UserCheckIcon size={20} /> Sus derechos como usuario
                </h3>
                <p className="lp-rules__note">Ley N.° 29414, derechos de las personas usuarias de los servicios de salud.</p>
                <ul className="lp-checklist">
                  {DERECHOS.map((d) => (
                    <li key={d}>
                      <CheckIcon size={16} />
                      <span>{d}</span>
                    </li>
                  ))}
                </ul>
              </article>
              <article className="lp-rules__col">
                <h3>
                  <CalendarPlusIcon size={20} /> Antes de su cita
                </h3>
                <ul className="lp-checklist">
                  {RECOMENDACIONES.map((r) => (
                    <li key={r}>
                      <CheckIcon size={16} />
                      <span>{r}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </div>
          </div>
        </section>
      </main>

      {/* ------------------------------------------------------------ Footer */}
      <footer id="contacto" className="lp-footer" aria-labelledby="contacto-titulo">
        <div className="lp-container">
          <div className="lp-footer__grid">
            <div className="lp-footer__brand">
              <h2 id="contacto-titulo">{HOSPITAL.nombre}</h2>
              <p>{HOSPITAL.eponimo}</p>
              <p className="lp-footer__line">
                <MapPinIcon size={16} />
                <span>{HOSPITAL.direccion}</span>
              </p>
              <p className="lp-footer__line">
                <MailIcon size={16} />
                <a href={`mailto:${HOSPITAL.correo}`}>{HOSPITAL.correo}</a>
              </p>
            </div>
            <div>
              <h3>Teléfonos</h3>
              <ul>
                <li className="lp-footer__line">
                  <PhoneIcon size={14} /> Central: {HOSPITAL.telefonoCentral}
                </li>
                <li className="lp-footer__line">
                  <PhoneIcon size={14} /> Citas: {HOSPITAL.telefonoCitas}
                </li>
                <li className="lp-footer__line">
                  <PhoneIcon size={14} /> Salud mental: {HOSPITAL.telefonoSaludMental}
                </li>
                <li className="lp-footer__line">
                  <PhoneIcon size={14} /> SAMU: {HOSPITAL.samu} · {HOSPITAL.telefonoSamu}
                </li>
              </ul>
            </div>
            <div>
              <h3>Portal</h3>
              <ul>
                <li>
                  <Link to="/login">Ingresar al portal</Link>
                </li>
                <li>
                  <Link to="/forgot-password">Recuperar contraseña</Link>
                </li>
                <li>
                  <a href="#portal">Cómo usar el portal</a>
                </li>
                <li>
                  <a href="#normas">Normas del portal</a>
                </li>
              </ul>
            </div>
            <div>
              <h3>Enlaces oficiales</h3>
              <ul>
                <li>
                  <a href={HOSPITAL.enlaces.gobPe} target="_blank" rel="noreferrer">
                    Hospital en gob.pe
                  </a>
                </li>
                <li>
                  <a href={HOSPITAL.enlaces.programacion} target="_blank" rel="noreferrer">
                    Programación de consultorios
                  </a>
                </li>
                <li>
                  <a href={HOSPITAL.enlaces.contacto} target="_blank" rel="noreferrer">
                    Contacto y emergencias
                  </a>
                </li>
                <li>
                  <a href={HOSPITAL.enlaces.transparencia} target="_blank" rel="noreferrer">
                    Portal de transparencia
                  </a>
                </li>
              </ul>
            </div>
          </div>
          <p className="lp-footer__legal">
            © {new Date().getFullYear()} {HOSPITAL.nombre} · Portal académico de citas y resultados
            clínicos. Fotografías: {HOSPITAL.nombre} y Ministerio de Salud, publicadas en gob.pe.
          </p>
        </div>
      </footer>
      <AsistenteWidget />
    </div>
  );
}
