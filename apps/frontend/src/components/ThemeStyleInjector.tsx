import type { CmsSiteSettingsData } from '@jd/shared';

function hexToRgbTriplet(hex: string, fallback: string): string {
  if (!/^#[0-9A-Fa-f]{6}$/.test(hex)) {
    return fallback;
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r} ${g} ${b}`;
}

export function ThemeStyleInjector({
  branding,
}: {
  branding: CmsSiteSettingsData['themeAndBranding'];
}) {
  // Automatically upgrade untouched legacy DB palettes (#155F91 / #123B5A / #C18A3B) to the new White & Light-Blue identity,
  // while preserving intentional custom admin CMS theme edits.
  const isUntouchedLegacyTheme =
    branding.primaryBlue.toUpperCase() === '#155F91' &&
    branding.deepNavy.toUpperCase() === '#123B5A' &&
    branding.premiumGold.toUpperCase() === '#C18A3B';

  const resolvedPrimary = isUntouchedLegacyTheme ? '#287DB8' : branding.primaryBlue;
  const resolvedDeep = isUntouchedLegacyTheme ? '#174C75' : branding.deepNavy;
  const resolvedSky = isUntouchedLegacyTheme ? '#78B9EA' : branding.premiumGold;
  const resolvedSoft = isUntouchedLegacyTheme ? '#D5EAFE' : branding.lightGold;
  const resolvedBg = isUntouchedLegacyTheme ? '#FFFFFF' : branding.background;
  const resolvedInk = isUntouchedLegacyTheme ? '#20364A' : branding.typography;

  const blueRgb = hexToRgbTriplet(resolvedPrimary, '40 125 184');
  const navyRgb = hexToRgbTriplet(resolvedDeep, '23 76 117');
  const goldRgb = hexToRgbTriplet(resolvedSky, '120 185 234');
  const goldLightRgb = hexToRgbTriplet(resolvedSoft, '213 234 254');
  const bgRgb = hexToRgbTriplet(resolvedBg, '255 255 255');
  const inkRgb = hexToRgbTriplet(resolvedInk, '32 54 74');

  const fontFamily =
    branding.typographyPreset === 'editorial-clean'
      ? `Georgia, Cambria, 'Times New Roman', serif`
      : `'Plus Jakarta Sans', Inter, 'Segoe UI', system-ui, -apple-system, sans-serif`;

  const buttonRadius = branding.buttonVariant === 'sharp-enterprise' ? '0.25rem' : '0.75rem';

  const css = `:root {
  --jd-rgb-blue: ${blueRgb};
  --jd-rgb-navy: ${navyRgb};
  --jd-rgb-sky: ${goldRgb};
  --jd-rgb-soft: ${goldLightRgb};
  --jd-rgb-ice: 234 245 255;
  --jd-rgb-muted: 101 123 144;
  --jd-rgb-border: 220 232 242;
  --jd-rgb-gold: ${goldRgb};
  --jd-rgb-gold-light: ${goldLightRgb};
  --jd-rgb-bg: ${bgRgb};
  --jd-rgb-ink: ${inkRgb};
  --jd-font-family: ${fontFamily};
  --jd-btn-radius: ${buttonRadius};
}`;

  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}
