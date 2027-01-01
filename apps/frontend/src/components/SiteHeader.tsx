'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowRight, ChevronDown, Mail, MapPin, Menu, Phone, ShieldCheck, X } from 'lucide-react';
import { BrandLogo, Container, cn } from '@jd/ui';
import { SITE_CONTACT } from '@/data/catalog';
import { FALLBACK_BOOTSTRAP, type PublicBootstrapData } from '@/lib/cms';

export function SiteHeader({
  bootstrap = FALLBACK_BOOTSTRAP,
}: {
  bootstrap?: PublicBootstrapData;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems = [...bootstrap.navigation]
    .filter((item) => item.enabled !== false)
    .sort((a, b) => a.order - b.order);

  const logoSrc =
    bootstrap.header.logoUrl || bootstrap.themeAndBranding.officialLogoUrl || null;
  const isDeepHeader = bootstrap.header.theme === 'navy';

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b backdrop-blur-md transition-colors',
        isDeepHeader
          ? 'border-jd-deep/20 bg-jd-deep/95 text-white'
          : 'border-jd-border bg-white/92 text-jd-ink shadow-[0_6px_24px_-12px_rgba(23,76,117,0.14)]',
      )}
    >
      {/* Top trade utility strip — Ice Blue light band */}
      {bootstrap.header.showTopContactBar ? (
        <div
          className={cn(
            'border-b text-xs',
            isDeepHeader
              ? 'border-white/10 bg-jd-deep text-jd-soft'
              : 'border-jd-border/80 bg-jd-ice/85 text-jd-muted',
          )}
        >
          <Container className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <MapPin
                  className={cn(
                    'h-3.5 w-3.5',
                    isDeepHeader ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <span>{bootstrap.contactAndSocial.location}</span>
              </span>
              <a
                href={`tel:${bootstrap.contactAndSocial.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-jd-blue"
              >
                <Phone
                  className={cn(
                    'h-3.5 w-3.5',
                    isDeepHeader ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <span>{bootstrap.contactAndSocial.phone}</span>
              </a>
              <a
                href={`mailto:${bootstrap.contactAndSocial.email}`}
                className="hidden items-center gap-1.5 font-medium transition-colors hover:text-jd-blue sm:inline-flex"
              >
                <Mail
                  className={cn(
                    'h-3.5 w-3.5',
                    isDeepHeader ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <span>{bootstrap.contactAndSocial.email}</span>
              </a>
            </div>
            <a
              href={SITE_CONTACT.portalUrl}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 font-semibold transition-colors',
                isDeepHeader
                  ? 'bg-white/10 text-white hover:bg-white/20'
                  : 'border border-jd-sky/40 bg-white text-jd-deep shadow-xs hover:border-jd-blue hover:text-jd-blue',
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-jd-blue" aria-hidden="true" />
              <span>Buyer Portal</span>
            </a>
          </Container>
        </div>
      ) : null}

      {/* Main navigation */}
      <Container className="flex h-[74px] items-center justify-between gap-4 py-2.5">
        <Link href="/" aria-label="JD Enterprises Home" className="shrink-0">
          <BrandLogo
            logoSrc={logoSrc}
            tone={isDeepHeader ? 'light' : 'dark'}
            subtitle="Global Agro Commodities"
          />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 lg:flex">
          {navItems.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const hasChildren = Array.isArray(item.children) && item.children.length > 0;

            return (
              <div key={item.id} className="group relative">
                <Link
                  href={item.href}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-sm font-semibold tracking-tight transition-all',
                    isDeepHeader
                      ? active
                        ? 'bg-white/15 text-white'
                        : 'text-jd-soft hover:bg-white/10 hover:text-white'
                      : active
                        ? 'bg-jd-ice text-jd-blue shadow-[inset_0_0_0_1px_rgba(40,125,184,0.22)]'
                        : 'text-jd-ink/85 hover:bg-jd-ice/60 hover:text-jd-deep',
                  )}
                >
                  <span>{item.label}</span>
                  {hasChildren ? (
                    <ChevronDown className="h-3.5 w-3.5 opacity-65 transition-transform group-hover:rotate-180" aria-hidden="true" />
                  ) : null}
                </Link>
                {hasChildren ? (
                  <div className="invisible absolute top-full left-0 z-50 min-w-[215px] pt-2 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100">
                    <div className="rounded-2xl border border-jd-border bg-white/95 p-1.5 text-jd-ink backdrop-blur-xl shadow-elevated">
                      {item.children!.map((child) => (
                        <Link
                          key={`${item.id}-${child.href}`}
                          href={child.href}
                          className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium text-jd-ink transition-colors hover:bg-jd-ice hover:text-jd-blue"
                        >
                          <span>{child.label}</span>
                          <ArrowRight className="h-3.5 w-3.5 opacity-45" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <Link
            href={bootstrap.header.ctaHref || '/request-quote'}
            className="hidden items-center gap-1.5 rounded-xl bg-jd-blue px-4.5 py-2.5 text-sm font-semibold text-white shadow-[0_4px_14px_-2px_rgba(40,125,184,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] transition-all hover:-translate-y-0.5 hover:bg-jd-deep sm:inline-flex"
          >
            <span>{bootstrap.header.ctaLabel || 'Request a Quote'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className={cn(
              'inline-flex items-center justify-center rounded-xl border p-2.5 transition-colors lg:hidden',
              isDeepHeader
                ? 'border-white/25 text-white hover:bg-white/10'
                : 'border-jd-border bg-white text-jd-deep shadow-xs hover:bg-jd-ice',
            )}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </Container>

      {/* Mobile navigation drawer */}
      {mobileOpen ? (
        <div
          id="mobile-nav-drawer"
          className="border-t border-jd-border bg-white/98 text-jd-ink backdrop-blur-xl lg:hidden"
        >
          <Container className="space-y-1.5 py-4">
            {navItems.map((item) => {
              const active =
                item.href === '/'
                  ? pathname === '/'
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <div key={item.id}>
                  <Link
                    href={item.href}
                    className={cn(
                      'block rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors',
                      active
                        ? 'bg-jd-ice text-jd-blue'
                        : 'text-jd-ink hover:bg-jd-ice/50',
                    )}
                  >
                    {item.label}
                  </Link>
                  {item.children && item.children.length > 0 ? (
                    <div className="mt-0.5 space-y-0.5 pl-4">
                      {item.children.map((child) => (
                        <Link
                          key={child.href}
                          href={child.href}
                          className="block rounded-lg px-3.5 py-2 text-xs font-medium text-jd-muted hover:bg-jd-ice/50 hover:text-jd-blue"
                        >
                          {child.label}
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
            <div className="pt-2">
              <Link
                href={bootstrap.header.ctaHref || '/request-quote'}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-jd-blue px-4 py-3 text-sm font-semibold text-white shadow-card hover:bg-jd-deep"
              >
                <span>{bootstrap.header.ctaLabel || 'Request a Quote'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </Container>
        </div>
      ) : null}
    </header>
  );
}
