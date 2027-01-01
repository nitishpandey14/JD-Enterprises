import { BRAND_COLORS, COMPANY_INFO } from '@jd/shared';
import {
  CmsSiteSettingsModel,
  type CmsSiteSettingsPayload,
} from '../schemas/cms-site-settings.schema.js';
import { CmsPageModel, type CmsSectionBlock } from '../schemas/cms-page.schema.js';
import { CategoryModel } from '../schemas/category.schema.js';
import { ProductModel } from '../schemas/product.schema.js';
import { MediaAssetModel } from '../schemas/media-asset.schema.js';
import { CmsFaqModel } from '../schemas/cms-faq.schema.js';

export const DEFAULT_SITE_SETTINGS_DATA: CmsSiteSettingsPayload = {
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
    copyrightText: 'JD Enterprises. Bhopal, Madhya Pradesh, India. All rights reserved.',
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
  navigation: [
    { id: 'nav-home', label: 'Home', href: '/', order: 1, enabled: true },
    { id: 'nav-about', label: 'About Us', href: '/about', order: 2, enabled: true },
    {
      id: 'nav-products',
      label: 'Products',
      href: '/products',
      order: 3,
      enabled: true,
      children: [
        { label: 'Rice Details', href: '/products/rice' },
        { label: 'Soybean Details', href: '/products/soybean' },
      ],
    },
    { id: 'nav-quality', label: 'Quality & Sourcing', href: '/quality-sourcing', order: 4, enabled: true },
    { id: 'nav-process', label: 'Export Process', href: '/export-process', order: 5, enabled: true },
    { id: 'nav-markets', label: 'Markets', href: '/markets', order: 6, enabled: true },
    { id: 'nav-contact', label: 'Contact', href: '/contact', order: 7, enabled: true },
  ],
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
  companyCredentials: [
    { key: 'gst', label: 'GST Registration', value: '', verified: false },
    { key: 'iec', label: 'Importer Exporter Code (IEC)', value: '', verified: false },
    { key: 'apeda', label: 'APEDA RCMC', value: '', verified: false },
    { key: 'fssai', label: 'FSSAI Export License', value: '', verified: false },
  ],
};

