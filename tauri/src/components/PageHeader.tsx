import React from 'react';

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  onBack,
  backLabel = 'Volver',
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
}) {
  return (
    <div className="page-head-wrap">
      {onBack && (
        <div className="page-back-row">
          <button type="button" className="btn ghost page-back" onClick={onBack}>
            <span aria-hidden="true">←</span> {backLabel}
          </button>
        </div>
      )}
      <div className="page-head">
        <div className="titles">
          {eyebrow && <div className="page-eyebrow">{eyebrow}</div>}
          <h1 className="page-title">{title}</h1>
          {subtitle && <p className="page-sub">{subtitle}</p>}
        </div>
        {actions && <div className="page-actions">{actions}</div>}
      </div>
    </div>
  );
}
