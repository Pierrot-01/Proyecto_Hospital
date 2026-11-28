import type { ReactNode } from 'react';
import { MotionConfig } from 'motion/react';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '../shared/lib/query-client';
import { ToastProvider } from '../shared/ui/toast';
import { ErrorBoundary } from '../shared/ui/error-boundary';

export function Providers({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <MotionConfig reducedMotion="user">
      <ErrorBoundary>
        <QueryClientProvider client={queryClient}>
          <ToastProvider>{children}</ToastProvider>
        </QueryClientProvider>
      </ErrorBoundary>
    </MotionConfig>
  );
}