export const DEFAULT_HOME_SECTIONS: CmsSectionBlock[] = [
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
      stages: [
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
      ],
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

const SYSTEM_PAGES = [
  {
    slug: 'home',
    title: 'Home',
    pageHeading: 'Structured Agricultural Commodity Exports from India to Global Markets',
    subheading:
      'JD Enterprises supplies specification-verified Indian Basmati & Non-Basmati Rice and Non-GMO Yellow Soybean to buyers across India, the UAE, Gulf countries, and international trade hubs.',
    template: 'home' as const,
    sections: DEFAULT_HOME_SECTIONS,
  },
  { slug: 'about', title: 'About Us', pageHeading: 'About JD Enterprises', template: 'standard' as const, sections: [] },
  { slug: 'products', title: 'Products', pageHeading: 'Agricultural Commodities Portfolio', template: 'product_hub' as const, sections: [] },
  { slug: 'products/rice', title: 'Rice Details', pageHeading: 'Indian Basmati & Non-Basmati Rice', template: 'product_hub' as const, sections: [] },
  { slug: 'products/soybean', title: 'Soybean Details', pageHeading: 'Indian Non-GMO Yellow Soybean', template: 'product_hub' as const, sections: [] },
  { slug: 'quality-sourcing', title: 'Quality & Sourcing', pageHeading: 'Quality Control & Ethical Sourcing', template: 'standard' as const, sections: [] },
  { slug: 'export-process', title: 'Export Process', pageHeading: 'Export Process & Documentation', template: 'standard' as const, sections: [] },
  { slug: 'markets', title: 'Markets We Serve', pageHeading: 'Markets & Trade Corridors We Serve', template: 'standard' as const, sections: [] },
  { slug: 'contact', title: 'Contact Us', pageHeading: 'Contact JD Enterprises', template: 'contact' as const, sections: [] },
  { slug: 'request-quote', title: 'Request a Quote', pageHeading: 'Request a Quote (RFQ)', template: 'contact' as const, sections: [] },
  { slug: 'privacy-policy', title: 'Privacy Policy', pageHeading: 'Privacy Policy', template: 'legal' as const, sections: [] },
  { slug: 'terms-conditions', title: 'Terms & Conditions', pageHeading: 'Terms & Conditions', template: 'legal' as const, sections: [] },
];

export async function seedCmsConfig(): Promise<{
  settingsSeeded: boolean;
  pagesCount: number;
  productsCount: number;
}> {
  await CmsSiteSettingsModel.findOneAndUpdate(
    { key: 'global' },
    {
      $setOnInsert: {
        key: 'global',
        draftData: DEFAULT_SITE_SETTINGS_DATA,
        publishedData: DEFAULT_SITE_SETTINGS_DATA,
        status: 'published',
        publishedAt: new Date(),
      },
    },
    { upsert: true, new: true, runValidators: true },
  );

  // Seed default media records for built-in photography
  const builtInMedia = [
    {
      title: 'Commodity Studio Hero',
      folder: 'hero',
      tags: ['hero', 'rice', 'soybean'],
      altText: 'Indian Basmati rice and golden non-GMO soybeans arranged for quality inspection',
      storageKey: 'builtin/hero-commodities.jpg',
      publicUrl: '/assets/images/hero-commodities.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 714222,
    },
    {
      title: '1121 Basmati Rice Export Bag',
      folder: 'products',
      tags: ['rice', 'basmati'],
      altText: 'Indian long-grain Basmati rice in natural burlap export bag with stainless sampling scoop',
      storageKey: 'builtin/rice-export.jpg',
      publicUrl: '/assets/images/rice-export.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 751448,
    },
    {
      title: 'Non-GMO Yellow Soybean',
      folder: 'products',
      tags: ['soybean', 'non-gmo'],
      altText: 'Clean golden-yellow non-GMO Indian soybeans in burlap sack and wood inspection tray',
      storageKey: 'builtin/soybean-export.jpg',
      publicUrl: '/assets/images/soybean-export.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 645890,
    },
    {
      title: 'Container Port Terminal',
      folder: 'logistics',
      tags: ['port', 'shipping', 'containers'],
      altText: 'Containerized grain export maritime port terminal at dusk',
      storageKey: 'builtin/port-logistics.jpg',
      publicUrl: '/assets/images/port-logistics.jpg',
      mimeType: 'image/jpeg',
      sizeBytes: 823472,
    },
  ];

  for (const media of builtInMedia) {
    await MediaAssetModel.findOneAndUpdate(
      { storageKey: media.storageKey },
      { $setOnInsert: { ...media, storageDriver: 'local' } },
      { upsert: true, new: true },
    );
  }

  let pagesCount = 0;
  for (const page of SYSTEM_PAGES) {
    const meta = {
      title: page.title,
      pageHeading: page.pageHeading,
      subheading: 'subheading' in page ? page.subheading : undefined,
      visibility: 'public' as const,
      seo: {
        title: `${page.title} | ${COMPANY_INFO.name}`,
        description: `${page.pageHeading} — JD Enterprises, Bhopal, India.`,
      },
    };
    await CmsPageModel.findOneAndUpdate(
      { slug: page.slug },
      {
        $setOnInsert: {
          slug: page.slug,
          title: page.title,
          pageHeading: page.pageHeading,
          subheading: meta.subheading,
          template: page.template,
          isSystemPage: true,
          draftMeta: meta,
          publishedMeta: meta,
          draftSections: page.sections,
          publishedSections: page.sections,
          status: 'published',
          visibility: 'public',
          publishedAt: new Date(),
          seo: meta.seo,
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    pagesCount += 1;
  }

  // Seed initial published Rice & Soybean products
  const riceCategory = await CategoryModel.findOne({ slug: 'rice' });
  const soybeanCategory = await CategoryModel.findOne({ slug: 'soybean' });
  let productsCount = 0;

  if (riceCategory) {
    await ProductModel.findOneAndUpdate(
      { slug: 'rice' },
      {
        $setOnInsert: {
          name: 'Indian Basmati & Non-Basmati Rice',
          slug: 'rice',
          sku: 'JDE-RICE-EXPORT',
          categoryId: riceCategory._id,
          tagline: 'Extra-long slender grains, Sortex-cleaned for global retail and wholesale trade',
          shortDescription:
            'Export-grade 1121 Basmati (Steam, Creamy Sella, Golden Sella, Raw) and select Non-Basmati varieties sourced directly from Indian milling hubs.',
          description:
            'JD Enterprises supplies consistent, moisture-controlled Indian rice tailored to GCC, UAE, domestic Indian, and international buyer specifications. Every export consignment undergoes Sortex optical cleaning, mechanical grading, and optional third-party pre-shipment inspection prior to container stuffing.',
          origin: 'Madhya Pradesh & Northern Indian Milling Belts, India',
          hsCodeNote: 'HS Chapter 1006 (Confirmed per variety & processing type on quotation)',
          grades: [
            '1121 Steam Basmati',
            '1121 Creamy Sella (Parboiled)',
            '1121 Golden Sella',
            'Sugandha / Sharbati Steam',
            'PR11 / IR64 Non-Basmati',
          ],
          varieties: [
            {
              name: '1121 Steam Basmati',
              grade: 'Grade A Export (99% Purity)',
              grainLength: '8.30 mm – 8.40 mm avg.',
              moistureMax: '12.5% max',
              brokenMax: '1.0% – 2.0% max',
              notes: 'Aromatic extra-long grain preferred across UAE and GCC hospitality & wholesale.',
            },
            {
              name: '1121 Golden Sella Basmati',
              grade: 'Parboiled Export Grade',
              grainLength: '8.30 mm+ avg.',
              moistureMax: '12.5% max',
              brokenMax: '1.0% max',
              notes: 'Firm cooking resilience and golden hue ideal for Middle East catering & bulk trade.',
            },
          ],
          specifications: [
            { key: 'Purity / Varietal Admixture', value: '95% – 99%', unit: 'by grade' },
            { key: 'Moisture Content', value: '12.5% – 13.5%', unit: 'max' },
            { key: 'Broken Grains', value: '1% – 5%', unit: 'max (buyer spec)' },
            { key: 'Foreign Matter', value: 'Nil to 0.1%', unit: 'max' },
          ],
          packagingOptions: [
            '25 kg PP Woven Export Bags',
            '50 kg PP / Natural Jute Bags',
            '10 kg / 5 kg Non-Woven & BOPP Retail Pouches',
            'Private Label Buyer Branding (custom artwork)',
          ],
          moq: {
            quantity: 25,
            unit: 'MT (Metric Tons)',
            containerNote: 'Configurable per order (typically 1 x 20ft FCL ≈ 24–25 MT)',
          },
          images: [
            {
              url: '/assets/images/rice-export.jpg',
              alt: 'Indian long-grain Basmati rice in natural burlap export bag with stainless sampling scoop',
              isPrimary: true,
            },
          ],
          status: 'published',
          visibility: 'public',
          featured: true,
          publishedAt: new Date(),
          seo: {
            title: 'Rice Details — Basmati & Non-Basmati Export | JD Enterprises',
            description:
              'Export specifications, varieties, packaging options, MOQ, and enquiry form for Indian 1121 Basmati and Non-Basmati Rice.',
          },
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    productsCount += 1;
  }

  if (soybeanCategory) {
    await ProductModel.findOneAndUpdate(
      { slug: 'soybean' },
      {
        $setOnInsert: {
          name: 'Indian Non-GMO Yellow Soybean',
          slug: 'soybean',
          sku: 'JDE-SOYBEAN-EXPORT',
          categoryId: soybeanCategory._id,
          tagline:
            'High-protein Madhya Pradesh origin soybeans cleaned for oil extraction and food processing',
          shortDescription:
            'Clean, uniform, non-GMO Indian yellow soybeans sourced from Madhya Pradesh—India’s premier soybean growing belt—for oil millers, feed manufacturers, and food importers.',
          description:
            'Headquartered in Bhopal, Madhya Pradesh, JD Enterprises operates at the heart of India’s primary soybean production region. We supply machine-cleaned Non-GMO yellow soybeans and processed soybean derivatives with strict control over moisture, foreign matter, splits, and protein/oil ratios.',
          origin: 'Madhya Pradesh (Malwa & Bhopal Region), India',
          hsCodeNote: 'HS Chapter 1201 (Whole Soybean) / 2304 (Meal) confirmed on quotation',
          grades: [
            'Non-GMO Whole Yellow Soybean (Machine Cleaned)',
            'Sortex Food-Grade Soybean',
            'FAQ (Fair Average Quality) Milling Grade',
            'Soybean Meal / De-Oiled Cake (On Request)',
          ],
          varieties: [
            {
              name: 'Non-GMO Yellow Soybean (Sortex Food Grade)',
              grade: '99%+ Purity',
              moistureMax: '10.0% – 11.0% max',
              proteinMin: '38% – 40% min',
              notes: 'Double machine-cleaned & Sortex separated for tofu, soy milk, and human food processors.',
            },
            {
              name: 'Non-GMO Yellow Soybean (Milling / FAQ)',
              grade: '98% Purity',
              moistureMax: '11.5% max',
              proteinMin: '36% – 38% min',
              notes: 'Bulk oil-crushing and extraction grade with verified oil yield (18%–20% typical).',
            },
          ],
          specifications: [
            { key: 'Genetic Status', value: 'Non-GMO', unit: 'Indian origin' },
            { key: 'Protein Content', value: '36% – 40%', unit: 'dry basis (whole bean)' },
            { key: 'Oil Content', value: '18% – 20%', unit: 'typical' },
            { key: 'Moisture Content', value: '10% – 11.5%', unit: 'max' },
          ],
          packagingOptions: [
            '50 kg PP Woven Bags',
            '50 kg Natural Jute Bags',
            '1,000 kg / 1,250 kg FIBC Jumbo Bags',
            'Container Bulk Liner (20ft FCL)',
          ],
          moq: {
            quantity: 22,
            unit: 'MT (Metric Tons)',
            containerNote: 'Configurable per order (typically 1 x 20ft FCL ≈ 21–24 MT)',
          },
          images: [
            {
              url: '/assets/images/soybean-export.jpg',
              alt: 'Clean golden-yellow non-GMO Indian soybeans in burlap sack and wood inspection tray',
              isPrimary: true,
            },
          ],
          status: 'published',
          visibility: 'public',
          featured: true,
          publishedAt: new Date(),
          seo: {
            title: 'Soybean Details — Indian Non-GMO Yellow Soybean | JD Enterprises',
            description:
              'Export specifications, protein & oil benchmarks, packaging options, MOQ, and enquiry form for Madhya Pradesh Non-GMO Yellow Soybean.',
          },
        },
      },
      { upsert: true, new: true, runValidators: true },
    );
    productsCount += 1;
  }

  // Seed initial FAQs if none exist yet
  if ((await CmsFaqModel.countDocuments()) === 0) {
    await CmsFaqModel.insertMany([
      {
        question: 'What is the configurable Minimum Order Quantity (MOQ)?',
        answer:
          'Standard containerized MOQs start at 1 x 20ft FCL (approximately 24–25 MT for rice and 21–24 MT for soybeans), configurable per buyer contract.',
        category: 'Orders & MOQ',
        sortOrder: 1,
        isPublished: true,
      },
      {
        question: 'Which Incoterms and destination ports do you support?',
        answer:
          'We regularly quote FOB (Mundra / Nhava Sheva / Pipavav), CIF, CFR, and EXW terms serving India, UAE (Jebel Ali), GCC ports, and global buyers.',
        category: 'Shipping & Terms',
        sortOrder: 2,
        isPublished: true,
      },
      {
        question: 'Can third-party inspection agencies verify the cargo prior to shipment?',
        answer:
          'Yes. Independent pre-shipment quality, moisture, and weight inspection by SGS, Intertek, or Bureau Veritas can be arranged per buyer specification.',
        category: 'Quality Assurance',
        sortOrder: 3,
        isPublished: true,
      },
    ]);
  }

  return { settingsSeeded: true, pagesCount, productsCount };
}
