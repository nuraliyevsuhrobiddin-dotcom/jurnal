import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async headers() {
    // Site-wide: no framing by other sites (clickjacking), no MIME sniffing,
    // HTTPS only. Specific rules below add to these for private areas.
    const site = {
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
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
    '/api/**': ['./public/fonts/*.ttf', './public/images/issues/*.png', './public/images/agm-journal-seal.png', './public/brands/google-scholar.svg', './public/brands/google-scholar-mark.svg', './public/brands/crossref.svg', './public/brands/zenodo.png', './public/brands/orcid.png'],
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

