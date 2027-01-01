import {
  COMPANY_INFO,
  filterVerifiedCredentials,
  type BusinessCredential,
  type PublicBusinessCredential,
} from '@jd/shared';

export interface ProductSpecificationItem {
  key: string;
  value: string;
  unit?: string;
}

export interface ProductVarietyOption {
  name: string;
  grade: string;
  grainLength?: string;
  moistureMax: string;
  brokenMax?: string;
  proteinMin?: string;
  notes: string;
}

export interface PublicProduct {
  id: string;
  slug: string;
  categorySlug: string;
  name: string;
  tagline: string;
  shortDescription: string;
  description: string;
  origin: string;
  hsCodeNote: string;
  image: string;
  imageAlt: string;
  images?: Array<{
    mediaAssetId?: string | null;
    url: string;
    alt: string;
    isPrimary: boolean;
  }>;
  grades: string[];
  varieties: ProductVarietyOption[];
  specifications: ProductSpecificationItem[];
  packagingOptions: string[];
  moq: {
    quantity: number;
    unit: string;
    containerNote: string;
  };
}

/**
 * Default statutory credentials structure.
 * All unverified items stay `verified: false` with empty values so nothing
 * unverified or fabricated is ever displayed publicly (overridden by MongoDB CMS in Phase 5).
 */
export const DEFAULT_CREDENTIALS: readonly BusinessCredential[] = [
  { key: 'gst', label: 'GST Registration', value: '', verified: false },
  { key: 'iec', label: 'Importer Exporter Code (IEC)', value: '', verified: false },
  { key: 'apeda', label: 'APEDA RCMC', value: '', verified: false },
  { key: 'fssai', label: 'FSSAI Export License', value: '', verified: false },
];

export function getPublicVerifiedCredentials(): PublicBusinessCredential[] {
  return filterVerifiedCredentials(DEFAULT_CREDENTIALS);
}

export const PUBLIC_PRODUCTS: readonly PublicProduct[] = [
  {
    id: 'prod-rice',
    slug: 'rice',
    categorySlug: 'rice',
    name: 'Indian Basmati & Non-Basmati Rice',
    tagline: 'Extra-long slender grains, Sortex-cleaned for global retail and wholesale trade',
    shortDescription:
      'Export-grade 1121 Basmati (Steam, Creamy Sella, Golden Sella, Raw) and select Non-Basmati varieties sourced directly from Indian milling hubs.',
    description:
      'JD Enterprises supplies consistent, moisture-controlled Indian rice tailored to GCC, UAE, domestic Indian, and international buyer specifications. Every export consignment undergoes Sortex optical cleaning, mechanical grading, and optional third-party pre-shipment inspection prior to container stuffing.',
    origin: 'Madhya Pradesh & Northern Indian Milling Belts, India',
    hsCodeNote: 'HS Chapter 1006 (Confirmed per variety & processing type on quotation)',
    image: '/assets/images/rice-3d-showcase.jpg',
    imageAlt: 'Indian long-grain Basmati rice in studio porcelain and glass vessel beside export grain pouch',
    images: [
      {
        url: '/assets/images/rice-3d-showcase.jpg',
        alt: '3D studio showcase of Indian extra-long Basmati rice and woven pouch',
        isPrimary: true,
      },
      {
        url: '/assets/images/rice-export.jpg',
        alt: 'Physical sampling bag of export-grade Basmati rice grains',
        isPrimary: false,
      },
    ],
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
      {
        name: '1121 Creamy / White Sella',
        grade: 'Parboiled Export Grade',
        grainLength: '8.25 mm+ avg.',
        moistureMax: '12.5% max',
        brokenMax: '1.5% max',
        notes: 'Uniform white parboiled grain with high elongation ratio upon cooking.',
      },
      {
        name: 'IR64 / PR11 Non-Basmati',
        grade: '5% / 25% Broken Configurable',
        grainLength: '6.00 mm – 6.90 mm',
        moistureMax: '13.5% max',
        brokenMax: '5% max (configurable)',
        notes: 'Cost-effective parboiled or raw white rice for volume institutional & import markets.',
      },
    ],
    specifications: [
      { key: 'Purity / Varietal Admixture', value: '95% – 99%', unit: 'by grade' },
      { key: 'Moisture Content', value: '12.5% – 13.5%', unit: 'max' },
      { key: 'Broken Grains', value: '1% – 5%', unit: 'max (buyer spec)' },
      { key: 'Foreign Matter', value: 'Nil to 0.1%', unit: 'max' },
      { key: 'Damage / Discolored', value: '0.5% – 1.0%', unit: 'max' },
      { key: 'Sortex Cleaning', value: '100% Double Sortex', unit: 'optional silky polish' },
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
  },
  {
    id: 'prod-soybean',
    slug: 'soybean',
    categorySlug: 'soybean',
    name: 'Indian Non-GMO Yellow Soybean',
    tagline: 'High-protein Madhya Pradesh origin soybeans cleaned for oil extraction and food processing',
    shortDescription:
      'Clean, uniform, non-GMO Indian yellow soybeans sourced from Madhya Pradesh—India’s premier soybean growing belt—for oil millers, feed manufacturers, and food importers.',
    description:
      'Headquartered in Bhopal, Madhya Pradesh, JD Enterprises operates at the heart of India’s primary soybean production region. We supply machine-cleaned Non-GMO yellow soybeans and processed soybean derivatives with strict control over moisture, foreign matter, splits, and protein/oil ratios.',
    origin: 'Madhya Pradesh (Malwa & Bhopal Region), India',
    hsCodeNote: 'HS Chapter 1201 (Whole Soybean) / 2304 (Meal) confirmed on quotation',
    image: '/assets/images/soybean-3d-showcase.jpg',
    imageAlt: 'Clean graded yellow non-GMO Indian soybeans inside frosted laboratory inspection tray',
    images: [
      {
        url: '/assets/images/soybean-3d-showcase.jpg',
        alt: '3D studio showcase of cleaned Indian Non-GMO Yellow Soybean',
        isPrimary: true,
      },
      {
        url: '/assets/images/soybean-export.jpg',
        alt: 'Physical burlap bag and wooden sampling tray of Non-GMO Yellow Soybeans',
        isPrimary: false,
      },
    ],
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
      {
        name: 'Soybean Meal (Hi-Pro / Standard)',
        grade: '46% – 48% Protein',
        moistureMax: '12.0% max',
        proteinMin: '46% min',
        notes: 'Available in 50 kg PP bags or jumbo totes for animal nutrition and feed importers.',
      },
    ],
    specifications: [
      { key: 'Genetic Status', value: 'Non-GMO', unit: 'Indian origin' },
      { key: 'Protein Content', value: '36% – 40%', unit: 'dry basis (whole bean)' },
      { key: 'Oil Content', value: '18% – 20%', unit: 'typical' },
      { key: 'Moisture Content', value: '10% – 11.5%', unit: 'max' },
      { key: 'Foreign Matter / Impurities', value: '0.5% – 1.5%', unit: 'max (machine cleaned)' },
      { key: 'Splits / Damaged Beans', value: '2.0% max', unit: 'by grade' },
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
  },
];

