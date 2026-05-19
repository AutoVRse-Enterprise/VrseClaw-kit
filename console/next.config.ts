import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Enable standalone output for Docker / server deployments
  output: 'standalone',

  // Disable eslint during builds (lint separately)
  eslint: {
    ignoreDuringBuilds: false,
  },

  // Disable TypeScript build errors blocking deploy (type-check separately)
  typescript: {
    ignoreBuildErrors: false,
  },

  // Glasses companion (public/glasses/) — rewrite bare /glasses URL to the
  // static index.html. Purely additive, doesn't affect any existing route.
  async rewrites() {
    return [
      { source: '/glasses', destination: '/glasses/index.html' },
      { source: '/glasses/', destination: '/glasses/index.html' },
    ];
  },
};

export default nextConfig;
