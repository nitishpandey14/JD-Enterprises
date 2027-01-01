import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@jd/ui', '@jd/shared', '@jd/validators', '@jd/api-client'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
