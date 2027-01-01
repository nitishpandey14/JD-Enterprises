import type { Metadata } from 'next';
import { fetchPublicPage } from '@/lib/cms';

export async function buildCmsPageMetadata(
  slug: string,
  defaults: { title: string; description: string },
): Promise<Metadata> {
  const { page } = await fetchPublicPage(slug);
  if (!page) {
    return defaults;
  }

  return {
    title: page.seo?.title || page.title || defaults.title,
    description: page.seo?.description || page.subheading || defaults.description,
    ...(page.seo?.ogImageUrl ? { openGraph: { images: [page.seo.ogImageUrl] } } : {}),
  };
}
