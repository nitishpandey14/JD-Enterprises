import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export function Container({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8', className)}>
      {children}
    </div>
  );
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'left',
  className,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}) {
  return (
    <div
      className={cn(
        'max-w-3xl',
        align === 'center' && 'mx-auto text-center',
        className,
      )}
    >
      {eyebrow ? (
        <div
          className={cn(
            'inline-flex items-center gap-2 rounded-full border border-jd-sky/40 bg-jd-ice px-3 py-1 text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase',
            align === 'center' && 'justify-center',
          )}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-jd-blue" aria-hidden="true" />
          <span>{eyebrow}</span>
        </div>
      ) : null}
      <h2 className="mt-3 text-2xl font-extrabold tracking-[-0.025em] text-jd-deep sm:text-3xl lg:text-4xl">
        {title}
      </h2>
      {description ? (
        <p className="mt-3 text-base leading-relaxed text-jd-muted">{description}</p>
      ) : null}
    </div>
  );
}
