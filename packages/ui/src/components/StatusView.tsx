import { AlertTriangle, Inbox, Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export function LoadingState({
  label,
  message,
  className,
}: {
  label?: string;
  message?: string;
  className?: string;
}) {
  const display = label ?? message ?? 'Loading data...';
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-jd-border bg-white px-6 py-12 text-center shadow-card',
        className,
      )}
    >
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-jd-border bg-jd-ice text-jd-blue shadow-sm">
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-jd-deep">{display}</p>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon,
  action,
  className,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-dashed border-jd-border bg-jd-ice/35 px-6 py-12 text-center',
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-jd-border bg-white text-jd-blue shadow-card">
        {icon ?? <Inbox className="h-6 w-6" aria-hidden="true" />}
      </div>
      <h3 className="mt-4 text-base font-bold text-jd-deep">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm text-jd-muted">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to load section',
  message,
  action,
  className,
}: {
  title?: string;
  message: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-2xl border border-red-200 bg-red-50/75 px-6 py-10 text-center shadow-card',
        className,
      )}
    >
      <AlertTriangle className="h-7 w-7 text-red-600" aria-hidden="true" />
      <h3 className="mt-3 text-base font-bold text-red-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-red-800">{message}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
