import {
  BRAND_COLORS,
  COMPANY_INFO,
  type CmsHeroSlide,
  type CmsNavItem,
  type CmsSectionBlockView,
  type CmsSiteSettingsData,
  type PublicBusinessCredential,
  type PublicCmsPageView,
  type PublicFaqView,
  type PublicProductView,
} from '@jd/shared';
import {
  PUBLIC_PRODUCTS,
  SITE_NAVIGATION,
  type PublicProduct,
} from '@/data/catalog';

export interface PublicBootstrapData {
  header: CmsSiteSettingsData['header'];
  footer: CmsSiteSettingsData['footer'];
  navigation: CmsNavItem[];
  heroSlider: CmsHeroSlide[];
  themeAndBranding: CmsSiteSettingsData['themeAndBranding'];
  contactAndSocial: CmsSiteSettingsData['contactAndSocial'];
  companyCredentials: PublicBusinessCredential[];
  publishedPages: Array<{
    id: string;
    slug: string;
    title: string;
    template: string;
    isSystemPage: boolean;
    publishedAt: string | null;
  }>;
  publishedAt: string | null;
}

export interface CmsPreviewPayload {
  previewMode: boolean;
  issuedBy: string;
  bootstrap: Omit<PublicBootstrapData, 'publishedPages' | 'publishedAt'>;
  page: PublicCmsPageView;
}

export function getBackendApiBaseUrl(): string {
  const configured =
    process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4000/api/v1';

  const trimmed = configured.replace(/\/+$/, '');
  return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
}

export const FALLBACK_BOOTSTRAP: PublicBootstrapData = {
  header: {
    logoUrl: COMPANY_INFO.defaultLogoPath,
    ctaLabel: 'Request a Quote',
    ctaHref: '/request-quote',
    showTopContactBar: true,
    theme: 'light',
  },
  footer: {
    companyDescription:
      'Agricultural commodities sourcing and international export house headquartered in Bhopal, Madhya Pradesh, India.',
    copyrightText: `${COMPANY_INFO.name}. ${COMPANY_INFO.fullLocation}. All rights reserved.`,
    theme: 'navy',
    quickLinks: [
      { label: 'About JD Enterprises', href: '/about' },
      { label: 'Export Process & Logistics', href: '/export-process' },
      { label: 'Markets We Serve', href: '/markets' },
      { label: 'Request a Quote (RFQ)', href: '/request-quote' },
      { label: 'Contact Trade Desk', href: '/contact' },
    ],
    productLinks: [
      { label: 'All Export Products', href: '/products' },
      { label: 'Basmati & Non-Basmati Rice', href: '/products/rice' },
      { label: 'Indian Non-GMO Soybean', href: '/products/soybean' },
      { label: 'Quality & Sourcing', href: '/quality-sourcing' },
    ],
  },
  navigation: SITE_NAVIGATION.map((item, idx) => ({
    id: `fallback-nav-${idx + 1}`,
    label: item.label,
    href: item.href,
    order: idx + 1,
    enabled: true,
    ...(item.href === '/products'
      ? {
          children: [
            { label: 'Rice Details', href: '/products/rice' },
            { label: 'Soybean Details', href: '/products/soybean' },
          ],
        }
      : {}),
  })),
  heroSlider: [
    {
      id: 'hero-1',
      eyebrow: 'Bhopal, Madhya Pradesh • International Export House',
      heading: 'Structured Agricultural Commodity Exports from India to Global Markets',
      description:
        'JD Enterprises supplies specification-verified Indian Basmati & Non-Basmati Rice and Non-GMO Yellow Soybean to buyers across India, the UAE, Gulf countries, and international trade hubs.',
      desktopImageUrl: '/assets/images/hero-3d-commodities.jpg',
      mobileImageUrl: '/assets/images/hero-3d-commodities.jpg',
      primaryCtaLabel: 'Request a Quote (RFQ)',
      primaryCtaHref: '/request-quote',
      secondaryCtaLabel: 'Explore Commodities',
      secondaryCtaHref: '/products',
      enabled: true,
      order: 1,
    },
  ],
  themeAndBranding: {
    officialLogoUrl: COMPANY_INFO.defaultLogoPath,
    faviconUrl: null,
    primaryBlue: BRAND_COLORS.primaryBlue,
    deepNavy: BRAND_COLORS.deepNavy,
    premiumGold: BRAND_COLORS.premiumGold,
    lightGold: BRAND_COLORS.lightGold,
    background: BRAND_COLORS.background,
    typography: BRAND_COLORS.typography,
    typographyPreset: 'corporate-sans',
    buttonVariant: 'solid-rounded',
  },
  contactAndSocial: {
    companyName: COMPANY_INFO.name,
    location: COMPANY_INFO.fullLocation,
    email: COMPANY_INFO.email,
    phone: COMPANY_INFO.phone,
    businessHours: 'Monday – Saturday, 09:30 – 18:30 IST (UTC +05:30)',
    socialLinks: [],
  },
  companyCredentials: [],
  publishedPages: [],
  publishedAt: null,
};

