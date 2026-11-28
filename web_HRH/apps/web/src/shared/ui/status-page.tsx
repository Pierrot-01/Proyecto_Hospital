import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import { HomeIcon } from './icons';
import { CompassNotFoundIllustration, ShieldDeniedIllustration } from './illustrations';

export interface StatusPageProps {
  code: string;
  title: string;
  message: string;
  action?: ReactNode;
}

export function StatusPage({ code, title, message, action }: StatusPageProps): React.JSX.Element {
  return (
    <main className="status-page">
      <div className="status-page__card">
        {code === '403' ? <ShieldDeniedIllustration /> : <CompassNotFoundIllustration />}
        <p className="status-page__code">{code}</p>
        <h1>{title}</h1>
        <p className="muted small" style={{ margin: 0 }}>
          {message}
        </p>
        {action ?? (
          <Link className="btn btn--primary" to="/app">
            <HomeIcon size={17} />
            Volver al inicio
          </Link>
        )}
      </div>
    </main>
  );
}
