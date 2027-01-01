import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Badge, Container, LoadingState } from '@jd/ui';
import { RequestQuoteClient } from '@/components/RequestQuoteClient';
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
  return buildCmsPageMetadata('request-quote', {
    title: 'Request a Quote (RFQ)',
    description:
      'Submit an international Request for Quotation (RFQ) for Indian Basmati/Non-Basmati Rice and Non-GMO Yellow Soybean.',
  });
}

export default async function RequestQuotePage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('request-quote'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const cmsPage = pageRes.page;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/85 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative max-w-4xl">
          <Badge tone="ice">Commercial Quotation Studio</Badge>
          <h1 className="mt-4 text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
            {cmsPage?.pageHeading || 'Request a Quote (RFQ)'}
          </h1>
          <p className="mt-3 max-w-2xl text-base text-jd-muted sm:text-lg">
            {cmsPage?.subheading ||
              'Provide commodity grade, container volume, packing weight, and destination port to receive a structured export quotation from JD Enterprises.'}
          </p>
        </Container>
      </section>

      <section className="py-14">
        <Container className="max-w-4xl">
          <Suspense fallback={<LoadingState label="Preparing RFQ form..." />}>
            <RequestQuoteClient />
          </Suspense>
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
