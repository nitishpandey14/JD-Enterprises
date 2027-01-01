import type { Config } from 'tailwindcss';
import { jdTailwindPreset } from '@jd/ui/tailwind-preset';

const config: Config = {
  presets: [jdTailwindPreset as Config],
  content: [
    './src/**/*.{ts,tsx}',
    '../../packages/ui/src/**/*.{ts,tsx}',
  ],
};

export default config;
