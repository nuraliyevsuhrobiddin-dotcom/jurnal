import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    // Site-wide: no framing by other sites (clickjacking), no MIME sniffing,
    // HTTPS only, no full URLs leaked to other sites, and no camera/microphone/
    // location access (the site uses none; clipboard stays allowed for citations).
    // Specific rules below add to these for private areas.
    const site = {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
      ],
    };
    return [site, ...['/staff/:path*', '/reviewer/:path*', '/api/staff/:path*', '/api/reviewer/:path*'].map(source => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'private, no-store' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
      ],
    }))];
  },
  outputFileTracingIncludes: {
    '/api/**': ['./public/fonts/*.ttf', './public/images/issues/*.png', './public/images/agm-journal-seal.png', './public/images/covers/*', './public/brands/*'],
    '/*/article/*/fulltext.pdf': ['./public/fonts/*.ttf', './public/images/agm-journal-seal.png'],
  },
  turbopack: {
    rules: {
      "*.css": {
        condition: { all: [{ not: 'foreign' }, { not: { path: '*.module.css' } }] },
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