export function getProductBySlug(slug: 'rice' | 'soybean'): PublicProduct {
  const found = PUBLIC_PRODUCTS.find((p) => p.slug === slug);
  if (!found) {
    return PUBLIC_PRODUCTS[0]!;
  }
  return found;
}

export const SITE_NAVIGATION = [
  { label: 'Home', href: '/' },
  { label: 'About Us', href: '/about' },
  { label: 'Products', href: '/products' },
  { label: 'Quality & Sourcing', href: '/quality-sourcing' },
  { label: 'Export Process', href: '/export-process' },
  { label: 'Markets', href: '/markets' },
  { label: 'Contact', href: '/contact' },
] as const;

export const TARGET_MARKETS_DATA = [
  {
    region: 'India (Domestic Institutional & Port Trade)',
    ports: 'Bhopal / Inland ICDs, Kandla, Mundra, Nhava Sheva',
    focus: 'Wholesale bulk supply, mill-direct soybean lots, and domestic distributor contracts.',
    incoterms: ['EXW', 'FOR', 'Delivered'],
  },
  {
    region: 'United Arab Emirates (UAE)',
    ports: 'Jebel Ali Port (Dubai), Khalifa Port (Abu Dhabi)',
    focus: '1121 Steam & Golden Sella Basmati rice, retail/HORECA 25kg & 10kg packs, re-export hubs.',
    incoterms: ['CIF', 'CFR', 'FOB'],
  },
  {
    region: 'Gulf Cooperation Council (GCC)',
    ports: 'Dammam, Jeddah, Sohar, Hamad, Shuwaikh, Bahrain',
    focus: 'Consistent foodservice and wholesale rice programs with Arabic/English bilingual bag options.',
    incoterms: ['CIF', 'CFR'],
  },
  {
    region: 'International Markets',
    ports: 'East Africa, Southeast Asia, Indian Ocean & Global Ports',
    focus: 'Containerized non-Basmati rice and Non-GMO yellow soybean shipments tailored to buyer specs.',
    incoterms: ['FOB', 'CIF', 'CFR'],
  },
] as const;

export const SITE_CONTACT = {
  ...COMPANY_INFO,
  portalUrl: process.env.NEXT_PUBLIC_PORTAL_URL ?? 'http://localhost:3002',
  businessHours: 'Monday – Saturday, 09:30 – 18:30 IST (UTC +05:30)',
} as const;
