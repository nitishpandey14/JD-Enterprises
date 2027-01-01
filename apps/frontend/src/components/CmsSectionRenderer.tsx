import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  Globe2,
  Mail,
  MapPin,
  Phone,
  Scale,
  ShieldCheck,
  Ship,
  Wheat,
} from 'lucide-react';
import type { CmsSectionBlockView, PublicFaqView } from '@jd/shared';
import { Badge, Card, CardContent, Container, DataTable, SectionHeader } from '@jd/ui';
import { TARGET_MARKETS_DATA, type PublicProduct } from '@/data/catalog';
import type { PublicBootstrapData } from '@/lib/cms';
import { FaqAccordion } from '@/components/FaqAccordion';
import { HeroSlider } from '@/components/HeroSlider';

interface CmsSectionRendererProps {
  section: CmsSectionBlockView;
  products: PublicProduct[];
  faqs: PublicFaqView[];
  bootstrap: PublicBootstrapData;
}

const DEFAULT_PROCUREMENT_STAGES = [
  {
    step: '01',
    title: 'Origin & Mill Selection',
    detail:
      'Direct grain procurement from Madhya Pradesh and established Indian rice and soybean milling belts based on crop season and buyer spec.',
  },
  {
    step: '02',
    title: 'Cleaning & Optical Sorting',
    detail:
      'Double Sortex color sorting, aspirator cleaning, and precision sieving to eliminate foreign matter and control broken percentages.',
  },
  {
    step: '03',
    title: 'Laboratory & Moisture Audit',
    detail:
      'Lot-level verification of moisture, grain length, protein/oil yield, and optional third-party SGS or Intertek pre-shipment inspection.',
  },
  {
    step: '04',
    title: 'Export Packing & Port Dispatch',
    detail:
      'Moisture-resistant PP woven, natural jute, or buyer-branded pouches stuffed under supervision and dispatched to Indian sea ports.',
  },
];

const DEFAULT_WORKFLOW_STEPS = [
  {
    title: '1. Submit RFQ / Spec',
    desc: 'Share commodity, grade, packing weight, quantity, and destination port.',
  },
  {
    title: '2. Sample & Spec Alignment',
    desc: 'Confirm tolerances, moisture limits, and private-label or neutral bag artwork.',
  },
  {
    title: '3. Formal Quotation',
    desc: 'Receive itemized FOB, CIF, or CFR pricing with validity & payment terms.',
  },
  {
    title: '4. Order & Procurement',
    desc: 'Confirmed proforma triggers lot allocation, milling, and Sortex processing.',
  },
  {
    title: '5. Inspection & Stuffing',
    desc: 'Pre-shipment quality report, phytosanitary treatment, and container sealing.',
  },
  {
    title: '6. Documents & Tracking',
    desc: 'Commercial invoice, packing list, BL, and live shipment milestone visibility.',
  },
];

function backgroundClass(style: CmsSectionBlockView['backgroundStyle']): string {
  switch (style) {
    case 'surface':
      return 'border-y border-jd-border bg-jd-ice/55';
    case 'navy':
      return 'border-y border-jd-border bg-gradient-to-br from-jd-ice via-white to-jd-soft/45';
    case 'blue':
      return 'bg-gradient-to-br from-jd-blue to-jd-deep text-white';
    case 'gold-tint':
      return 'border-y border-jd-sky/40 bg-jd-soft/35';
    case 'white':
    default:
      return 'bg-white';
  }
}

function str(val: unknown, fallback = ''): string {
  return typeof val === 'string' && val.trim().length > 0 ? val : fallback;
}

function resolveShowcaseImage(product: PublicProduct): string {
  if (product.image === '/assets/images/rice-export.jpg') {
    return '/assets/images/rice-3d-showcase.jpg';
  }
  if (product.image === '/assets/images/soybean-export.jpg') {
    return '/assets/images/soybean-3d-showcase.jpg';
  }
  return product.image;
}

