import { ReactNode } from "react"

export type PatientSection = "dependents" | "appointments" | "booking" | "results"

function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden="true"
      className="size-[18px]"
      fill="none"
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
    >
      {children}
    </svg>
  )
}

const items: Array<{
  id: "dependents" | "appointments"
  label: string
  icon: ReactNode
}> = [
  {
    id: "dependents",
    label: "Mis representados",
    icon: (
      <>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6" />
      </>
    ),
  },
  {
    id: "appointments",
    label: "Mis citas",
    icon: (
      <>
        <path d="M8 2.5v4M16 2.5v4M3.5 10h17" />
        <rect x="3.5" y="4.5" width="17" height="16" rx="2.5" />
        <path d="m9 15 2 2 4-4" />
      </>
    ),
  },
]

export default function PatientTopbar({
  active,
  onNavigate,
  onLogout,
  onSimulateExpiry,
}: {
  active: PatientSection
  onNavigate: (section: Exclude<PatientSection, "booking">) => void
  onLogout: () => void
  onSimulateExpiry?: () => void
}) {
  return (
    <header className="topbar">
      <div className="flex items-center gap-10">
        <div className="flex items-center gap-3.5">
          <div className="grid size-10 place-items-center rounded-lg border border-dashed border-white/50 bg-white/10 text-[8px] font-bold uppercase tracking-wider text-white/75">
            Logo
          </div>
          <div>
            <p className="text-[15px] font-semibold leading-tight text-white">
              Hospital Regional Docente de Las Mercedes
            </p>
            <p className="mt-0.5 text-xs text-white/60">Portal del paciente</p>
          </div>
        </div>
        <nav
          aria-label="Navegación del paciente"
          className="flex items-center gap-1"
        >
          {items.map((item) => (
            <button
              aria-current={active === item.id ? "page" : undefined}
              className={`topbar-link ${
                active === item.id ? "topbar-link--active" : ""
              }`}
              key={item.id}
              onClick={() => onNavigate(item.id)}
              type="button"
            >
              <Svg>{item.icon}</Svg>
              {item.label}
            </button>
          ))}
        </nav>
      </div>
      <div className="flex items-center gap-5">
        {onSimulateExpiry && (
          <button
            type="button"
            onClick={onSimulateExpiry}
            className="text-[11px] text-amber-200 hover:text-white underline cursor-pointer"
            title="Control de prueba para simular expiración de sesión sin esperar 15 minutos (FR-003)"
          >
            ⏱️ Simular expiración (15m)
          </button>
        )}
        <p className="text-right text-xs leading-4 text-white/60">
          Titular de la cuenta
          <span className="block text-sm font-semibold text-white">
            Rosa Elena Quispe Huamán
          </span>
        </p>
        <button
          className="flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-white/85 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70"
          onClick={onLogout}
          type="button"
        >
          <Svg>
            <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l4-4-4-4M14 12H4" />
          </Svg>
          Cerrar sesión
        </button>
      </div>
    </header>
  )
}
