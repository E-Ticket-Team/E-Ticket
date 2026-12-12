import type { ReactNode } from 'react';

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="w-[52px] h-[52px] rounded-lg bg-brand-light border border-brand-soft text-brand inline-flex items-center justify-center mb-3.5">
        {icon}
      </div>
      <h3 className="text-[1.15rem] font-bold mb-1.5 text-forest-dark">{title}</h3>
      <p className="text-ink-muted max-w-[440px] mx-auto mb-[18px] text-[0.93rem]">
        {description}
      </p>
      {action}
    </div>
  );
}
