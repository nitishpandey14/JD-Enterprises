import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../lib/cn.js';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'deep' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

const variantClasses: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-jd-blue text-white shadow-[0_4px_14px_-2px_rgba(40,125,184,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] hover:-translate-y-0.5 hover:bg-jd-deep hover:shadow-[0_10px_22px_-4px_rgba(23,76,117,0.42)] active:translate-y-0 focus-visible:ring-jd-blue',
  secondary:
    'border border-jd-border bg-jd-ice text-jd-deep shadow-[0_2px_8px_-2px_rgba(40,125,184,0.14)] hover:-translate-y-0.5 hover:bg-jd-soft hover:border-jd-sky/60 focus-visible:ring-jd-blue',
  deep:
    'bg-jd-deep text-white shadow-[0_6px_18px_-3px_rgba(23,76,117,0.38)] hover:-translate-y-0.5 hover:bg-jd-blue focus-visible:ring-jd-deep',
  outline:
    'border border-jd-border bg-white text-jd-deep shadow-[0_1px_3px_rgba(23,76,117,0.05)] hover:border-jd-sky hover:bg-jd-ice/60 hover:text-jd-blue focus-visible:ring-jd-blue',
  ghost:
    'text-jd-text hover:bg-jd-ice hover:text-jd-blue focus-visible:ring-jd-blue',
  danger:
    'bg-red-600 text-white shadow-[0_4px_12px_-2px_rgba(220,38,38,0.32)] hover:bg-red-700 focus-visible:ring-red-600',
};

const sizeClasses: Record<NonNullable<ButtonProps['size']>, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-lg',
  md: 'h-10 px-4.5 text-sm rounded-xl',
  lg: 'h-12 px-6 text-sm rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-semibold tracking-tight transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
        variantClasses[variant],
        sizeClasses[size],
        className,
      )}
      {...props}
    />
  );
}
