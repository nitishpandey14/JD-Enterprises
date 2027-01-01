import type { Metadata } from 'next';
import Link from 'next/link';
import { AlertTriangle, Eye } from 'lucide-react';
import { Badge, Container } from '@jd/ui';
import { CmsSectionRenderer } from '@/components/CmsSectionRenderer';
import { HeroSlider } from '@/components/HeroSlider';
import { ThemeStyleInjector } from '@/components/ThemeStyleInjector';
import {
  fetchCmsPreview,
  fetchPublicFaqs,
  fetchPublicProducts,
  type PublicBootstrapData,
} from '@/lib/cms';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Draft Preview',
  robots: { index: false, follow: false },
};

interface PreviewPageProps {
  searchParams: Promise<{ slug?: string; token?: string }>;
}

export default async function CmsPreviewPage({ searchParams }: PreviewPageProps) {
  const sp = await searchParams;
  const slug = sp.slug || 'home';
  const token = sp.token || '';

  if (!token) {
    return (
      <section className="py-16">
        <Container className="max-w-xl">
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-6 text-amber-900">
            <div className="flex items-center gap-2 font-bold">
              <AlertTriangle className="h-5 w-5" />
              <span>Preview Token Required</span>
            </div>
            <p className="mt-2 text-sm">
              Draft content is private and requires a valid administrator preview token generated
              from the Admin Panel Website Management console.
            </p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-jd-blue px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Live Website
            </Link>
          </div>
        </Container>
      </section>
    );
  }

  const [previewRes, products, faqs] = await Promise.all([
    fetchCmsPreview(slug, token),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  if (!previewRes.ok) {
    return (
      <section className="py-16">
        <Container className="max-w-xl">
          <div className="rounded-lg border border-red-300 bg-red-50 p-6 text-red-900">
            <h1 className="text-lg font-bold">Preview Access Denied</h1>
            <p className="mt-2 text-sm">{previewRes.message}</p>
            <Link
              href="/"
              className="mt-4 inline-block rounded-xl bg-jd-blue px-4 py-2 text-xs font-semibold text-white"
            >
              Return to Live Website
            </Link>
          </div>
        </Container>
      </section>
    );
  }

  const { page, issuedBy, bootstrap: draftBoot } = previewRes.data;
  const fullBootstrap: PublicBootstrapData = {
    ...draftBoot,
    publishedPages: [],
    publishedAt: null,
  };

  return (
    <div>
      <ThemeStyleInjector branding={fullBootstrap.themeAndBranding} />
      <div className="border-b border-amber-300 bg-amber-100 px-4 py-3 text-amber-950">
        <Container className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-semibold">
            <Eye className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>
              UNPUBLISHED DRAFT PREVIEW ({page.title} • /{page.slug === 'home' ? '' : page.slug})
            </span>
          </div>
          <span>Authorized preview session for {issuedBy}</span>
        </Container>
      </div>

      {page.slug === 'home' ? (
        <HeroSlider
          slides={fullBootstrap.heroSlider}
          headingOverride={page.pageHeading}
          subheadingOverride={page.subheading}
        />
      ) : (
        <section className="relative overflow-hidden border-b border-jd-border bg-gradient-to-b from-jd-ice/80 to-white py-14">
          <div className="jd-surface-grid pointer-events-none absolute inset-0 opacity-45" aria-hidden="true" />
          <Container className="relative">
            <Badge tone="ice">Draft Preview &bull; {page.title}</Badge>
            <h1 className="mt-4 max-w-4xl text-3xl font-extrabold tracking-[-0.03em] text-jd-deep sm:text-5xl">
              {page.pageHeading}
            </h1>
            {page.subheading ? (
              <p className="mt-3 max-w-2xl text-base text-jd-muted sm:text-lg">{page.subheading}</p>
            ) : null}
          </Container>
        </section>
      )}

      {page.sections.map((section) => (
        <CmsSectionRenderer
          key={section.sectionId}
          section={section}
          products={products}
          faqs={faqs}
          bootstrap={fullBootstrap}
        />
      ))}
    </div>
  );
}
