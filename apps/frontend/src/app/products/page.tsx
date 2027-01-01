import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { Badge, Container } from '@jd/ui';
import { ProductCatalogClient } from '@/components/ProductCatalogClient';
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
  return buildCmsPageMetadata('products', {
    title: 'Products',
    description:
      'Explore export-grade Indian Basmati & Non-Basmati Rice and Non-GMO Yellow Soybean supplied by JD Enterprises.',
  });
}

export default async function ProductsPage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('products'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 via-jd-ice/40 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="space-y-3">
            <Badge tone="ice">Export Catalogue</Badge>
            <h1 className="text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
              {cmsPage?.pageHeading || 'Agricultural Commodities Portfolio'}
            </h1>
            <p className="max-w-2xl text-base text-jd-muted">
              {cmsPage?.subheading ||
                'Select a commodity below to review indicative export grades, packaging options, origin, and configurable minimum order quantities.'}
            </p>
          </div>
          <Link
            href="/request-quote"
            className="inline-flex items-center gap-2 rounded-xl bg-jd-blue px-5 py-3 text-sm font-semibold text-white shadow-card transition-all hover:-translate-y-0.5 hover:bg-jd-deep"
          >
            <span>Request Custom Grade RFQ</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </Container>
      </section>

      <section className="py-14">
        <Container>
          <ProductCatalogClient products={products} />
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
