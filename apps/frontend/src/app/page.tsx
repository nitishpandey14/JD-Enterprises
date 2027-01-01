import type { Metadata } from 'next';
import { CmsSectionRenderer } from '@/components/CmsSectionRenderer';
import { HeroSlider } from '@/components/HeroSlider';
import {
  FALLBACK_HOME_SECTIONS,
  fetchPublicBootstrap,
  fetchPublicFaqs,
  fetchPublicPage,
  fetchPublicProducts,
} from '@/lib/cms';

export const dynamic = 'force-dynamic';

const DEFAULT_HERO_HEADING =
  'Structured Agricultural Commodity Exports from India to Global Markets';
const DEFAULT_HERO_SUBHEADING =
  'JD Enterprises supplies specification-verified Indian Basmati & Non-Basmati Rice and Non-GMO Yellow Soybean to buyers across India, the UAE, Gulf countries, and international trade hubs.';

export async function generateMetadata(): Promise<Metadata> {
  const { page } = await fetchPublicPage('home');
  if (!page) {
    return {
      title: 'JD Enterprises | International Agricultural Commodities Export',
    };
  }
  return {
    title: page.seo?.title || page.title,
    description: page.seo?.description || page.subheading,
    ...(page.seo?.ogImageUrl ? { openGraph: { images: [page.seo.ogImageUrl] } } : {}),
  };
}

export default async function HomePage() {
  const [bootstrap, pageRes, products, faqs] = await Promise.all([
    fetchPublicBootstrap(),
    fetchPublicPage('home'),
    fetchPublicProducts(),
    fetchPublicFaqs(),
  ]);

  const homePage = pageRes.page;
  const sections =
    homePage && homePage.sections.length > 0 ? homePage.sections : FALLBACK_HOME_SECTIONS;

  const firstSlide = bootstrap.heroSlider[0];
  const slideHeadingDefault = !firstSlide || firstSlide.heading === DEFAULT_HERO_HEADING;
  const pageHeadingCustomized = Boolean(
    homePage?.pageHeading && homePage.pageHeading !== DEFAULT_HERO_HEADING,
  );

  let headingOverride: string | undefined;
  if (homePage?.pageHeading && pageHeadingCustomized) {
    if (slideHeadingDefault) {
      headingOverride = homePage.pageHeading;
    } else if (homePage.publishedAt && bootstrap.publishedAt) {
      if (new Date(homePage.publishedAt).getTime() > new Date(bootstrap.publishedAt).getTime()) {
        headingOverride = homePage.pageHeading;
      }
    }
  }

  const slideSubheadingDefault =
    !firstSlide || firstSlide.description === DEFAULT_HERO_SUBHEADING;
  const subheadingOverride =
    homePage?.subheading &&
    homePage.subheading !== DEFAULT_HERO_SUBHEADING &&
    slideSubheadingDefault
      ? homePage.subheading
      : undefined;

  const hasExplicitHeroSection = sections.some((s) => s.template === 'hero_slider');

  return (
    <div>
      {!hasExplicitHeroSection ? (
        <HeroSlider
          slides={bootstrap.heroSlider}
          headingOverride={headingOverride}
          subheadingOverride={subheadingOverride}
        />
      ) : null}

      {sections.map((section) => (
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
