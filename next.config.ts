import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { withPayload } from '@payloadcms/next/withPayload';
import type { NextConfig } from 'next';
import { securityHeaders } from './lib/security-headers';

const dirname = path.dirname(fileURLToPath(import.meta.url));

// Phase 1 started as a static export; with the CMS (/admin) and PDF downloads
// the site now runs on a Node server. Public pages are still prerendered and
// regenerated on demand when content changes in /admin (cms/revalidate.ts).
const nextConfig: NextConfig = {
  poweredByHeader: false,
  // CSP, HSTS (https production only), nosniff, framing, referrer… (lib/security-headers.ts, SECURITY.md)
  async headers() {
    return securityHeaders();
  },
  experimental: { globalNotFound: true },
  turbopack: { root: dirname },
};

export default withPayload(nextConfig, { devBundleServerPackages: false });
