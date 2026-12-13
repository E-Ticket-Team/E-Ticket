import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from 'lucide-react';

interface AlertBannerProps {
  variant?: 'error' | 'success' | 'warning' | 'info';
  title?: string;
  message: string;
  action?: ReactNode;
}

export function AlertBanner({
  variant = 'info',
  title,
  message,
  action,
}: AlertBannerProps) {
  const Icon =
    variant === 'error'
      ? AlertCircle
      : variant === 'success'
        ? CheckCircle2
        : variant === 'warning'
          ? AlertTriangle
          : Info;

  return (
    <div className={`alert alert-${variant} justify-between gap-3 flex-wrap items-center`} role="alert">
      <div className="flex items-start gap-2.5 min-w-0 flex-1">
        <Icon size={18} className="shrink-0 mt-0.5" />
        <div className="min-w-0">
          {title && <div className="font-bold mb-0.5">{title}</div>}
          <div className="text-[0.92rem]">{message}</div>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
