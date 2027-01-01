'use client';

import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type { PublicFaqView } from '@jd/shared';

export function FaqAccordion({ faqs }: { faqs: PublicFaqView[] }) {
  const [openId, setOpenId] = useState<string | null>(faqs[0]?.id ?? null);

  if (faqs.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3">
      {faqs.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div
            key={item.id}
            className={`overflow-hidden rounded-2xl border transition-all duration-200 ${
              isOpen
                ? 'border-jd-sky/60 bg-white shadow-elevated'
                : 'border-jd-border bg-white shadow-card hover:border-jd-sky/45'
            }`}
          >
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="flex w-full items-center justify-between gap-4 px-6 py-4 text-left transition-colors hover:bg-jd-ice/45"
            >
              <div>
                <span className="text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase">
                  {item.category}
                </span>
                <p className="mt-0.5 text-sm font-bold text-jd-deep sm:text-base">
                  {item.question}
                </p>
              </div>
              <span
                className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border transition-all ${
                  isOpen
                    ? 'border-jd-blue bg-jd-blue text-white'
                    : 'border-jd-border bg-jd-ice text-jd-deep'
                }`}
              >
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                />
              </span>
            </button>
            {isOpen ? (
              <div className="border-t border-jd-border/70 bg-jd-ice/35 px-6 py-4 text-sm leading-relaxed text-jd-ink/85">
                {item.answer}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
