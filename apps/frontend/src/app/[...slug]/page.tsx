import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Badge, Container } from '@jd/ui';
import { CmsSectionRenderer } from '@/components/CmsSectionRenderer';
import {
  fetchPublicBootstrap,
  fetchPublicFaqs,
  fetchPublicPage,
  fetchPublicProducts,
} from '@/lib/cms';

export const dynamic = 'force-dynamic';

interface DynamicSlugPageProps {
  params: Promise<{ slug: string[] }>;
}

export async function generateMetadata({ params }: DynamicSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const fullSlug = slug.join('/').toLowerCase();
  const { page } = await fetchPublicPage(fullSlug);

  if (!page) {
    return { title: 'Page Not Found' };
  }

  return {
    title: page.seo?.title || page.title,
    description: page.seo?.description || page.subheading,
    ...(page.seo?.ogImageUrl ? { openGraph: { images: [page.seo.ogImageUrl] } } : {}),
  };
}

export default async function DynamicCmsPage({ params }: DynamicSlugPageProps) {
  const { slug } = await params;
  const fullSlug = slug.join('/').toLowerCase();

  const [pageRes, bootstrap, products, faqs] = await Promise.all([
    fetchPublicPage(fullSlug),
    fetchPublicBootstrap(),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  if (!pageRes.page) {
    notFound();
  }

  const page = pageRes.page;

  return (
    <div>
      <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 to-white py-14">
        <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
        <Container className="relative">
          <Badge tone="ice">{page.title}</Badge>
          <h1 className="mt-4 max-w-4xl text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
            {page.pageHeading}
          </h1>
          {page.subheading ? (
            <p className="mt-3 max-w-2xl text-base text-jd-muted sm:text-lg">{page.subheading}</p>
          ) : null}
        </Container>
      </section>

      {page.sections.length > 0 ? (
        page.sections.map((section) => (
          <CmsSectionRenderer
            key={section.sectionId}
            section={section}
            products={products}
            faqs={faqs}
            bootstrap={bootstrap}
          />
        ))
      ) : (
        <section className="py-12">
          <Container>
            <div className="rounded-2xl border border-jd-border bg-jd-ice/50 p-8 text-sm text-jd-muted">
              This page is published and ready for additional content sections from the Website
              Management Visual Builder.
            </div>
          </Container>
        </section>
      )}
    </div>
  );
}
