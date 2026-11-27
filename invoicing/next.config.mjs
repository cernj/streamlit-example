

/** @type {import("next").NextConfig} */
const config = {
  // Standalone output is only used for the Docker image.
  output: process.env.BUILD_STANDALONE ? 'standalone' : undefined,
  serverExternalPackages: ['@react-pdf/renderer', '@electric-sql/pglite', 'postgres'],
  outputFileTracingIncludes: { '/**': ['./drizzle/**', './assets/fonts/**'] },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default config;
