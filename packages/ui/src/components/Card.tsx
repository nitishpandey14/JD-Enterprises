import type { HTMLAttributes } from 'react';
import { cn } from '../lib/cn.js';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  surface?: 'default' | 'ice' | 'glass' | 'dimensional';
}

const surfaceClasses: Record<NonNullable<CardProps['surface']>, string> = {
  default:
    'rounded-2xl border border-jd-border bg-white shadow-card transition-shadow duration-200',
  ice:
    'rounded-2xl border border-jd-border bg-jd-ice/80 shadow-card',
  glass:
    'rounded-2xl border border-white/80 bg-white/80 backdrop-blur-md shadow-glass',
  dimensional:
    'rounded-2xl border border-jd-border/90 bg-white shadow-elevated transition-all duration-300 hover:-translate-y-0.5 hover:shadow-dimensional',
};

export function Card({ surface = 'default', className, ...props }: CardProps) {
  return <div className={cn(surfaceClasses[surface], className)} {...props} />;
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('border-b border-jd-border/70 px-6 py-4', className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-6', className)} {...props} />;
}
