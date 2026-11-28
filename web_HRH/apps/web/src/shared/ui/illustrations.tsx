/**
 * Ilustraciones SVG sobrias y específicas del contexto hospitalario.
 * Uso exclusivo: orientación en bienvenida, estados vacíos y páginas de estado (403/404/500).
 * Paleta vinculada estrictamente a los tokens CSS institucionales.
 */

export interface IllustrationProps {
  className?: string;
}

export function CalendarIllustration({ className }: IllustrationProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="14" y="18" width="92" height="68" rx="12" fill="var(--color-primary-50)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <path d="M14 34h92" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <rect x="14" y="18" width="92" height="16" rx="12" fill="var(--color-primary-100)" />
      <rect x="34" y="11" width="6" height="14" rx="3" fill="var(--color-primary-900)" />
      <rect x="80" y="11" width="6" height="14" rx="3" fill="var(--color-primary-900)" />
      <rect x="28" y="45" width="16" height="12" rx="3" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.2" />
      <rect x="52" y="45" width="16" height="12" rx="3" fill="var(--color-accent-100)" stroke="var(--color-accent-600)" strokeWidth="1.4" />
      <rect x="76" y="45" width="16" height="12" rx="3" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.2" />
      <rect x="28" y="64" width="16" height="12" rx="3" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.2" />
      <rect x="52" y="64" width="16" height="12" rx="3" fill="var(--color-surface)" stroke="var(--color-border)" strokeWidth="1.2" />
      <path d="m57 51 2.2 2.2L63.5 49" stroke="var(--color-accent-700)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function DocumentsIllustration({ className }: IllustrationProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="24" y="12" width="56" height="72" rx="10" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <rect x="36" y="26" width="24" height="5" rx="2.5" fill="var(--color-primary-900)" />
      <rect x="36" y="38" width="32" height="4" rx="2" fill="var(--color-border-strong)" />
      <rect x="36" y="48" width="28" height="4" rx="2" fill="var(--color-border)" />
      <rect x="36" y="58" width="20" height="4" rx="2" fill="var(--color-border)" />
      <circle cx="84" cy="64" r="18" fill="var(--color-accent-100)" stroke="var(--color-accent-600)" strokeWidth="1.5" />
      <path d="m77 64.5 4.5 4.5 9.5-9.5" stroke="var(--color-accent-700)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ShieldDeniedIllustration({ className }: IllustrationProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path
        d="M60 12 24 26v24c0 21 15.5 34.5 36 40 20.5-5.5 36-19 36-40V26L60 12Z"
        fill="var(--color-danger-100)"
        stroke="var(--color-danger-600)"
        strokeWidth="1.75"
      />
      <rect x="46" y="45" width="28" height="22" rx="5" fill="var(--color-surface)" stroke="var(--color-danger-700)" strokeWidth="1.75" />
      <path d="M52 45v-6a8 8 0 0 1 16 0v6" stroke="var(--color-danger-700)" strokeWidth="1.75" strokeLinecap="round" />
      <circle cx="60" cy="56" r="2.5" fill="var(--color-danger-700)" />
    </svg>
  );
}

export function CompassNotFoundIllustration({ className }: IllustrationProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle cx="60" cy="48" r="34" fill="var(--color-primary-50)" stroke="var(--color-primary-700)" strokeWidth="1.75" />
      <circle cx="60" cy="48" r="26" stroke="var(--color-border-strong)" strokeDasharray="4 4" strokeWidth="1.25" />
      <path d="m73 35-8 19-19 8 8-19 19-8Z" fill="var(--color-primary-100)" stroke="var(--color-primary-900)" strokeWidth="1.75" strokeLinejoin="round" />
      <circle cx="60" cy="48" r="3" fill="var(--color-primary-900)" />
    </svg>
  );
}

export function ServerAlertIllustration({ className }: IllustrationProps): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 120 96"
      width="120"
      height="96"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <rect x="20" y="18" width="80" height="24" rx="8" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <rect x="20" y="50" width="80" height="24" rx="8" fill="var(--color-surface)" stroke="var(--color-border-strong)" strokeWidth="1.5" />
      <circle cx="34" cy="30" r="3.5" fill="var(--color-primary-600)" />
      <circle cx="34" cy="62" r="3.5" fill="var(--color-danger-600)" />
      <rect x="46" y="28" width="38" height="4" rx="2" fill="var(--color-border-strong)" />
      <rect x="46" y="60" width="28" height="4" rx="2" fill="var(--color-border)" />
      <circle cx="92" cy="70" r="14" fill="var(--color-warning-100)" stroke="var(--color-warning-600)" strokeWidth="1.5" />
      <path d="M92 64v6" stroke="var(--color-warning-700)" strokeWidth="2" strokeLinecap="round" />
      <circle cx="92" cy="75" r="1.2" fill="var(--color-warning-700)" />
    </svg>
  );
}
