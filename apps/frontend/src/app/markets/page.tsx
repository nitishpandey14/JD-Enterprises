import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight, Globe2, Ship } from 'lucide-react';
import { Badge, Card, CardContent, Container, SectionHeader } from '@jd/ui';
import { TARGET_MARKETS_DATA } from '@/data/catalog';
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
  return buildCmsPageMetadata('markets', {
    title: 'Markets We Serve',
    description:
      'JD Enterprises serves domestic India, UAE, Gulf Cooperation Council (GCC), and international agricultural commodity buyers.',
  });
}

export default async function MarketsPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('markets'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;

  return (
    <div>
      {/* Corridor Masthead paired with 3D Global Logistics Diorama */}
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-br from-white via-jd-ice/80 to-jd-soft/45 py-14 lg:py-18">
        <Container>
          <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-6">
              <Badge tone="ice">Target Markets</Badge>
              <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
                {cmsPage?.pageHeading || 'Markets & Trade Corridors We Serve'}
              </h1>
              <p className="text-base leading-relaxed text-jd-muted sm:text-lg">
                {cmsPage?.subheading ||
                  'Serving wholesale importers, foodservice distributors, oilseed crushers, and institutional buyers across India, the UAE, Gulf countries, and international ports.'}
              </p>
            </div>
            <div className="lg:col-span-6">
              <div className="jd-3d-frame overflow-hidden rounded-3xl border border-white bg-white p-2.5">
                <img
                  src="/assets/images/logistics-3d-global.jpg"
                  alt="3D architectural view of Indian agricultural export sea corridors"
                  className="aspect-[16/10] w-full rounded-2xl object-cover"
                />
              </div>
            </div>
          </div>
        </Container>
      </section>

      <section className="py-16">
        <Container className="space-y-14">
          <div className="grid gap-6 md:grid-cols-2">
            {TARGET_MARKETS_DATA.map((market) => (
              <Card key={market.region} surface="dimensional">
                <CardContent className="space-y-4 p-7">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 text-jd-deep">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-jd-ice text-jd-blue">
                        <Globe2 className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h2 className="text-lg font-extrabold">{market.region}</h2>
                    </div>
                  </div>
                  <p className="text-sm leading-relaxed text-jd-muted">{market.focus}</p>
                  <div className="border-t border-jd-border/70 pt-3 text-xs text-jd-muted">
                    <strong className="text-jd-deep">Primary Ports / Hubs:</strong> {market.ports}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {market.incoterms.map((term) => (
                      <Badge key={term} tone="ice">
                        {term}
                      </Badge>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card surface="ice" className="overflow-hidden">
            <div className="grid lg:grid-cols-12">
              <div className="p-7 sm:p-10 lg:col-span-7">
                <SectionHeader
                  eyebrow="Indian Port Gateways"
                  title="Direct Dispatch via Western & Central Corridors"
                  description="From Bhopal, Madhya Pradesh, containerized export cargo connects cleanly to Nhava Sheva (JNPT), Mundra, and Pipavav sea terminals serving Jebel Ali and GCC ports on frequent weekly sailings."
                />
                <div className="mt-6 flex flex-wrap gap-3">
                  <Link
                    href="/request-quote"
                    className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-3 text-sm font-semibold text-white shadow-card hover:bg-jd-deep"
                  >
                    <span>Discuss Your Destination Port</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <Link
                    href="/export-process"
                    className="inline-flex items-center gap-2 rounded-xl border border-jd-border bg-white px-5 py-3 text-sm font-semibold text-jd-deep shadow-card hover:border-jd-sky"
                  >
                    <Ship className="h-4 w-4 text-jd-blue" />
                    <span>View Logistics Flow</span>
                  </Link>
                </div>
              </div>
              <div className="p-3 lg:col-span-5">
                <img
                  src="/assets/images/port-logistics.jpg"
                  alt="Container port terminal serving international grain trade"
                  className="h-full w-full rounded-2xl object-cover"
                />
              </div>
            </div>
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
