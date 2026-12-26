import { ReactNode } from 'react';

export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="state-box" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry?: () => void;
  title?: string;
}

export function ErrorState({ message, onRetry, title = 'Something went wrong' }: ErrorStateProps) {
  return (
    <div className="state-box" role="alert">
      <div className="state-box-icon" aria-hidden="true">⚠️</div>
      <div className="state-box-title">{title}</div>
      <div>{message}</div>
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}

interface EmptyStateProps {
  icon?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyStateBox({ icon = '📭', title, description, action }: EmptyStateProps) {
  return (
    <div className="state-box">
      <div className="state-box-icon" aria-hidden="true">{icon}</div>
      <div className="state-box-title">{title}</div>
      {description && <div>{description}</div>}
      {action && <div style={{ marginTop: 8 }}>{action}</div>}
    </div>
  );
}
