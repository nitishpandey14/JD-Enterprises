import type { NextConfig } from 'next';

const backendOrigin =
  (process.env.BACKEND_INTERNAL_URL ||
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/api\/v1\/?$/, '') ||
    'http://localhost:4000').replace(/\/+$/, '');

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || '.next',
  transpilePackages: ['@jd/ui', '@jd/shared', '@jd/validators', '@jd/api-client'],
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return [
      {
        source: '/api/v1/public/media/:path*',
        destination: `${backendOrigin}/api/v1/public/media/:path*`,
      },
    ];
  },
};

export default nextConfig;