export const FALLBACK_HOME_SECTIONS: CmsSectionBlockView[] = [
  {
    sectionId: 'home-intro',
    template: 'company_intro',
    variant: 'split-cards',
    enabled: true,
    order: 1,
    backgroundStyle: 'white',
    content: {
      eyebrow: 'About JD Enterprises',
      heading: 'Disciplined Indian Commodity Sourcing Built for Importer Reliability',
      description:
        'Operating out of Bhopal, Madhya Pradesh—at the center of India’s grain and oilseed belt—JD Enterprises manages sourcing, grading, export packing, commercial documentation, and containerized maritime logistics under clear, accountable trade workflows.',
      ctaLabel: 'Read Company Profile & Governance',
      ctaHref: '/about',
    },
  },
  {
    sectionId: 'home-products',
    template: 'product_showcase',
    variant: 'two-column',
    enabled: true,
    order: 2,
    backgroundStyle: 'surface',
    content: {
      eyebrow: 'Core Export Portfolio',
      heading: 'Rice & Soybean Commodities',
      description:
        'Export-ready grades packed to importer specifications with configurable minimum order quantities.',
      ctaLabel: 'View Full Catalogue',
      ctaHref: '/products',
    },
  },
  {
    sectionId: 'home-quality',
    template: 'quality_standards',
    variant: 'dual-tables',
    enabled: true,
    order: 3,
    backgroundStyle: 'white',
    content: {
      eyebrow: 'Technical Benchmarks',
      heading: 'Consistent Grading & Quality Parameters',
      description:
        'Indicative export tolerances verified on lot samples prior to dispatch. Custom buyer specifications are accommodated on contract.',
    },
  },
  {
    sectionId: 'home-sourcing',
    template: 'sourcing_process',
    variant: 'four-step-grid',
    enabled: true,
    order: 4,
    backgroundStyle: 'surface',
    content: {
      eyebrow: 'Supply Chain Discipline',
      heading: 'Sourcing & Procurement Process',
      description:
        'End-to-end control from agricultural collection centers through Sortex grading and export container sealing.',
    },
  },
  {
    sectionId: 'home-markets',
    template: 'global_markets',
    variant: 'dark-corridors',
    enabled: true,
    order: 5,
    backgroundStyle: 'navy',
    content: {
      eyebrow: 'Global Trade Corridors',
      heading: 'Export Capabilities & Target Markets',
      description:
        'Containerized FCL shipments dispatched via Nhava Sheva (JNPT), Mundra, and Pipavav ports under flexible FOB, CIF, and CFR commercial terms.',
      imageUrl: '/assets/images/logistics-3d-global.jpg',
      ctaLabel: 'Explore Regional Export Coverage',
      ctaHref: '/markets',
    },
  },
  {
    sectionId: 'home-workflow',
    template: 'export_process',
    variant: 'six-step-grid',
    enabled: true,
    order: 6,
    backgroundStyle: 'white',
    content: {
      eyebrow: 'Execution Model',
      heading: 'How We Work With International Buyers',
      description:
        'Every export contract moves through structured milestones from initial quote to port arrival.',
      ctaLabel: 'View Full Export Process & Documentation Guide',
      ctaHref: '/export-process',
    },
  },
  {
    sectionId: 'home-why-us',
    template: 'why_choose_us',
    variant: 'pillars',
    enabled: true,
    order: 7,
    backgroundStyle: 'surface',
    content: {
      eyebrow: 'Why JD Enterprises',
      heading: 'Built for International Importer Confidence',
      description:
        'Verified specifications, disciplined documentation, and transparent communication on every container.',
    },
  },
  {
    sectionId: 'home-faqs',
    template: 'faq_list',
    variant: 'accordion',
    enabled: true,
    order: 8,
    backgroundStyle: 'white',
    content: {
      eyebrow: 'Buyer Questions',
      heading: 'Frequently Asked Export Questions',
      description: 'Key answers on minimum order quantities, packaging, inspections, and Incoterms.',
    },
  },
  {
    sectionId: 'home-cta',
    template: 'cta_banner',
    variant: 'blue-highlight',
    enabled: true,
    order: 9,
    backgroundStyle: 'blue',
    content: {
      eyebrow: 'Ready for Next Container Allocation',
      heading: 'Need FOB or CIF Pricing for Rice or Soybean?',
      description:
        'Share your commodity grade, packing weight, volume, and destination port. Our export desk prepares clear, itemized quotations tailored to your import schedule.',
      primaryCtaLabel: 'Request a Quote',
      primaryCtaHref: '/request-quote',
      secondaryCtaLabel: 'Contact Us',
      secondaryCtaHref: '/contact',
    },
  },
  {
    sectionId: 'home-contact',
    template: 'contact_block',
    variant: 'three-cards',
    enabled: true,
    order: 10,
    backgroundStyle: 'white',
    content: {
      heading: 'Trade Desk Contact Information',
    },
  },
];

