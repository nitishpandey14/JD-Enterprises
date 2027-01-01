'use client';

import { useState } from 'react';
import { COMPANY_INFO } from '@jd/shared';
import { cn } from '../lib/cn.js';

export interface BrandLogoProps {
  /**
   * Official supplied JD Enterprises logo rendered verbatim without recoloring, cropping, or distortion.
   */
  logoSrc?: string | null;
  subtitle?: string;
  tone?: 'light' | 'dark';
  showSubtitleWhenImageLoaded?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const FALLBACK_CANDIDATES = [
  COMPANY_INFO.defaultLogoPath,
  '/assets/brand/logo.png',
  '/assets/brand/logo.svg',
  '/assets/brand/logo.webp',
];

export function BrandLogo({
  logoSrc = COMPANY_INFO.defaultLogoPath,
  subtitle = 'Import / Export • Agricultural Commodities',
  tone = 'dark',
  showSubtitleWhenImageLoaded = false,
  size = 'md',
  className,
}: BrandLogoProps) {
  const initialSrc = logoSrc?.trim() || COMPANY_INFO.defaultLogoPath;
  const candidates =
    initialSrc === COMPANY_INFO.defaultLogoPath
      ? FALLBACK_CANDIDATES
      : [initialSrc, ...FALLBACK_CANDIDATES];

  const [candidateIdx, setCandidateIdx] = useState(0);
  const currentSrc = candidateIdx < candidates.length ? candidates[candidateIdx]! : null;

  const heightCls =
    size === 'sm' ? 'h-9 max-w-[165px]' : size === 'lg' ? 'h-12 max-w-[235px]' : 'h-10 max-w-[205px]';

  if (currentSrc) {
    return (
      <div className={cn('inline-flex items-center gap-3', className)}>
        {/* Official unaltered JD Enterprises logo inside a pure-white optical plate so light-blue or deep-blue surrounds never tint or crop the artwork */}
        <span className="inline-flex shrink-0 items-center rounded-xl border border-jd-border/80 bg-white px-2.5 py-1 shadow-[0_2px_10px_-3px_rgba(23,76,117,0.12)]">
          <img
            src={currentSrc}
            alt={COMPANY_INFO.name}
            onError={() => setCandidateIdx((prev) => prev + 1)}
            className={cn(heightCls, 'w-auto object-contain select-none')}
          />
        </span>
        {showSubtitleWhenImageLoaded ? (
          <span
            className={cn(
              'hidden text-[11px] font-semibold tracking-[0.14em] uppercase sm:inline',
              tone === 'light' ? 'text-jd-soft' : 'text-jd-muted',
            )}
          >
            {subtitle}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn('inline-flex flex-col leading-tight', className)}>
      <span
        className={cn(
          'text-lg font-extrabold tracking-tight sm:text-xl',
          tone === 'light' ? 'text-white' : 'text-jd-deep',
        )}
      >
        {COMPANY_INFO.name}
      </span>
      <span
        className={cn(
          'text-[11px] font-semibold tracking-wider uppercase',
          tone === 'light' ? 'text-jd-soft' : 'text-jd-blue',
        )}
      >
        {subtitle}
      </span>
    </div>
  );
}
