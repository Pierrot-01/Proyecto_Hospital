import type { ReactNode } from 'react';
import { CalendarIllustration, DocumentsIllustration } from './illustrations';

export interface EmptyStateProps {
  title: string;
  description?: string;
  illustration?: 'calendar' | 'documents' | 'none';
  action?: ReactNode;
}

export function EmptyState({
  title,
  description,
  illustration = 'documents',
  action,
}: EmptyStateProps): React.JSX.Element {
  return (
    <div className="empty-state">
      {illustration === 'calendar' ? (
        <CalendarIllustration />
      ) : illustration === 'documents' ? (
        <DocumentsIllustration />
      ) : null}
      <h3>{title}</h3>
      {description !== undefined ? <p>{description}</p> : null}
      {action !== undefined ? <div className="empty-state__action">{action}</div> : null}
    </div>
  );
}