export function CmsSectionRenderer({
  section,
  products,
  faqs,
  bootstrap,
}: CmsSectionRendererProps) {
  if (section.enabled === false) {
    return null;
  }

  const c = section.content ?? {};
  const bgCls = backgroundClass(section.backgroundStyle);
  const rice = products.find((p) => p.slug === 'rice' || p.categorySlug === 'rice') ?? products[0];
  const soybean =
    products.find((p) => p.slug === 'soybean' || p.categorySlug === 'soybean') ?? products[1];

  switch (section.template) {
    case 'hero_slider': {
      const customSlides =
        Array.isArray(c.slides) && c.slides.length > 0
          ? (c.slides as PublicBootstrapData['heroSlider'])
          : bootstrap.heroSlider;
      return <HeroSlider slides={customSlides} />;
    }

    case 'company_intro':
    case 'about_overview': {
      const pillars =
        Array.isArray(c.cards) && c.cards.length > 0
          ? (c.cards as Array<{ label: string; title: string; text: string }>)
          : [
              {
                label: 'Headquarters',
                title: bootstrap.contactAndSocial.location,
                text: 'Central Indian sourcing base connected cleanly to western container sea ports.',
              },
              {
                label: 'Initial Programs',
                title: 'Rice & Non-GMO Soybean',
                text: 'Concentrated depth across milling grades, optical sorting, and oilseeds.',
              },
              {
                label: 'Target Corridors',
                title: 'India, UAE, Gulf & Global',
                text: 'Aligned to GCC, Middle East, and international importer documentation norms.',
              },
              {
                label: 'Compliance Model',
                title: 'Verified Records Only',
                text: 'Statutory credentials appear publicly only after official verification.',
              },
            ];

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container>
            <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
              <div className="space-y-5 lg:col-span-5">
                <SectionHeader
                  eyebrow={str(c.eyebrow, 'About JD Enterprises')}
                  title={str(
                    c.heading,
                    'Disciplined Indian Commodity Sourcing Built for Importer Reliability',
                  )}
                  description={str(
                    c.description,
                    'Operating out of Bhopal, Madhya Pradesh—at the center of India’s grain and oilseed belt—JD Enterprises manages sourcing, grading, export packing, and maritime logistics.',
                  )}
                />
                {c.ctaLabel ? (
                  <div className="pt-2">
                    <Link
                      href={str(c.ctaHref, '/about')}
                      className="inline-flex items-center gap-2 rounded-xl border border-jd-border bg-jd-ice px-5 py-3 text-sm font-semibold text-jd-deep shadow-card transition-all hover:-translate-y-0.5 hover:border-jd-sky hover:text-jd-blue"
                    >
                      <span>{str(c.ctaLabel)}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : null}
              </div>

              <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                {pillars.map((item, idx) => (
                  <Card key={`${item.title}-${idx}`} surface="dimensional" className="group">
                    <CardContent className="space-y-3 p-6">
                      <div className="flex items-center justify-between">
                        <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-jd-border bg-jd-ice text-jd-blue transition-colors group-hover:bg-jd-blue group-hover:text-white">
                          {idx === 0 ? (
                            <Building2 className="h-5 w-5" aria-hidden="true" />
                          ) : idx === 1 ? (
                            <Wheat className="h-5 w-5" aria-hidden="true" />
                          ) : idx === 2 ? (
                            <Globe2 className="h-5 w-5" aria-hidden="true" />
                          ) : (
                            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                          )}
                        </div>
                        <span className="font-mono text-xs font-bold text-jd-sky">
                          0{idx + 1}
                        </span>
                      </div>
                      <p className="text-[11px] font-bold tracking-[0.14em] text-jd-blue uppercase">
                        {item.label}
                      </p>
                      <h3 className="text-base font-extrabold text-jd-deep">{item.title}</h3>
                      <p className="text-xs leading-relaxed text-jd-muted">{item.text}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          </Container>
        </section>
      );
    }

    case 'product_showcase':
    case 'featured_products': {
      const showcaseList = products;

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <SectionHeader
                eyebrow={str(c.eyebrow, 'Core Export Portfolio')}
                title={str(c.heading, 'Rice & Soybean Commodities')}
                description={str(
                  c.description,
                  'Export-ready grades packed to importer specifications with configurable minimum order quantities.',
                )}
              />
              <Link
                href={str(c.ctaHref, '/products')}
                className="inline-flex items-center gap-2 rounded-xl border border-jd-border bg-white px-5 py-2.5 text-sm font-semibold text-jd-deep shadow-card transition-all hover:-translate-y-0.5 hover:border-jd-blue hover:text-jd-blue"
              >
                <span>{str(c.ctaLabel, 'View Full Catalogue')}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-8 lg:grid-cols-2">
              {showcaseList.map((product) => (
                <Card
                  key={product.id}
                  surface="dimensional"
                  className="group overflow-hidden"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-jd-ice p-3 pb-0">
                    <div className="h-full w-full overflow-hidden rounded-t-2xl border border-jd-border/70 bg-white">
                      <img
                        src={resolveShowcaseImage(product)}
                        alt={product.imageAlt}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    </div>
                  </div>
                  <CardContent className="space-y-4 p-6 sm:p-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge tone="ice" className="uppercase">
                        {product.categorySlug} Program
                      </Badge>
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-jd-ice px-3 py-1 text-xs font-bold text-jd-deep">
                        <Scale className="h-3.5 w-3.5 text-jd-blue" aria-hidden="true" />
                        MOQ: {product.moq.quantity} {product.moq.unit}
                      </span>
                    </div>
                    <h3 className="text-2xl font-extrabold tracking-tight text-jd-deep">
                      {product.name}
                    </h3>
                    <p className="text-sm leading-relaxed text-jd-muted">
                      {product.shortDescription}
                    </p>
                    <ul className="grid gap-2 pt-1 text-xs font-medium text-jd-ink sm:grid-cols-2">
                      {product.grades.slice(0, 4).map((grade) => (
                        <li key={grade} className="flex items-center gap-2">
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-jd-blue"
                            aria-hidden="true"
                          />
                          <span>{grade}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-3 border-t border-jd-border/70 pt-5">
                      <Link
                        href={`/products/${product.slug}`}
                        className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-2.5 text-sm font-semibold text-white shadow-card transition-all hover:bg-jd-deep"
                      >
                        <span>Specifications &amp; Grades</span>
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                      <Link
                        href={`/request-quote?product=${product.slug}`}
                        className="inline-flex items-center rounded-xl border border-jd-border bg-white px-5 py-2.5 text-sm font-semibold text-jd-deep transition-colors hover:border-jd-sky hover:bg-jd-ice"
                      >
                        Request Quote
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </Container>
        </section>
      );
    }

    case 'quality_standards': {
      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-9">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Technical Benchmarks')}
              title={str(c.heading, 'Consistent Grading & Quality Parameters')}
              description={str(
                c.description,
                'Indicative export tolerances verified on lot samples prior to dispatch.',
              )}
            />
            <div className="grid gap-8 lg:grid-cols-2 [&>*]:min-w-0">
              {rice ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-base font-extrabold text-jd-deep">
                      {rice.name} — Specifications
                    </h3>
                    <Link
                      href={`/products/${rice.slug}`}
                      className="text-xs font-bold text-jd-blue hover:underline"
                    >
                      All {rice.varieties.length} varieties &rarr;
                    </Link>
                  </div>
                  <DataTable
                    columns={[
                      {
                        key: 'key',
                        header: 'Parameter',
                        render: (r) => <span className="font-bold text-jd-deep">{r.key}</span>,
                      },
                      { key: 'value', header: 'Standard Spec', render: (r) => r.value },
                    ]}
                    rows={rice.specifications.slice(0, 4)}
                    keyExtractor={(r) => r.key}
                  />
                </div>
              ) : null}

              {soybean ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-base font-extrabold text-jd-deep">
                      {soybean.name} — Specifications
                    </h3>
                    <Link
                      href={`/products/${soybean.slug}`}
                      className="text-xs font-bold text-jd-blue hover:underline"
                    >
                      Full spec table &rarr;
                    </Link>
                  </div>
                  <DataTable
                    columns={[
                      {
                        key: 'key',
                        header: 'Parameter',
                        render: (r) => <span className="font-bold text-jd-deep">{r.key}</span>,
                      },
                      { key: 'value', header: 'Standard Spec', render: (r) => r.value },
                    ]}
                    rows={soybean.specifications.slice(0, 4)}
                    keyExtractor={(r) => r.key}
                  />
                </div>
              ) : null}
            </div>
          </Container>
        </section>
      );
    }

    case 'sourcing_process': {
      const stages =
        Array.isArray(c.stages) && c.stages.length > 0
          ? (c.stages as Array<{ step: string; title: string; detail: string }>)
          : DEFAULT_PROCUREMENT_STAGES;

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-10">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Supply Chain Discipline')}
              title={str(c.heading, 'Sourcing & Procurement Process')}
              description={str(
                c.description,
                'End-to-end control from agricultural collection centers through Sortex grading and export container sealing.',
              )}
            />
            <div className="relative grid gap-6 md:grid-cols-2 lg:grid-cols-4">
              {stages.map((stage) => (
                <Card key={stage.step} surface="dimensional" className="relative h-full">
                  <CardContent className="space-y-3.5 p-6">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-jd-blue to-jd-deep text-xs font-extrabold text-white shadow-card">
                      {stage.step}
                    </span>
                    <h3 className="text-base font-extrabold text-jd-deep">{stage.title}</h3>
                    <p className="text-sm leading-relaxed text-jd-muted">{stage.detail}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </Container>
        </section>
      );
    }

    case 'global_markets': {
      const imgUrl = str(c.imageUrl, '/assets/images/logistics-3d-global.jpg');
      const resolvedCorridorImg =
        imgUrl === '/assets/images/port-logistics.jpg'
          ? '/assets/images/logistics-3d-global.jpg'
          : imgUrl;

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container>
            <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
              <div className="space-y-6 lg:col-span-6">
                <SectionHeader
                  eyebrow={str(c.eyebrow, 'Global Trade Corridors')}
                  title={str(c.heading, 'Export Capabilities & Target Markets')}
                  description={str(
                    c.description,
                    'Containerized FCL shipments dispatched via Nhava Sheva (JNPT), Mundra, and Pipavav ports under flexible FOB, CIF, and CFR commercial terms.',
                  )}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  {TARGET_MARKETS_DATA.map((m) => (
                    <div
                      key={m.region}
                      className="rounded-2xl border border-jd-border bg-white/95 p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-elevated"
                    >
                      <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                        {m.incoterms.join(' • ')}
                      </p>
                      <h3 className="mt-1 text-base font-extrabold text-jd-deep">{m.region}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-jd-muted">{m.focus}</p>
                      <p className="mt-2 border-t border-jd-border/60 pt-2 text-[11px] font-semibold text-jd-deep">
                        {m.ports}
                      </p>
                    </div>
                  ))}
                </div>
                {c.ctaLabel ? (
                  <div>
                    <Link
                      href={str(c.ctaHref, '/markets')}
                      className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
                    >
                      <span>{str(c.ctaLabel)}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : null}
              </div>

              <div className="lg:col-span-6">
                <div className="jd-3d-frame overflow-hidden rounded-3xl border border-white bg-white p-3">
                  <img
                    src={resolvedCorridorImg}
                    alt="3D architectural view of Indian export grain terminal and container shipping corridors"
                    className="aspect-[4/3] w-full rounded-2xl object-cover"
                  />
                </div>
              </div>
            </div>
          </Container>
        </section>
      );
    }

    case 'export_process': {
      const steps =
        Array.isArray(c.steps) && c.steps.length > 0
          ? (c.steps as Array<{ title: string; desc: string }>)
          : DEFAULT_WORKFLOW_STEPS;

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-9">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Execution Model')}
              title={str(c.heading, 'How We Work With International Buyers')}
              description={str(
                c.description,
                'Every export contract moves through structured milestones from initial quote to port arrival.',
              )}
            />
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {steps.map((step) => (
                <Card key={step.title} surface="default" className="border-l-4 border-l-jd-blue">
                  <CardContent className="space-y-2 p-6">
                    <div className="flex items-center gap-2 text-jd-blue">
                      <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
                      <h3 className="text-base font-extrabold text-jd-deep">{step.title}</h3>
                    </div>
                    <p className="text-sm leading-relaxed text-jd-muted">{step.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {c.ctaLabel ? (
              <div className="pt-2">
                <Link
                  href={str(c.ctaHref, '/export-process')}
                  className="inline-flex items-center gap-2 text-sm font-bold text-jd-blue hover:text-jd-deep"
                >
                  <span>{str(c.ctaLabel)}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            ) : null}
          </Container>
        </section>
      );
    }

    case 'why_choose_us': {
      const cards =
        Array.isArray(c.pillars) && c.pillars.length > 0
          ? (c.pillars as Array<{ title: string; detail: string }>)
          : [
              {
                title: 'Origin-Direct Sourcing Discipline',
                detail:
                  'Procured directly across Madhya Pradesh oilseed hubs and certified Indian rice milling belts.',
              },
              {
                title: 'Verifiable Quality Parameters',
                detail:
                  'Transparent specifications across moisture, purity, broken tolerance, and third-party lab inspection support.',
              },
              {
                title: 'Documentation Precision',
                detail:
                  'Commercial Invoices, Packing Lists, Certificates of Origin, and Phytosanitary workflows managed systematically.',
              },
            ];

      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-9">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Why JD Enterprises')}
              title={str(c.heading, 'Built for International Importer Confidence')}
              description={str(
                c.description,
                'Verified specifications, disciplined documentation, and transparent communication on every container.',
              )}
            />
            <div className="grid gap-6 md:grid-cols-3">
              {cards.map((card, i) => (
                <Card key={`${card.title}-${i}`} surface="dimensional">
                  <CardContent className="space-y-3 p-6">
                    <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-jd-ice text-jd-blue">
                      {i === 0 ? (
                        <Ship className="h-5 w-5" aria-hidden="true" />
                      ) : i === 1 ? (
                        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <FileCheck2 className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <h3 className="text-base font-extrabold text-jd-deep">{card.title}</h3>
                    <p className="text-sm leading-relaxed text-jd-muted">{card.detail}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
            {bootstrap.companyCredentials.length > 0 ? (
              <div className="grid gap-4 rounded-2xl border border-jd-border bg-white p-5 shadow-card sm:grid-cols-2 lg:grid-cols-4">
                {bootstrap.companyCredentials.map((cred) => (
                  <div key={cred.key} className="text-xs">
                    <span className="font-bold text-jd-deep">{cred.label}</span>
                    <p className="mt-0.5 font-mono font-semibold text-jd-blue">{cred.value}</p>
                  </div>
                ))}
              </div>
            ) : null}
          </Container>
        </section>
      );
    }

    case 'faq_list': {
      return (
        <section id={section.sectionId} className={`py-16 lg:py-20 ${bgCls}`}>
          <Container className="space-y-9">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Buyer Questions')}
              title={str(c.heading, 'Frequently Asked Export Questions')}
              description={str(
                c.description,
                'Key answers on minimum order quantities, packaging, inspections, and Incoterms.',
              )}
            />
            <FaqAccordion faqs={faqs} />
          </Container>
        </section>
      );
    }

    case 'cta_banner': {
      return (
        <section id={section.sectionId} className="py-16 lg:py-20">
          <Container>
            <div className="relative overflow-hidden rounded-3xl border border-jd-border bg-gradient-to-br from-jd-ice via-white to-jd-soft/65 px-7 py-12 shadow-elevated sm:px-12 lg:flex lg:items-center lg:justify-between lg:gap-10">
              <div
                className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-jd-sky/25 blur-2xl"
                aria-hidden="true"
              />
              <div className="relative max-w-2xl space-y-3">
                <p className="text-[11px] font-bold tracking-[0.16em] text-jd-blue uppercase">
                  {str(c.eyebrow, 'Ready for Next Container Allocation')}
                </p>
                <h2 className="text-2xl font-extrabold tracking-tight text-jd-deep sm:text-3xl">
                  {str(c.heading, 'Need FOB or CIF Pricing for Rice or Soybean?')}
                </h2>
                <p className="text-sm text-jd-muted sm:text-base">
                  {str(
                    c.description,
                    'Share your commodity grade, packing weight, volume, and destination port.',
                  )}
                </p>
              </div>
              <div className="relative mt-6 flex flex-wrap gap-3 lg:mt-0 lg:shrink-0">
                <Link
                  href={str(c.primaryCtaHref, '/request-quote')}
                  className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-6 py-3.5 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
                >
                  <span>{str(c.primaryCtaLabel, 'Request a Quote')}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {c.secondaryCtaLabel ? (
                  <Link
                    href={str(c.secondaryCtaHref, '/contact')}
                    className="inline-flex items-center rounded-xl border border-jd-border bg-white px-6 py-3.5 text-sm font-semibold text-jd-deep shadow-card transition-colors hover:border-jd-sky hover:bg-jd-ice"
                  >
                    <span>{str(c.secondaryCtaLabel)}</span>
                  </Link>
                ) : null}
              </div>
            </div>
          </Container>
        </section>
      );
    }

    case 'contact_block': {
      return (
        <section id={section.sectionId} className={`py-14 ${bgCls}`}>
          <Container>
            {c.heading ? (
              <h2 className="mb-6 text-2xl font-extrabold tracking-tight text-jd-deep">
                {str(c.heading)}
              </h2>
            ) : null}
            <div className="grid gap-6 md:grid-cols-3">
              <Card surface="dimensional">
                <CardContent className="flex items-start gap-3.5 p-6">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                    <MapPin className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                      Head Office
                    </p>
                    <p className="mt-1 text-sm font-bold text-jd-deep">
                      {bootstrap.contactAndSocial.companyName}
                    </p>
                    <p className="text-sm text-jd-muted">
                      {bootstrap.contactAndSocial.location}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card surface="dimensional">
                <CardContent className="flex items-start gap-3.5 p-6">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                    <Phone className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                      Phone / WhatsApp
                    </p>
                    <a
                      href={`tel:${bootstrap.contactAndSocial.phone.replace(/\s+/g, '')}`}
                      className="mt-1 block text-sm font-bold text-jd-deep hover:text-jd-blue hover:underline"
                    >
                      {bootstrap.contactAndSocial.phone}
                    </a>
                    <p className="mt-0.5 text-xs text-jd-muted">
                      {bootstrap.contactAndSocial.businessHours}
                    </p>
                  </div>
                </CardContent>
              </Card>
              <Card surface="dimensional">
                <CardContent className="flex items-start gap-3.5 p-6">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                    <Mail className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-[11px] font-bold tracking-wider text-jd-blue uppercase">
                      Official Trade Email
                    </p>
                    <a
                      href={`mailto:${bootstrap.contactAndSocial.email}`}
                      className="mt-1 block break-all text-sm font-bold text-jd-deep hover:text-jd-blue hover:underline"
                    >
                      {bootstrap.contactAndSocial.email}
                    </a>
                    <p className="mt-0.5 text-xs text-jd-muted">
                      RFQs, specifications &amp; commercial queries
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </Container>
        </section>
      );
    }

    case 'spec_table': {
      const rows = Array.isArray(c.rows)
        ? (c.rows as Array<{ parameter: string; value: string; notes?: string }>)
        : [];
      return (
        <section id={section.sectionId} className={`py-14 ${bgCls}`}>
          <Container className="space-y-6">
            <SectionHeader
              eyebrow={str(c.eyebrow, 'Specifications')}
              title={str(c.heading, 'Commodity Specifications')}
              description={str(c.description, '')}
            />
            {rows.length > 0 ? (
              <DataTable
                columns={[
                  {
                    key: 'parameter',
                    header: 'Parameter',
                    render: (r) => <span className="font-bold text-jd-deep">{r.parameter}</span>,
                  },
                  { key: 'value', header: 'Specification', render: (r) => r.value },
                  { key: 'notes', header: 'Notes', render: (r) => r.notes ?? '—' },
                ]}
                rows={rows}
                keyExtractor={(r) => r.parameter}
              />
            ) : null}
          </Container>
        </section>
      );
    }

    case 'rich_text_section':
    default: {
      const paragraphs = Array.isArray(c.paragraphs)
        ? (c.paragraphs as unknown[]).map((p) => String(p))
        : typeof c.body === 'string' && c.body.trim()
          ? c.body.split('\n\n')
          : [];
      const bullets = Array.isArray(c.bullets)
        ? (c.bullets as unknown[]).map((b) => String(b))
        : [];
      const imageUrl = str(c.imageUrl);
      const isBlueBlock = section.backgroundStyle === 'blue';

      return (
        <section id={section.sectionId} className={`py-14 lg:py-16 ${bgCls}`}>
          <Container>
            <div className={imageUrl ? 'grid gap-10 lg:grid-cols-12 lg:items-center' : 'space-y-5'}>
              <div className={imageUrl ? 'space-y-4 lg:col-span-7' : 'space-y-4'}>
                {isBlueBlock ? (
                  <div className="max-w-3xl">
                    {str(c.eyebrow) ? (
                      <p className="text-xs font-bold tracking-[0.16em] text-jd-soft uppercase">
                        {str(c.eyebrow)}
                      </p>
                    ) : null}
                    <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                      {str(c.heading, section.template.replace(/_/g, ' '))}
                    </h2>
                    {str(c.description) ? (
                      <p className="mt-3 text-base leading-relaxed text-jd-ice">
                        {str(c.description)}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <SectionHeader
                    eyebrow={str(c.eyebrow)}
                    title={str(c.heading, section.template.replace(/_/g, ' '))}
                    description={str(c.description)}
                  />
                )}
                {paragraphs.map((p, idx) => (
                  <p
                    key={idx}
                    className={`text-sm leading-relaxed sm:text-base ${
                      isBlueBlock ? 'text-jd-ice/90' : 'text-jd-ink/85'
                    }`}
                  >
                    {p}
                  </p>
                ))}
                {bullets.length > 0 ? (
                  <ul className="space-y-2.5 pt-1 text-sm">
                    {bullets.map((b, idx) => (
                      <li key={idx} className="flex items-start gap-2.5">
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isBlueBlock ? 'text-jd-soft' : 'text-jd-blue'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {c.ctaLabel ? (
                  <div className="pt-2">
                    <Link
                      href={str(c.ctaHref, '/contact')}
                      className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold transition-all ${
                        isBlueBlock
                          ? 'bg-white text-jd-deep hover:bg-jd-ice'
                          : 'bg-jd-blue text-white shadow-card hover:bg-jd-deep'
                      }`}
                    >
                      <span>{str(c.ctaLabel)}</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                ) : null}
              </div>

              {imageUrl ? (
                <div className="lg:col-span-5">
                  <div className="jd-3d-frame overflow-hidden rounded-3xl border border-jd-border bg-white p-2">
                    <img
                      src={imageUrl}
                      alt={str(c.heading, 'JD Enterprises')}
                      className="aspect-[4/3] w-full rounded-2xl object-cover"
                    />
                  </div>
                </div>
              ) : null}
            </div>
          </Container>
        </section>
      );
    }
  }
}
