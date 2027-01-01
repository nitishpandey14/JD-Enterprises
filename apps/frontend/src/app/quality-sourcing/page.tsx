import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Microscope,
  PackageCheck,
  ShieldCheck,
} from 'lucide-react';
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
  return buildCmsPageMetadata('quality-sourcing', {
    title: 'Quality & Sourcing',
    description:
      'How JD Enterprises manages Indian commodity procurement, Sortex cleaning, moisture testing, and pre-shipment quality assurance.',
  });
}

const qualityPillars = [
  {
    step: 'Gate 01',
    icon: ClipboardCheck,
    title: 'Lot-Level Procurement Discipline',
    body: 'Commodities are sourced during optimal crop windows from verified Madhya Pradesh and Indian milling centers with traceable batch identifiers.',
  },
  {
    step: 'Gate 02',
    icon: Microscope,
    title: 'Moisture, Purity & Physical Testing',
    body: 'Samples are evaluated for moisture %, broken grains, admixture, foreign matter, damaged/discolored seeds, and protein/oil targets before packing.',
  },
  {
    step: 'Gate 03',
    icon: ShieldCheck,
    title: 'Independent Third-Party Survey Support',
    body: 'At buyer option, SGS, Intertek, or Bureau Veritas surveyors conduct weight verification, sampling, and container stuffing supervision.',
  },
  {
    step: 'Gate 04',
    icon: PackageCheck,
    title: 'Export-Grade Bagging & Fumigation',
    body: 'Clean PP woven, natural jute, BOPP pouches, and FIBC jumbo bags paired with destination-compliant phytosanitary and fumigation preparation.',
  },
] as const;

export default async function QualitySourcingPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('quality-sourcing'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;

  return (
    <div>
      {/* Laboratory & Quality Split Masthead */}
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-br from-white via-jd-ice/75 to-white py-14 lg:py-18">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-6">
              <Badge tone="ice">Quality Assurance Protocol</Badge>
              <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
                {cmsPage?.pageHeading || 'Quality Control & Ethical Sourcing'}
              </h1>
              <p className="text-base leading-relaxed text-jd-muted">
                {cmsPage?.subheading ||
                  'Consistent grain exports depend on disciplined pre-cleaning, optical sorting, and verifiable inspection checkpoints prior to port gate-in.'}
              </p>
              <div className="pt-2">
                <Link
                  href="/request-quote"
                  className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-6 py-3 text-sm font-semibold text-white shadow-card transition-all hover:bg-jd-deep"
                >
                  <span>Request Spec Sheet &amp; Sample</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
            <div className="lg:col-span-6">
              <div className="jd-3d-frame overflow-hidden rounded-3xl border border-jd-border bg-white p-2.5">
                <img
                  src="/assets/images/rice-export.jpg"
                  alt="Sorted Indian Basmati grain sample inspection"
                  className="aspect-[16/10] w-full rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>
        </Container>
      </section>

      {/* Four Sequential Inspection Gates + Sticky Pre-Dispatch Matrix */}
      <section className="py-16">
        <Container className="space-y-14">
          <div className="space-y-5">
            {qualityPillars.map((pillar, idx) => {
              const Icon = pillar.icon;
              return (
                <Card key={pillar.title} surface={idx % 2 === 0 ? 'default' : 'ice'}>
                  <CardContent className="grid gap-4 p-6 sm:grid-cols-12 sm:items-center sm:p-7">
                    <div className="flex items-center gap-4 sm:col-span-5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-jd-blue text-white shadow-card">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div>
                        <span className="font-mono text-xs font-bold text-jd-blue uppercase">
                          {pillar.step}
                        </span>
                        <h2 className="text-lg font-extrabold text-jd-deep">{pillar.title}</h2>
                      </div>
                    </div>
                    <p className="text-sm leading-relaxed text-jd-muted sm:col-span-7">
                      {pillar.body}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          <Card surface="dimensional">
            <CardContent className="grid gap-8 p-6 sm:p-9 lg:grid-cols-12 lg:items-center">
              <div className="space-y-5 lg:col-span-7">
                <SectionHeader
                  eyebrow="Pre-Dispatch Checklist"
                  title="Every Export Lot Passes Structured Checks"
                />
                <ul className="space-y-3 text-sm text-jd-ink">
                  {[
                    'Representative pre-shipment sample retention per container batch',
                    'Sortex color-sorting & magnetic separation verification',
                    'Tare & net weight check on calibrated bagging lines',
                    'Clean dry container inspection (odour, moisture, seal integrity)',
                    'Phytosanitary & fumigation documentation alignment for destination customs',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className="mt-0.5 h-4 w-4 shrink-0 text-jd-blue"
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2">
                  <Link
                    href="/request-quote"
                    className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-3 text-sm font-semibold text-white shadow-card hover:bg-jd-deep"
                  >
                    <span>Request Spec Sheet &amp; Quote</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-2xl border border-jd-border bg-jd-ice p-2">
                  <img
                    src="/assets/images/soybean-export.jpg"
                    alt="Clean graded yellow Non-GMO Indian soybeans ready for moisture inspection"
                    className="aspect-[4/3] w-full rounded-xl object-cover"
                  />
                </div>
              </div>
            </CardContent>
          </Card>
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
