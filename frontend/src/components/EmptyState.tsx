import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

export default function EmptyState({ icon = '📭', title, description, action }: EmptyStateProps) {
  return (
    <div className="panel">
      <div className="state-box">
        <div className="state-box-icon" aria-hidden="true">{icon}</div>
        <div className="state-box-title">{title}</div>
        {description && <div className="subtle">{description}</div>}
        {action && <div style={{ marginTop: 8 }}>{action}</div>}
      </div>
    </div>
  );
}
