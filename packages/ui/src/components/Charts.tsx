'use client';

import type { ReactNode } from 'react';
import { cn } from '../lib/cn.js';

export interface KpiStatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  accent?: 'blue' | 'ice' | 'deep' | 'sky';
  className?: string;
}

export function KpiStatCard({
  label,
  value,
  hint,
  icon,
  accent = 'blue',
  className,
}: KpiStatCardProps) {
  const iconBg =
    accent === 'deep'
      ? 'bg-jd-deep text-white'
      : accent === 'sky'
        ? 'bg-jd-sky/25 text-jd-deep border border-jd-sky/40'
        : accent === 'ice'
          ? 'bg-jd-soft text-jd-deep'
          : 'bg-jd-ice text-jd-blue border border-jd-border';

  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-jd-border bg-white p-5 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-elevated',
        className,
      )}
    >
      <div
        className="pointer-events-none absolute -right-6 -top-6 h-20 w-20 rounded-full bg-jd-ice/70 blur-xl transition-transform duration-300 group-hover:scale-125"
        aria-hidden="true"
      />
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-jd-muted uppercase">
            {label}
          </p>
          <p className="mt-2 text-2xl font-extrabold tracking-tight text-jd-deep tabular-nums sm:text-3xl">
            {value}
          </p>
          {hint ? <p className="mt-1.5 text-xs font-medium text-jd-muted">{hint}</p> : null}
        </div>
        {icon ? (
          <div
            className={cn(
              'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-xs',
              iconBg,
            )}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export interface HorizontalMetricRowProps {
  label: string;
  count: number;
  max: number;
  sublabel?: string;
}

export function HorizontalMetricBar({
  label,
  count,
  max,
  sublabel,
}: HorizontalMetricRowProps) {
  const safeMax = Math.max(1, max);
  const pct = count > 0 ? Math.max(6, Math.round((count / safeMax) * 100)) : 0;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="truncate font-semibold text-jd-deep">{label}</span>
        <span className="shrink-0 font-mono font-bold text-jd-blue tabular-nums">
          {sublabel ?? count}
        </span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-jd-ice">
        <div
          className="h-full rounded-full bg-gradient-to-r from-jd-sky via-jd-blue to-jd-deep transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

export function DonutBreakdownChart({
  segments,
  centerValue,
  centerLabel,
}: {
  segments: DonutSegment[];
  centerValue: string | number;
  centerLabel: string;
}) {
  const total = segments.reduce((sum, s) => sum + Math.max(0, s.value), 0);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;

  let cumulativeOffset = 0;

  return (
    <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-center">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 112 112" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="56"
            cy="56"
            r={radius}
            fill="none"
            stroke="#EAF5FF"
            strokeWidth="12"
          />
          {total > 0
            ? segments.map((seg) => {
                if (seg.value <= 0) return null;
                const fraction = seg.value / total;
                const dash = fraction * circumference;
                const strokeDasharray = `${dash} ${circumference - dash}`;
                const strokeDashoffset = -cumulativeOffset;
                cumulativeOffset += dash;
                return (
                  <circle
                    key={seg.label}
                    cx="56"
                    cy="56"
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                  />
                );
              })
            : null}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xl font-extrabold text-jd-deep tabular-nums">
            {centerValue}
          </span>
          <span className="text-[10px] font-bold tracking-wider text-jd-muted uppercase">
            {centerLabel}
          </span>
        </div>
      </div>

      <div className="w-full flex-1 space-y-2">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2 text-xs">
            <span className="flex items-center gap-2 font-medium text-jd-text">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
                aria-hidden="true"
              />
              <span>{seg.label}</span>
            </span>
            <span className="font-mono font-bold text-jd-deep tabular-nums">{seg.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
