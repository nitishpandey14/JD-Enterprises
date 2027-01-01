export const BRAND_COLORS = {
  // Primary White & Light-Blue System (Design Ratio: 55% White / 25% Ice & Soft Blue / 15% Primary & Deep Blue / 5% Neutral)
  pureWhite: '#FFFFFF',
  iceBlue: '#EAF5FF',
  softBlue: '#D5EAFE',
  skyBlue: '#78B9EA',
  primaryBlue: '#287DB8',
  deepBlue: '#174C75',
  mainText: '#20364A',
  secondaryText: '#657B90',
  border: '#DCE8F2',

  // Backward-compatible semantic aliases used by existing CMS configs & PDF generators
  deepNavy: '#174C75',
  premiumGold: '#78B9EA',
  lightGold: '#D5EAFE',
  background: '#FFFFFF',
  white: '#FFFFFF',
  typography: '#20364A',
} as const;

export const COMPANY_INFO = {
  name: 'JD Enterprises',
  businessType: 'Import / Export and Agricultural Commodities',
  city: 'Bhopal',
  state: 'Madhya Pradesh',
  country: 'India',
  fullLocation: 'Bhopal, Madhya Pradesh, India',
  email: 'jdenterprisesatbpl@gmail.com',
  phone: '+91 97135 61503',
  initialProducts: ['Rice', 'Soybean'] as const,
  targetMarkets: ['India', 'UAE', 'Gulf Countries', 'International Buyers'] as const,
  /**
   * Official unaltered company logo served cleanly from public/assets/brand/logo.jpg
   * (or configured CMS MediaAsset URL). Rendered verbatim without recoloring or distortion.
   */
  defaultLogoPath: '/assets/brand/logo.jpg',
} as const;
