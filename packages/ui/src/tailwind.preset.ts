import type { Config } from 'tailwindcss';
import { BRAND_COLORS } from '@jd/shared';

export const jdTailwindPreset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        jd: {
          white: BRAND_COLORS.pureWhite,
          ice: 'rgb(var(--jd-rgb-ice, 234 245 255) / <alpha-value>)',
          soft: 'rgb(var(--jd-rgb-soft, 213 234 254) / <alpha-value>)',
          sky: 'rgb(var(--jd-rgb-sky, 120 185 234) / <alpha-value>)',
          blue: 'rgb(var(--jd-rgb-blue, 40 125 184) / <alpha-value>)',
          deep: 'rgb(var(--jd-rgb-navy, 23 76 117) / <alpha-value>)',
          navy: 'rgb(var(--jd-rgb-navy, 23 76 117) / <alpha-value>)',
          text: 'rgb(var(--jd-rgb-ink, 32 54 74) / <alpha-value>)',
          ink: 'rgb(var(--jd-rgb-ink, 32 54 74) / <alpha-value>)',
          muted: 'rgb(var(--jd-rgb-muted, 101 123 144) / <alpha-value>)',
          border: 'rgb(var(--jd-rgb-border, 220 232 242) / <alpha-value>)',
          bg: 'rgb(var(--jd-rgb-bg, 255 255 255) / <alpha-value>)',
          gold: 'rgb(var(--jd-rgb-gold, 120 185 234) / <alpha-value>)',
          'gold-light': 'rgb(var(--jd-rgb-gold-light, 213 234 254) / <alpha-value>)',
        },
      },
      fontFamily: {
        sans: [
          'Plus Jakarta Sans',
          'Inter',
          'Segoe UI',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Roboto',
          'Helvetica Neue',
          'Arial',
          'sans-serif',
        ],
        serif: ['Georgia', 'Cambria', 'Times New Roman', 'Times', 'serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(23, 76, 117, 0.04), 0 8px 24px -6px rgba(40, 125, 184, 0.08)',
        elevated:
          '0 6px 16px -4px rgba(23, 76, 117, 0.08), 0 22px 48px -12px rgba(40, 125, 184, 0.16), inset 0 1px 0 0 rgba(255, 255, 255, 0.9)',
        glass:
          '0 12px 32px -8px rgba(23, 76, 117, 0.14), inset 0 1px 1px rgba(255, 255, 255, 0.85)',
        dimensional:
          '0 28px 64px -16px rgba(23, 76, 117, 0.22), 0 8px 20px -6px rgba(40, 125, 184, 0.12)',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translate3d(0, 0px, 0)' },
          '50%': { transform: 'translate3d(0, -6px, 0)' },
        },
      },
      animation: {
        'float-slow': 'floatSlow 6s ease-in-out infinite',
      },
    },
  },
};

export default jdTailwindPreset;
