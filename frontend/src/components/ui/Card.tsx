import type { ReactNode } from 'react';

interface CardProps {
  title?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  padded?: boolean;
}

export default function Card({ title, description, actions, children, className, padded = true }: CardProps) {
  return (
    <section className={`card${className ? ` ${className}` : ''}`}>
      {(title || actions) && (
        <div className="card-head">
          <div className="card-head-main">
            {title && <h2 className="card-title">{title}</h2>}
            {description && <div className="card-desc">{description}</div>}
          </div>
          {actions && <div className="card-actions">{actions}</div>}
        </div>
      )}
      {padded ? children : <div className="card-body-flush">{children}</div>}
    </section>
  );
}
