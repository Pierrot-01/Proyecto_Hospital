import { useEffect, useRef, useState } from "react"
import "./PublicHome.css"

export default function PublicHome({ onLogin }: { onLogin: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const [parallaxEnabled, setParallaxEnabled] = useState(
    () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  )

  useEffect(() => {
    const container = root.current
    if (!container) return
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)")
    const desktop = window.matchMedia("(min-width: 1024px)")
    const sections = container.querySelectorAll<HTMLElement>(".reveal-on-scroll")
    const photo = container.querySelector<HTMLElement>("#hero-parallax-card")
    let frame = 0
    const observer = "IntersectionObserver" in window
      ? new IntersectionObserver((entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-revealed")
              observer?.unobserve(entry.target)
            }
          })
        }, { threshold: 0.08 })
      : null

    function updateMotion() {
      container!.classList.toggle("motion-enabled", !reduced.matches)
      if (reduced.matches || !observer) {
        sections.forEach((section) => section.classList.add("is-revealed"))
      } else {
        sections.forEach((section) => observer.observe(section))
      }
      if (photo && (reduced.matches || !desktop.matches || !parallaxEnabled)) {
        photo.style.transform = ""
      }
      if (reduced.matches) setParallaxEnabled(false)
    }

    function scrollPhoto() {
      if (!photo || reduced.matches || !desktop.matches || !parallaxEnabled || frame) return
      frame = requestAnimationFrame(() => {
        photo.style.transform = `translateY(${Math.min(window.scrollY * 0.04, 16)}px)`
        frame = 0
      })
    }

    updateMotion()
    scrollPhoto()
    reduced.addEventListener("change", updateMotion)
    desktop.addEventListener("change", updateMotion)
    window.addEventListener("scroll", scrollPhoto, { passive: true })
    return () => {
      observer?.disconnect()
      cancelAnimationFrame(frame)
      reduced.removeEventListener("change", updateMotion)
      desktop.removeEventListener("change", updateMotion)
      window.removeEventListener("scroll", scrollPhoto)
    }
  }, [parallaxEnabled])

  return (
    <div ref={root} className="public-home">

<header className="sticky top-0 z-50 w-full bg-white border-b border-[#E2E8F0] shadow-sm">
<div className="max-w-7xl mx-auto px-6 h-[88px] flex items-center justify-between">
<div className="flex items-center gap-4" data-purpose="header-brand">
<div className="w-12 h-12 rounded-lg border border-slate-300 bg-[#F8FAFC] flex flex-col items-center justify-center text-[#0A4D68]" title="Logotipo oficial pendiente">
<span className="text-[10px] font-bold tracking-wider uppercase leading-none text-slate-500">LOGO</span>
</div>
<div className="flex flex-col justify-center">
<span className="text-xs font-semibold text-[#64748B] tracking-wider uppercase leading-tight">Gobierno Regional de Lambayeque</span>
<span className="text-lg font-bold text-[#0F172A] leading-snug">Hospital Regional Docente de Las Mercedes</span>
<span className="text-xs font-medium text-[#64748B] leading-none mt-0.5">Chiclayo, Perú</span>
</div>
</div>
<div className="flex items-center gap-8" data-purpose="header-navigation">
<nav aria-label="Navegación principal" className="hidden md:flex items-center gap-8">
<a className="text-[15px] font-medium text-[#0F172A] nav-link-subtle rounded px-1 py-1" href="#inicio">Inicio</a>
<a className="text-[15px] font-medium text-[#0F172A] nav-link-subtle rounded px-1 py-1" href="#trayectoria">Trayectoria</a>
<a className="text-[15px] font-medium text-[#0F172A] nav-link-subtle rounded px-1 py-1" href="#servicios">Servicios</a>
</nav>
<a className="h-12 px-6 flex items-center justify-center bg-[#0A4D68] hover:bg-[#083C52] text-white font-semibold text-[15px] rounded-lg shadow-sm btn-smooth focus:outline-none focus:ring-2 focus:ring-[#088395] focus:ring-offset-2" href="#p01" onClick={(event) => { event.preventDefault(); onLogin() }}>
          Iniciar sesión
        </a>
</div>
</div>
</header>
<main className="flex-grow">
<section className="py-16 md:py-24 bg-white border-b border-[#E2E8F0] relative overflow-hidden" id="inicio">
<div aria-hidden="true" className="absolute inset-y-0 right-0 w-full lg:w-1/2 overflow-hidden pointer-events-none z-0">
<div className="absolute -top-12 -right-12 w-[480px] h-[480px] ambient-shape-1"></div>
<div className="absolute bottom-0 right-16 w-[420px] h-[400px] ambient-shape-2"></div>
</div>
<div className="max-w-7xl mx-auto px-6 relative z-10">
<div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
<div className="lg:col-span-7 flex flex-col items-start pr-0 lg:pr-4" data-purpose="hero-text">
<div className="hero-load-1">
<span className="inline-flex items-center px-3.5 py-1 rounded-full text-xs font-semibold bg-teal-50 text-[#088395] border border-teal-100 tracking-wide mb-5">
                Chiclayo, Perú
              </span>
<h1 className="text-4xl md:text-[52px] font-bold text-[#0F172A] tracking-tight leading-[1.12]">
                Hospital Regional Docente de Las Mercedes
              </h1>
</div>
<div className="hero-load-2">
<p className="mt-6 text-lg text-[#64748B] leading-relaxed max-w-xl">
                Centro hospitalario de referencia en la macro región norte del país, orientado a la atención sanitaria pública, la docencia médica universitaria y la investigación asistencial.
              </p>
<p className="text-xs text-slate-400 italic mt-3">
                [Descripción oficial del hospital pendiente de validación institucional]
              </p>
</div>
<div className="hero-load-3 mt-8 pt-2">
<a className="group inline-flex items-center gap-2 text-base font-semibold text-[#0A4D68] hover:text-[#088395] btn-smooth rounded px-2 py-1 -ml-2 focus:outline-none focus:ring-2 focus:ring-[#088395] focus:ring-offset-2" href="#servicios">
<span>Conoce nuestros servicios</span>
<span aria-hidden="true" className="text-lg transition-transform duration-200 group-hover:translate-y-0.5">↓</span>
</a>
</div>
</div>
<div className="lg:col-span-5 w-full hero-load-visual" data-purpose="hero-visual">
<div className="relative">
<div className="parallax-target blueprint-pattern rounded-2xl border border-slate-300/80 shadow-md relative h-[440px] flex flex-col items-center justify-center p-8 text-center text-white overflow-hidden" id="hero-parallax-card">
<div className="absolute bottom-0 inset-x-0 h-48 flex items-end justify-center opacity-35 pointer-events-none">
<div className="w-3/4 h-32 bg-[#083C52] rounded-t-md mx-auto relative border-t border-x border-white/20">
<div className="w-16 h-8 border-2 border-white/30 border-b-0 mx-auto -mt-8 bg-[#0A4D68]/60"></div>
<div className="grid grid-cols-4 gap-2.5 p-3.5 mt-2">
<div className="h-2.5 bg-white/25 rounded-sm"></div>
<div className="h-2.5 bg-white/25 rounded-sm"></div>
<div className="h-2.5 bg-white/25 rounded-sm"></div>
<div className="h-2.5 bg-white/25 rounded-sm"></div>
</div>
<div className="grid grid-cols-3 gap-3 px-4 mt-2">
<div className="h-2 bg-white/20 rounded-sm"></div>
<div className="h-2 bg-white/20 rounded-sm"></div>
<div className="h-2 bg-white/20 rounded-sm"></div>
</div>
</div>
</div>
<div className="relative z-10 border border-white/25 rounded-lg p-6 bg-[#0A4D68]/85 backdrop-blur-sm max-w-sm">
<p className="text-xs font-semibold tracking-widest text-white/95 uppercase">
                    FOTOGRAFÍA INSTITUCIONAL
                  </p>
<p className="text-xs text-slate-300 mt-2 font-light leading-relaxed">
                    [Fotografía institucional pendiente de validación técnica y patrimonial]
                  </p>
</div>
<div className="absolute bottom-4 left-6 right-6 flex justify-between items-center text-[11px] text-slate-300/80">
<span>Sello Institucional Reservado</span>
<span>Lambayeque</span>
</div>
</div>
<div className="mt-3 flex items-center justify-end">
<button aria-pressed={parallaxEnabled} onClick={() => setParallaxEnabled((enabled) => !enabled)} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium text-slate-500 hover:text-[#0A4D68] bg-slate-100 hover:bg-slate-200 border border-slate-200 btn-smooth focus:outline-none focus:ring-2 focus:ring-[#088395]" id="parallax-toggle" title="Alternar efecto parallax para evaluar composición" type="button">
<span className="inline-block w-2 h-2 rounded-full bg-[#088395]"></span>
<span>Parallax: <span className="font-semibold text-slate-700" id="parallax-status">{parallaxEnabled ? "Activo" : "Desactivado"}</span></span>
</button>
</div>
</div>
</div>
</div>
</div>
</section>
<section className="py-20 bg-white border-b border-[#E2E8F0] reveal-on-scroll" id="trayectoria">
<div className="max-w-7xl mx-auto px-6">
<div className="mb-12">
<h2 className="text-3xl font-bold text-[#0F172A] tracking-tight">Nuestra trayectoria</h2>
<div className="h-1 w-12 bg-[#088395] rounded mt-2"></div>
</div>
<div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
<div className="lg:col-span-5 w-full" data-purpose="trajectory-visual">
<div className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-8 flex flex-col items-center justify-center min-h-[380px] text-center relative shadow-sm">
<div className="w-16 h-16 rounded-full border border-slate-300 flex items-center justify-center text-[#0A4D68] mb-6 bg-white">
<span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Archivo</span>
</div>
<div className="border border-slate-200 rounded-lg p-6 bg-white w-full max-w-sm">
<span className="inline-block px-2.5 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium mb-3">
                  [Antigüedad por verificar]
                </span>
<p className="text-xs text-slate-500 leading-relaxed">
                  [Espacio reservado para fotografía histórica del archivo documental del hospital]
                </p>
</div>
<span className="text-[11px] text-slate-400 mt-6 tracking-wide uppercase">Registro patrimonial</span>
</div>
</div>
<div className="lg:col-span-7" data-purpose="trajectory-text">
<h3 className="text-2xl font-semibold text-[#0F172A] leading-snug mb-4">
              Pilar fundamental de la salud pública lambayecana y centro formador de generaciones de médicos y profesionales sanitarios en el norte del Perú.
            </h3>
<p className="text-base text-[#64748B] leading-relaxed mb-6">
              A lo largo de su historia asistencial, el Hospital Regional Docente de Las Mercedes ha articulado la labor médica con la docencia universitaria, consolidándose como institución de referencia regional orientada al bienestar de la ciudadanía.
            </p>
<div className="p-4 rounded-lg bg-[#F8FAFC] border-l-2 border-[#0A4D68] mb-8">
<p className="text-xs text-slate-500 italic">
                [Reseña institucional por validar - Espacio reservado para texto histórico oficial documentado por la institución]
              </p>
</div>
<ul className="space-y-4">
<li className="flex items-start gap-3">
<span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#088395] mt-2 flex-shrink-0"></span>
<span className="text-[15px] font-medium text-[#0F172A]">Formación e internado médico universitario de pregrado y posgrado.</span>
</li>
<li className="flex items-start gap-3">
<span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#088395] mt-2 flex-shrink-0"></span>
<span className="text-[15px] font-medium text-[#0F172A]">Atención sanitaria de referencia para casos clínicos de complejidad regional.</span>
</li>
<li className="flex items-start gap-3">
<span aria-hidden="true" className="w-2 h-2 rounded-full bg-[#088395] mt-2 flex-shrink-0"></span>
<span className="text-[15px] font-medium text-[#0F172A]">Vocación de servicio público y compromiso permanente con la salud comunitaria.</span>
</li>
</ul>
</div>
</div>
</div>
</section>
<section className="py-20 bg-[#F8FAFC] border-b border-[#E2E8F0] reveal-on-scroll" id="servicios">
<div className="max-w-7xl mx-auto px-6">
<div className="mb-10">
<h2 className="text-3xl font-bold text-[#0F172A] tracking-tight">Nuestros servicios</h2>
<p className="text-base text-[#64748B] mt-2">
            Presentación informativa de las principales áreas asistenciales del hospital.
          </p>
</div>
<div className="divide-y divide-[#E2E8F0] border-t border-b border-[#E2E8F0]" data-purpose="services-list">
<article className="py-9 px-6 hover:bg-white/80 btn-smooth rounded-xl">
<div className="max-w-4xl">
<h3 className="text-xl font-semibold text-[#0F172A] mb-2 tracking-tight">
              [Servicio institucional: Consulta Externa y Especialidades Médicas]
            </h3>
<p className="text-base text-[#64748B] leading-relaxed">
              [Descripción oficial del servicio: Atención médica especializada y ambulatoria para diagnóstico, evaluación clínica y seguimiento del paciente.]
            </p>
</div>
</article>
<article className="py-9 px-6 hover:bg-white/80 btn-smooth rounded-xl">
<div className="max-w-4xl">
<h3 className="text-xl font-semibold text-[#0F172A] mb-2 tracking-tight">
              [Servicio institucional: Atención de Emergencia y Cuidados Críticos]
            </h3>
<p className="text-base text-[#64748B] leading-relaxed">
              [Descripción oficial del servicio: Atención continua y soporte vital especializado para situaciones y contingencias de urgencia médica.]
            </p>
</div>
</article>
<article className="py-9 px-6 hover:bg-white/80 btn-smooth rounded-xl">
<div className="max-w-4xl">
<h3 className="text-xl font-semibold text-[#0F172A] mb-2 tracking-tight">
              [Servicio institucional: Apoyo al Diagnóstico y Laboratorio]
            </h3>
<p className="text-base text-[#64748B] leading-relaxed">
              [Descripción oficial del servicio: Procedimientos de análisis clínico, diagnóstico por imágenes y soporte complementario a la decisión terapéutica.]
            </p>
</div>
</article>
</div>
<p className="text-xs text-slate-400 italic mt-6">
          Nota: El catálogo detallado de servicios y especialidades se encuentra en proceso de validación oficial.
        </p>
</div>
</section>
<section className="py-14 bg-white border-b border-[#E2E8F0] reveal-on-scroll" data-purpose="portal-access-callout" id="acceso">
<div className="max-w-7xl mx-auto px-6">
<div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-8 md:p-10 flex flex-col md:flex-row items-center justify-between gap-8 shadow-sm">
<div>
<span className="text-xs font-bold text-[#088395] tracking-wider uppercase">Portal de acceso institucional</span>
<h2 className="text-2xl font-bold text-[#0F172A] mt-1">¿Necesitas consultar tus citas o resultados médicos?</h2>
<p className="text-base text-[#64748B] mt-1">Accede con tus credenciales oficiales al sistema web institucional.</p>
</div>
<div className="flex-shrink-0">
<a className="h-12 px-8 flex items-center justify-center bg-[#0A4D68] hover:bg-[#083C52] text-white font-semibold text-base rounded-lg shadow-sm btn-smooth focus:outline-none focus:ring-2 focus:ring-[#088395] focus:ring-offset-2" href="#p01" onClick={(event) => { event.preventDefault(); onLogin() }}>
              Iniciar sesión en el Portal
            </a>
</div>
</div>
</div>
</section>
</main>
<footer className="bg-[#051923] text-slate-200 py-16" data-purpose="site-footer">
<div className="max-w-7xl mx-auto px-6">
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-10 lg:gap-8 pb-16">
<div className="lg:col-span-3 flex flex-col items-start">
<h3 className="text-base font-semibold text-white tracking-tight leading-snug">
            Hospital Regional Docente de Las Mercedes
          </h3>
<p className="text-sm text-slate-400 mt-1">Chiclayo, Perú</p>
<div className="mt-6 w-full max-w-[220px] p-3.5 rounded border border-slate-800 bg-slate-900/40 text-center">
<span className="text-xs text-slate-400 block font-normal leading-relaxed">[Espacio para logotipo oficial]</span>
</div>
</div>
<div className="lg:col-span-2">
<h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Navegación</h4>
<ul className="space-y-3 text-sm">
<li>
<a className="footer-link text-slate-300 hover:text-[#088395] block py-0.5" href="#inicio">Inicio</a>
</li>
<li>
<a className="footer-link text-slate-300 hover:text-[#088395] block py-0.5" href="#trayectoria">Trayectoria</a>
</li>
<li>
<a className="footer-link text-slate-300 hover:text-[#088395] block py-0.5" href="#servicios">Servicios</a>
</li>
<li>
<a className="footer-link text-slate-300 hover:text-[#088395] block py-0.5" href="#p01" onClick={(event) => { event.preventDefault(); onLogin() }}>Iniciar sesión</a>
</li>
</ul>
</div>
<div className="lg:col-span-3">
<h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Atención a la ciudadanía</h4>
<div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
<a className="group flex items-start gap-3 p-2.5 rounded-lg bg-slate-800/80 hover:bg-[#0A4D68]/60 border border-slate-700/70 hover:border-[#088395]/60 btn-smooth focus:outline-none focus:ring-2 focus:ring-[#088395] focus:ring-offset-2 focus:ring-offset-[#051923]" role="link" aria-disabled="true" tabIndex={0} aria-describedby="complaints-pending">
<div className="w-8 h-8 rounded bg-[#0A4D68] text-white flex items-center justify-center flex-shrink-0 mt-0.5 group-hover:bg-[#088395] transition-colors duration-180">
<svg aria-hidden="true" className="w-4 h-4 fill-none stroke-current stroke-2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path>
<path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path>
<line x1="9" x2="15" y1="7" y2="7"></line>
<line x1="9" x2="15" y1="11" y2="11"></line>
</svg>
</div>
<div className="flex-grow">
<span className="block text-sm font-semibold text-white group-hover:text-[#8debff] transition-colors leading-tight">
                    Libro de Reclamaciones
                  </span>
<span className="block text-xs text-slate-300 mt-1 leading-snug">
                    Accede al canal oficial del hospital
                  </span>
</div>
</a>
<p className="text-[11px] text-slate-400 italic mt-3 px-1 leading-relaxed">
                <span id="complaints-pending">Canal oficial pendiente de activación</span>
              </p>
</div>
</div>
<div className="lg:col-span-2">
<h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Orientación y contacto</h4>
<div className="space-y-3.5 text-xs text-slate-300 leading-relaxed">
<p>
<strong className="font-medium text-slate-200 block text-[13px] mb-0.5">Dirección:</strong>
<span className="text-slate-400 italic">[Dirección de sede pendiente de verificación]</span>
</p>
<p>
<strong className="font-medium text-slate-200 block text-[13px] mb-0.5">Central telefónica:</strong>
<span className="text-slate-400 italic">[Teléfono institucional pendiente de verificación]</span>
</p>
<p>
<strong className="font-medium text-slate-200 block text-[13px] mb-0.5">Horarios de atención:</strong>
<span className="text-slate-400 italic">[Horario por servicio asistencial pendiente de verificación - Cada horario identificará su servicio]</span>
</p>
</div>
</div>
<div className="lg:col-span-2">
<h4 className="text-sm font-semibold text-white uppercase tracking-wider mb-5">Información del portal</h4>
<ul className="space-y-3 text-xs leading-relaxed">
<li>
<span className="text-slate-300 font-medium">Privacidad</span>
<span className="block text-slate-400 italic">[Enlace pendiente de activación]</span>
</li>
<li>
<span className="text-slate-300 font-medium">Condiciones de uso</span>
<span className="block text-slate-400 italic">[Enlace pendiente de activación]</span>
</li>
</ul>
</div>
</div>
<div className="border-t border-slate-800/80 pt-8 text-center md:text-left flex flex-col md:flex-row justify-between items-center text-xs text-slate-400 gap-4">
<p className="font-medium">
          Hospital Regional Docente de Las Mercedes — Chiclayo, Lambayeque, Perú
        </p>
<p className="text-slate-400">
          Portal institucional informativo.
        </p>
</div>
</div>
</footer>

    </div>
  )
}
