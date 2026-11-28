import * as ToastPrimitive from '@radix-ui/react-toast';
import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { AlertCircleIcon, CheckCircleIcon, InfoIcon } from './icons';
import {
  ToastContext,
  type MostrarToastOpciones,
  type ToastContextValue,
  type TonoToast,
} from './toast-context';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: TonoToast;
}

function ToastIcon({ tone }: { tone: TonoToast }): React.JSX.Element {
  if (tone === 'success') return <CheckCircleIcon size={18} />;
  if (tone === 'error') return <AlertCircleIcon size={18} />;
  return <InfoIcon size={18} />;
}

export function ToastProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [items, setItems] = useState<ToastItem[]>([]);

  const mostrar = useCallback((title: string, options?: MostrarToastOpciones) => {
    const item: ToastItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title,
      tone: options?.tone ?? 'info',
      ...(options?.description !== undefined ? { description: options.description } : {}),
    };
    setItems((prev) => [...prev, item]);
  }, []);

  const value = useMemo<ToastContextValue>(() => ({ mostrar }), [mostrar]);

  const cerrar = useCallback((id: string) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={value}>
      <ToastPrimitive.Provider swipeDirection="right">
        {children}
        {items.map((item) => (
          <ToastPrimitive.Root
            key={item.id}
            className={`toast toast--${item.tone}`}
            duration={5000}
            onOpenChange={(open) => {
              if (!open) cerrar(item.id);
            }}
          >
            <ToastIcon tone={item.tone} />
            <div>
              <ToastPrimitive.Title className="toast__title">{item.title}</ToastPrimitive.Title>
              {item.description !== undefined ? (
                <ToastPrimitive.Description className="toast__desc">
                  {item.description}
                </ToastPrimitive.Description>
              ) : null}
            </div>
          </ToastPrimitive.Root>
        ))}
        <ToastPrimitive.Viewport className="toast-viewport" />
      </ToastPrimitive.Provider>
    </ToastContext.Provider>
  );
}
