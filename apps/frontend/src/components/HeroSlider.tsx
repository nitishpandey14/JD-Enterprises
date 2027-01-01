'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Globe2,
  MapPin,
  ShieldCheck,
  Ship,
} from 'lucide-react';
import type { CmsHeroSlide } from '@jd/shared';

interface HeroSliderProps {
  slides: CmsHeroSlide[];
  headingOverride?: string;
  subheadingOverride?: string;
}

export function HeroSlider({
  slides,
  headingOverride,
  subheadingOverride,
}: HeroSliderProps) {
  const activeSlides = slides.filter((s) => s.enabled !== false).sort((a, b) => a.order - b.order);
  const [index, setIndex] = useState(0);

  if (activeSlides.length === 0) {
    return null;
  }

  const safeIndex = index >= activeSlides.length ? 0 : index;
  const slide = activeSlides[safeIndex]!;

  const resolvedHeading =
    safeIndex === 0 && headingOverride ? headingOverride : slide.heading;
  const resolvedDescription =
    safeIndex === 0 && subheadingOverride ? subheadingOverride : slide.description;

  const desktopSrc =
    slide.desktopImageUrl === '/assets/images/hero-commodities.jpg'
      ? '/assets/images/hero-3d-commodities.jpg'
      : slide.desktopImageUrl || '/assets/images/hero-3d-commodities.jpg';
  const mobileSrc =
    slide.mobileImageUrl === '/assets/images/hero-commodities.jpg'
      ? '/assets/images/hero-3d-commodities.jpg'
      : slide.mobileImageUrl || desktopSrc;

  return (
    <section className="relative overflow-hidden border-b border-jd-border bg-white">
      {/* Controlled Ice Blue atmospheric halo + blueprint architectural surface */}
      <div
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_60%_at_78%_28%,rgba(213,234,254,0.72),rgba(234,245,255,0.42)_48%,rgba(255,255,255,1)_82%)]"
        aria-hidden="true"
      />
      <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-55" aria-hidden="true" />

      <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          {/* Editorial Trade Copy */}
          <div className="space-y-6 lg:col-span-6">
            {slide.eyebrow ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-jd-sky/45 bg-jd-ice px-3.5 py-1.5 text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase shadow-xs">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{slide.eyebrow}</span>
              </div>
            ) : null}

            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl lg:text-[3.25rem] lg:leading-[1.09]">
              {resolvedHeading}
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-jd-muted sm:text-lg">
              {resolvedDescription}
            </p>

            <div className="flex flex-wrap gap-3.5 pt-1">
              <Link
                href={slide.primaryCtaHref || '/request-quote'}
                className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-6 py-3.5 text-sm font-semibold text-white shadow-[0_6px_18px_-3px_rgba(40,125,184,0.45),inset_0_1px_0_rgba(255,255,255,0.22)] transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
              >
                <span>{slide.primaryCtaLabel || 'Request a Quote (RFQ)'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              {slide.secondaryCtaLabel ? (
                <Link
                  href={slide.secondaryCtaHref || '/products'}
                  className="inline-flex items-center gap-2 rounded-xl border border-jd-border bg-jd-ice/80 px-6 py-3.5 text-sm font-semibold text-jd-deep shadow-card transition-all hover:-translate-y-0.5 hover:border-jd-sky hover:bg-jd-soft/70"
                >
                  <span>{slide.secondaryCtaLabel}</span>
                </Link>
              ) : null}
            </div>

            {/* Clean factual trade capability strip */}
            <div className="grid grid-cols-3 gap-3 border-t border-jd-border pt-6">
              <div>
                <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                  Core Exports
                </p>
                <p className="mt-0.5 text-sm font-bold text-jd-deep">Rice &amp; Soybean</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                  Origin Desk
                </p>
                <p className="mt-0.5 text-sm font-bold text-jd-deep">Bhopal, India</p>
              </div>
              <div>
                <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                  Incoterms
                </p>
                <p className="mt-0.5 text-sm font-bold text-jd-deep">FOB / CIF / CFR</p>
              </div>
            </div>

            {activeSlides.length > 1 ? (
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  aria-label="Previous hero slide"
                  onClick={() =>
                    setIndex((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)
                  }
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-jd-border bg-white text-jd-deep shadow-card transition-colors hover:border-jd-sky hover:bg-jd-ice"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-1.5">
                  {activeSlides.map((s, i) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Show slide ${i + 1}`}
                      onClick={() => setIndex(i)}
                      className={`h-2 rounded-full transition-all ${
                        i === safeIndex ? 'w-7 bg-jd-blue' : 'w-2 bg-jd-soft'
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  aria-label="Next hero slide"
                  onClick={() => setIndex((prev) => (prev + 1) % activeSlides.length)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-jd-border bg-white text-jd-deep shadow-card transition-colors hover:border-jd-sky hover:bg-jd-ice"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            ) : null}
          </div>

          {/* 3D Layered Glass Visual Presentation */}
          <div className="relative lg:col-span-6">
            <div
              className="pointer-events-none absolute -inset-4 rounded-3xl bg-gradient-to-tr from-jd-soft/65 via-jd-ice/40 to-white blur-2xl"
              aria-hidden="true"
            />

            <div className="jd-3d-frame relative overflow-hidden rounded-3xl border border-white bg-white/85 p-2.5 backdrop-blur-md">
              <div className="relative overflow-hidden rounded-2xl bg-jd-ice">
                <img
                  src={desktopSrc}
                  alt={resolvedHeading}
                  className="hidden aspect-[4/3] w-full object-cover md:block"
                />
                <img
                  src={mobileSrc}
                  alt={resolvedHeading}
                  className="aspect-[4/3] w-full object-cover md:hidden"
                />

                {/* Top translucent architectural label */}
                <div className="jd-glass-card absolute top-4 left-4 hidden items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:inline-flex">
                  <ShieldCheck className="h-4 w-4 text-jd-blue" aria-hidden="true" />
                  <span className="font-bold text-jd-deep">
                    Double Sortex &amp; Lab Graded Lots
                  </span>
                </div>

                {/* Bottom frosted trade corridor pill */}
                <div className="jd-glass-card absolute right-4 bottom-4 left-4 flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2.5 text-xs sm:left-auto">
                  <span className="inline-flex items-center gap-1.5 font-bold text-jd-deep">
                    <Ship className="h-4 w-4 text-jd-blue" aria-hidden="true" />
                    <span>Nhava Sheva • Mundra • Jebel Ali</span>
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-jd-blue px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    <Globe2 className="h-3 w-3" aria-hidden="true" />
                    <span>GCC &amp; Global</span>
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