export function mapApiProductToUiProduct(apiProduct: PublicProductView): PublicProduct {
  const primaryImage =
    apiProduct.images.find((img) => img.isPrimary) ??
    apiProduct.images[0] ?? {
      url: '/assets/images/hero-commodities.jpg',
      alt: apiProduct.name,
      isPrimary: true,
    };

  return {
    id: apiProduct.id,
    slug: apiProduct.slug,
    categorySlug: apiProduct.category?.slug || 'commodity',
    name: apiProduct.name,
    tagline: apiProduct.tagline || apiProduct.shortDescription,
    shortDescription: apiProduct.shortDescription,
    description: apiProduct.description,
    origin: apiProduct.origin,
    hsCodeNote: apiProduct.hsCodeNote || 'HS Classification confirmed on commercial proforma',
    image: primaryImage.url,
    imageAlt: primaryImage.alt || apiProduct.name,
    images: apiProduct.images,
    grades: apiProduct.grades,
    varieties: apiProduct.varieties.map((v) => ({
      name: v.name,
      grade: v.grade,
      grainLength: v.grainLength,
      moistureMax: v.moistureMax,
      brokenMax: v.brokenMax,
      proteinMin: v.proteinMin,
      notes: v.notes ?? '',
    })),
    specifications: apiProduct.specifications,
    packagingOptions: apiProduct.packagingOptions,
    moq: {
      quantity: apiProduct.moq.quantity,
      unit: apiProduct.moq.unit,
      containerNote: apiProduct.moq.containerNote || 'Configurable per buyer contract',
    },
  };
}

export async function fetchPublicBootstrap(): Promise<PublicBootstrapData> {
  try {
    const res = await fetch(`${getBackendApiBaseUrl()}/public/cms/bootstrap`, {
      next: { revalidate: 15, tags: ['cms-bootstrap'] },
    });
    if (!res.ok) return FALLBACK_BOOTSTRAP;
    const json = (await res.json()) as { success?: boolean; data?: PublicBootstrapData };
    if (!json.success || !json.data) return FALLBACK_BOOTSTRAP;
    return json.data;
  } catch {
    return FALLBACK_BOOTSTRAP;
  }
}

