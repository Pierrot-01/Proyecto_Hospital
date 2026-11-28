import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshIcon } from './icons';
import { ServerAlertIllustration } from './illustrations';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Error no controlado en la interfaz', error, info.componentStack);
  }

  override render(): ReactNode {
    if (this.state.error !== null) {
      return (
        <main className="status-page" role="alert">
          <div className="status-page__card">
            <ServerAlertIllustration />
            <p className="status-page__code">ERROR 500</p>
            <h1>Ocurrió un error inesperado</h1>
            <p className="muted small" style={{ margin: 0 }}>
              Recargue la página para continuar. Si el inconveniente persiste, comuníquese con la
              oficina de soporte del hospital.
            </p>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => window.location.reload()}
            >
              <RefreshIcon size={17} />
              Recargar página
            </button>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
