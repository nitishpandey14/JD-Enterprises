import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Building2, Globe2, MapPin, ShieldCheck, Wheat } from 'lucide-react';
import { Badge, Card, CardContent, Container, SectionHeader } from '@jd/ui';
import { CmsSectionRenderer } from '@/components/CmsSectionRenderer';
import {
  fetchPublicBootstrap,
  fetchPublicFaqs,
  fetchPublicPage,
  fetchPublicProducts,
} from '@/lib/cms';
import { buildCmsPageMetadata } from '@/lib/page-metadata';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return buildCmsPageMetadata('about', {
    title: 'About Us',
    description:
      'Learn about JD Enterprises, an international agricultural commodity import and export company based in Bhopal, Madhya Pradesh, India.',
  });
}

export default async function AboutPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('about'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;
  const verifiedCredentials = bootstrap.companyCredentials;
  const contact = bootstrap.contactAndSocial;

  return (
    <div>
      {/* Editorial Asymmetric Company Masthead */}
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-br from-white via-jd-ice/75 to-jd-soft/45 py-16 lg:py-20">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
            <div className="space-y-4 lg:col-span-8">
              <Badge tone="ice">Company Profile</Badge>
              <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
                {cmsPage?.pageHeading || `About ${contact.companyName}`}
              </h1>
              <p className="max-w-2xl text-base leading-relaxed text-jd-muted sm:text-lg">
                {cmsPage?.subheading ||
                  `Based in ${contact.location}, ${contact.companyName} specializes in import/export and international sourcing of Indian agricultural commodities—led initially by Rice and Soybean programs.`}
              </p>
            </div>
            <div className="lg:col-span-4">
              <div className="jd-glass-card rounded-2xl p-5">
                <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-jd-blue uppercase">
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  <span>Operations Headquarters</span>
                </div>
                <p className="mt-2 text-base font-extrabold text-jd-deep">{contact.location}</p>
                <p className="mt-1 text-xs text-jd-muted">{contact.businessHours}</p>
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Editorial Feature + Lab Desk Photo */}
      <section className="py-16">
        <Container className="space-y-16">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="space-y-5 lg:col-span-6">
              <SectionHeader
                eyebrow="Our Foundation"
                title="Rooted in Central India’s Agricultural Heartland"
                description="Madhya Pradesh is one of India’s most important grain and oilseed origins. Operating directly from Bhopal enables close oversight of lot selection, cleaning standards, moisture verification, and dispatch readiness."
              />
              <p className="text-sm leading-relaxed text-jd-ink/85 sm:text-base">
                International commodity buyers require predictability: consistent grain grades,
                clear commercial terms, verifiable inspection reports, and disciplined documentation.
                JD Enterprises organizes every export order around transparent specifications rather
                than vague assurances.
              </p>
              <div className="pt-2">
                <Link
                  href="/request-quote"
                  className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-6 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
                >
                  <span>Start a Trade Enquiry</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="jd-3d-frame overflow-hidden rounded-3xl border border-jd-border bg-white p-2.5">
                <img
                  src="/assets/images/hero-commodities.jpg"
                  alt="Rice and soybean export sampling and laboratory moisture bench"
                  className="aspect-[16/10] w-full rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>

          {/* Horizontal Operating Strip (asymmetric visual distinction vs Home grid) */}
          <div className="grid gap-6 md:grid-cols-12">
            <Card surface="ice" className="md:col-span-4">
              <CardContent className="space-y-3 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-jd-blue shadow-xs">
                  <Wheat className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-extrabold text-jd-deep">Focused Commodities</h2>
                <p className="text-sm leading-relaxed text-jd-muted">
                  Concentrated operational depth in Indian Basmati/Non-Basmati Rice and Non-GMO
                  Yellow Soybean.
                </p>
              </CardContent>
            </Card>
            <Card surface="dimensional" className="md:col-span-4">
              <CardContent className="space-y-3 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-jd-ice text-jd-blue">
                  <Globe2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-extrabold text-jd-deep">Cross-Border Orientation</h2>
                <p className="text-sm leading-relaxed text-jd-muted">
                  Structured for buyers in India, the UAE, Gulf Cooperation Council countries, and
                  global import ports.
                </p>
              </CardContent>
            </Card>
            <Card surface="ice" className="md:col-span-4">
              <CardContent className="space-y-3 p-6">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-jd-blue shadow-xs">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="text-base font-extrabold text-jd-deep">Accountable Operations</h2>
                <p className="text-sm leading-relaxed text-jd-muted">
                  Single-point commercial coordination from RFQ and sample alignment through final
                  container delivery.
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Statutory Verification Policy */}
          <div className="rounded-3xl border border-jd-border bg-jd-ice/55 p-6 shadow-card sm:p-8">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-jd-blue shadow-xs">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-2">
                <h2 className="text-lg font-extrabold text-jd-deep">
                  Business Credentials &amp; Verification Policy
                </h2>
                {verifiedCredentials.length > 0 ? (
                  <div className="grid gap-3 pt-2 sm:grid-cols-2 lg:grid-cols-4">
                    {verifiedCredentials.map((cred) => (
                      <div
                        key={cred.key}
                        className="rounded-2xl border border-jd-border bg-white p-3.5 text-xs shadow-xs"
                      >
                        <span className="block font-bold text-jd-deep">{cred.label}</span>
                        <span className="mt-1 block font-mono font-semibold text-jd-blue">
                          {cred.value}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-sm leading-relaxed text-jd-muted">
                    JD Enterprises publishes GST, IEC, APEDA, FSSAI, and statutory trade licenses
                    only after verification and clearance through our compliance settings.
                    Prospective buyers may request official verification dossiers directly at{' '}
                    <a
                      href={`mailto:${contact.email}`}
                      className="font-bold text-jd-blue hover:underline"
                    >
                      {contact.email}
                    </a>
                    .
                  </p>
                )}
              </div>
            </div>
          </div>
        </Container>
      </section>

      {cmsPage?.sections.map((section) => (
        <CmsSectionRenderer
          key={section.sectionId}
          section={section}
          products={products}
          faqs={faqs}
          bootstrap={bootstrap}
        />
      ))}
    </div>
  );
}