export async function fetchPublicPage(
  slug: string,
): Promise<{ page: PublicCmsPageView | null; backendOnline: boolean }> {
  const normalized = slug.replace(/^\/+|\/+$/g, '').toLowerCase() || 'home';
  const encodedPath = normalized
    .split('/')
    .map((part) => encodeURIComponent(part))
    .join('/');
  try {
    const res = await fetch(`${getBackendApiBaseUrl()}/public/cms/pages/${encodedPath}`, {
      next: { revalidate: 15, tags: ['cms-pages', `cms-page:${normalized}`] },
    });
    if (res.status === 404) {
      return { page: null, backendOnline: true };
    }
    if (!res.ok) {
      return { page: null, backendOnline: false };
    }
    const json = (await res.json()) as { success?: boolean; data?: PublicCmsPageView };
    return { page: json.success && json.data ? json.data : null, backendOnline: true };
  } catch {
    return { page: null, backendOnline: false };
  }
}

export async function fetchPublicProducts(options?: {
  category?: string;
  featured?: boolean;
}): Promise<PublicProduct[]> {
  try {
    const params = new URLSearchParams();
    if (options?.category) params.set('category', options.category);
    if (options?.featured) params.set('featured', 'true');
    const qs = params.toString();
    const res = await fetch(
      `${getBackendApiBaseUrl()}/public/products${qs ? `?${qs}` : ''}`,
      { next: { revalidate: 15, tags: ['cms-products'] } },
    );
    if (!res.ok) {
      return [...PUBLIC_PRODUCTS];
    }
    const json = (await res.json()) as { success?: boolean; data?: PublicProductView[] };
    if (!json.success || !Array.isArray(json.data)) {
      return [...PUBLIC_PRODUCTS];
    }
    return json.data.map(mapApiProductToUiProduct);
  } catch {
    return [...PUBLIC_PRODUCTS];
  }
}

export async function fetchPublicProductBySlug(
  slug: string,
): Promise<{ product: PublicProduct | null; backendOnline: boolean }> {
  const cleanSlug = slug.trim().toLowerCase();
  try {
    const res = await fetch(
      `${getBackendApiBaseUrl()}/public/products/${encodeURIComponent(cleanSlug)}`,
      { next: { revalidate: 15, tags: ['cms-products'] } },
    );
    if (res.status === 404) {
      return { product: null, backendOnline: true };
    }
    if (!res.ok) {
      const fb = PUBLIC_PRODUCTS.find((p) => p.slug === cleanSlug) ?? null;
      return { product: fb ?? null, backendOnline: false };
    }
    const json = (await res.json()) as { success?: boolean; data?: PublicProductView };
    if (!json.success || !json.data) {
      return { product: null, backendOnline: true };
    }
    return { product: mapApiProductToUiProduct(json.data), backendOnline: true };
  } catch {
    const fb = PUBLIC_PRODUCTS.find((p) => p.slug === cleanSlug) ?? null;
    return { product: fb ?? null, backendOnline: false };
  }
}

export async function fetchPublicFaqs(): Promise<PublicFaqView[]> {
  try {
    const res = await fetch(`${getBackendApiBaseUrl()}/public/cms/faqs`, {
      next: { revalidate: 15, tags: ['cms-faqs'] },
    });
    if (!res.ok) return [];
    const json = (await res.json()) as { success?: boolean; data?: PublicFaqView[] };
    return json.success && Array.isArray(json.data) ? json.data : [];
  } catch {
    return [];
  }
}

export async function fetchCmsPreview(
  slug: string,
  token: string,
): Promise<{ ok: true; data: CmsPreviewPayload } | { ok: false; message: string }> {
  try {
    const res = await fetch(
      `${getBackendApiBaseUrl()}/public/cms/preview?slug=${encodeURIComponent(slug)}&token=${encodeURIComponent(token)}`,
      { cache: 'no-store' },
    );
    const json = (await res.json()) as {
      success?: boolean;
      data?: CmsPreviewPayload;
      error?: { message?: string };
    };
    if (!res.ok || !json.success || !json.data) {
      return {
        ok: false,
        message: json.error?.message || 'Preview link is invalid or expired',
      };
    }
    return { ok: true, data: json.data };
  } catch {
    return { ok: false, message: 'Unable to reach CMS preview service' };
  }
}
