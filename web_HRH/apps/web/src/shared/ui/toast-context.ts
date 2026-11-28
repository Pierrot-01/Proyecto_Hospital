import { createContext, useContext } from 'react';

export type TonoToast = 'info' | 'error' | 'success';

export interface MostrarToastOpciones {
  description?: string;
  tone?: TonoToast;
}

export interface ToastContextValue {
  mostrar: (title: string, options?: MostrarToastOpciones) => void;
}

export const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (context === null) {
    throw new Error('useToast debe usarse dentro de ToastProvider.');
  }
  return context;
}
