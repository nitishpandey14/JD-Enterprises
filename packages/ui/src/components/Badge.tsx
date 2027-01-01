import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn.js';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?:
    | 'navy'
    | 'deep'
    | 'blue'
    | 'ice'
    | 'sky'
    | 'gold'
    | 'neutral'
    | 'default'
    | 'success'
    | 'warning'
    | 'danger';
}

const toneClasses: Record<NonNullable<BadgeProps['tone']>, string> = {
  navy: 'border-jd-deep/20 bg-jd-ice text-jd-deep',
  deep: 'border-jd-deep/20 bg-jd-deep text-white',
  blue: 'border-jd-sky/40 bg-jd-ice text-jd-blue',
  ice: 'border-jd-border bg-jd-ice text-jd-deep',
  sky: 'border-jd-sky/50 bg-jd-soft/75 text-jd-deep',
  gold: 'border-jd-sky/50 bg-jd-soft/70 text-jd-deep',
  neutral: 'border-jd-border bg-slate-50 text-jd-muted',
  default: 'border-jd-border bg-slate-50 text-jd-muted',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
  danger: 'border-red-200 bg-red-50 text-red-700',
};

export function Badge({ tone = 'neutral', className, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold tracking-tight',
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}
