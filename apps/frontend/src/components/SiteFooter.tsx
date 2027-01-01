import Link from 'next/link';
import { ExternalLink, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { BrandLogo, Container, cn } from '@jd/ui';
import { SITE_CONTACT } from '@/data/catalog';
import { BackendStatusBadge } from '@/components/BackendStatusBadge';
import { FALLBACK_BOOTSTRAP, type PublicBootstrapData } from '@/lib/cms';

export function SiteFooter({
  bootstrap = FALLBACK_BOOTSTRAP,
}: {
  bootstrap?: PublicBootstrapData;
}) {
  const logoSrc =
    bootstrap.header.logoUrl || bootstrap.themeAndBranding.officialLogoUrl || null;
  const isDeepFooter = bootstrap.footer.theme === 'dark-slate';
  const enabledSocials = (bootstrap.contactAndSocial.socialLinks ?? []).filter((s) => s.enabled);

  return (
    <footer
      className={cn(
        'border-t transition-colors',
        isDeepFooter
          ? 'border-jd-deep bg-jd-deep text-jd-soft'
          : 'border-jd-border bg-gradient-to-b from-white via-jd-ice/45 to-jd-ice text-jd-ink',
      )}
    >
      <Container className="py-16">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-4">
            <BrandLogo
              logoSrc={logoSrc}
              tone={isDeepFooter ? 'light' : 'dark'}
              subtitle="Import / Export • India"
            />
            <p
              className={cn(
                'max-w-sm text-sm leading-relaxed',
                isDeepFooter ? 'text-jd-soft/85' : 'text-jd-muted',
              )}
            >
              {bootstrap.footer.companyDescription}
            </p>
            <div
              className={cn(
                'space-y-2.5 pt-2 text-xs',
                isDeepFooter ? 'text-jd-soft' : 'text-jd-ink',
              )}
            >
              <p className="flex items-start gap-2.5">
                <MapPin
                  className={cn(
                    'mt-0.5 h-4 w-4 shrink-0',
                    isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <span>{bootstrap.contactAndSocial.location}</span>
              </p>
              <p className="flex items-center gap-2.5">
                <Phone
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <a
                  href={`tel:${bootstrap.contactAndSocial.phone.replace(/\s+/g, '')}`}
                  className="font-semibold hover:text-jd-blue"
                >
                  {bootstrap.contactAndSocial.phone}
                </a>
              </p>
              <p className="flex items-center gap-2.5">
                <Mail
                  className={cn(
                    'h-4 w-4 shrink-0',
                    isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
                  )}
                  aria-hidden="true"
                />
                <a
                  href={`mailto:${bootstrap.contactAndSocial.email}`}
                  className="font-semibold hover:text-jd-blue"
                >
                  {bootstrap.contactAndSocial.email}
                </a>
              </p>
            </div>
            {enabledSocials.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {enabledSocials.map((s) => (
                  <a
                    key={s.platform}
                    href={s.url}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(
                      'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors',
                      isDeepFooter
                        ? 'border-white/20 text-white hover:bg-white/10'
                        : 'border-jd-border bg-white text-jd-deep hover:border-jd-sky',
                    )}
                  >
                    <span>{s.platform}</span>
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          <div className="lg:col-span-2">
            <h3
              className={cn(
                'text-[11px] font-bold tracking-[0.16em] uppercase',
                isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
              )}
            >
              Commodities
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {bootstrap.footer.productLinks.map((link) => (
                <li key={`${link.href}-${link.label}`}>
                  <Link
                    href={link.href}
                    className={cn(
                      'font-medium transition-colors',
                      isDeepFooter
                        ? 'text-jd-soft/85 hover:text-white'
                        : 'text-jd-muted hover:text-jd-blue',
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3
              className={cn(
                'text-[11px] font-bold tracking-[0.16em] uppercase',
                isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
              )}
            >
              Trade Operations
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {bootstrap.footer.quickLinks.map((link) => (
                <li key={`${link.href}-${link.label}`}>
                  <Link
                    href={link.href}
                    className={cn(
                      'font-medium transition-colors',
                      isDeepFooter
                        ? 'text-jd-soft/85 hover:text-white'
                        : 'text-jd-muted hover:text-jd-blue',
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-3">
            <h3
              className={cn(
                'text-[11px] font-bold tracking-[0.16em] uppercase',
                isDeepFooter ? 'text-jd-sky' : 'text-jd-blue',
              )}
            >
              Governance &amp; Legal
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link
                  href="/privacy-policy"
                  className={cn(
                    'font-medium transition-colors',
                    isDeepFooter
                      ? 'text-jd-soft/85 hover:text-white'
                      : 'text-jd-muted hover:text-jd-blue',
                  )}
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms-conditions"
                  className={cn(
                    'font-medium transition-colors',
                    isDeepFooter
                      ? 'text-jd-soft/85 hover:text-white'
                      : 'text-jd-muted hover:text-jd-blue',
                  )}
                >
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <a
                  href={SITE_CONTACT.portalUrl}
                  className={cn(
                    'inline-flex items-center gap-1.5 font-semibold transition-colors',
                    isDeepFooter
                      ? 'text-white hover:text-jd-sky'
                      : 'text-jd-blue hover:text-jd-deep',
                  )}
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Buyer Portal (Invitation Only)</span>
                </a>
              </li>
            </ul>

            {bootstrap.companyCredentials.length > 0 ? (
              <div
                className={cn(
                  'mt-5 space-y-1.5 rounded-2xl border p-3.5 text-xs',
                  isDeepFooter
                    ? 'border-white/15 bg-white/5 text-jd-soft'
                    : 'border-jd-border bg-white/90 text-jd-deep shadow-card',
                )}
              >
                {bootstrap.companyCredentials.map((cred) => (
                  <p key={cred.key}>
                    <span className="font-bold text-jd-blue">{cred.label}:</span>{' '}
                    <span className="font-mono">{cred.value}</span>
                  </p>
                ))}
              </div>
            ) : (
              <div
                className={cn(
                  'mt-5 rounded-2xl border p-3.5 text-xs leading-relaxed',
                  isDeepFooter
                    ? 'border-white/15 bg-white/5 text-jd-soft/85'
                    : 'border-jd-border bg-white/90 text-jd-muted shadow-card',
                )}
              >
                Statutory registrations and compliance records are verified prior to publication
                and issued directly to confirmed trade counterparties.
              </div>
            )}
          </div>
        </div>
      </Container>

      <div
        className={cn(
          'border-t text-xs',
          isDeepFooter
            ? 'border-white/10 bg-black/15 text-jd-soft/80'
            : 'border-jd-border bg-white/80 text-jd-muted',
        )}
      >
        <Container className="flex flex-wrap items-center justify-between gap-4 py-4">
          <span>
            &copy; {new Date().getFullYear()} {bootstrap.footer.copyrightText}
          </span>
          <BackendStatusBadge />
        </Container>
      </div>
    </footer>
  );
}
