import { siteUrl as resolveSiteUrl } from './site-url';
// HTTP security headers for every route (used by next.config.ts; see SECURITY.md).
//
// CSP design. The public pages are statically generated (and regenerated on
// demand when the CMS changes), so a per-request nonce is not possible without
// turning all ~1,450 pages into dynamic renders. Hashes do not work either:
// every page carries Next's inline RSC "flight" scripts (self.__next_f.push…),
// whose content differs per page and per revalidation, and CSP ignores
// 'unsafe-inline' as soon as a hash is listed. So script-src keeps
// 'unsafe-inline' (no 'unsafe-eval'), and the rest of the policy is locked down:
// no third-party scripts, no plugins, no <base>, no foreign form targets, no
// framing, and only the OpenFreeMap host for map data. Styles are strict on
// the site ('self' only, no inline style attributes).
//
// The Payload admin (/admin) is a separate React app that relies on inline
// styles, so it gets its own, looser policy, scoped to /admin only.

/** Origin of the public site (scheme + host + port), from SITE_URL. */
export function siteOrigin(siteUrl = resolveSiteUrl()): string | null {
  try {
    return siteUrl ? new URL(siteUrl).origin : null;
  } catch {
    return null;
  }
}

/**
 * "Production" for transport security: a production build whose SITE_URL is
 * https. Local `next start` (http://localhost) must not get HSTS or
 * upgrade-insecure-requests, or every asset request would be sent to https.
 */
export const isHttpsProduction = (env: NodeJS.ProcessEnv = process.env) =>
  env.NODE_ENV === 'production' && siteOrigin(resolveSiteUrl(env))?.startsWith('https://') === true;

const MAP_HOST = 'https://tiles.openfreemap.org';
/** The Vercel Blob API the browser calls to upload a file directly (admin only; the public site never does). */
const BLOB_UPLOAD_HOSTS = ['https://vercel.com', 'https://blob.vercel-storage.com', 'https://*.blob.vercel-storage.com'];

type Directives = Record<string, string[]>;

const serialize = (d: Directives) =>
  Object.entries(d)
    .map(([k, v]) => (v.length ? `${k} ${v.join(' ')}` : k))
    .join('; ');

function common(https: boolean): Directives {
  return {
    'object-src': ["'none'"],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'frame-ancestors': ["'none'"],
    ...(https ? { 'upgrade-insecure-requests': [] } : {}),
  };
}

export function siteCsp({ dev = false, https = false, origin = siteOrigin() } = {}): string {
  // Payload builds upload URLs from serverURL (SITE_URL); locally the test server
  // (port 4173) and SITE_URL (port 3000) differ. In production both are 'self'.
  const own = origin ? [origin] : [];
  return serialize({
    'default-src': ["'self'"],
    // 'unsafe-inline': Next's inline flight scripts + the theme script (see above).
    // 'unsafe-eval' only in `next dev` (React's dev tooling and HMR need it).
    'script-src': ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    // In dev, Turbopack injects CSS as <style> elements.
    'style-src': ["'self'", ...(dev ? ["'unsafe-inline'"] : [])],
    // data:/blob: for MapLibre. Covers come from the site itself (/media/capas), never from Blob.
    'img-src': ["'self'", ...own, 'data:', 'blob:', MAP_HOST],
    'font-src': ["'self'"],
    'connect-src': ["'self'", MAP_HOST, ...(dev ? ['ws:', 'wss:'] : [])],
    // MapLibre's worker: /vendor/maplibre-gl-worker.mjs (blob: for its fallback loader).
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'media-src': ["'self'"],
    'frame-src': ["'none'"],
    ...common(https),
  });
}

export function adminCsp({ dev = false, https = false, origin = siteOrigin() } = {}): string {
  // The admin calls the REST API at serverURL (SITE_URL), which may differ from
  // the origin it is served from in local testing.
  const api = origin ? [origin] : [];
  return serialize({
    'default-src': ["'self'"],
    'script-src': ["'self'", "'unsafe-inline'", ...(dev ? ["'unsafe-eval'"] : [])],
    // Payload's UI sets inline style attributes and <style> elements.
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", ...api, 'data:', 'blob:'],
    'font-src': ["'self'", 'data:'],
    // BLOB_UPLOAD_HOSTS: big shelf PDFs go from the browser straight to Vercel Blob (client uploads).
    'connect-src': ["'self'", ...api, ...BLOB_UPLOAD_HOSTS, ...(dev ? ['ws:', 'wss:'] : [])],
    'worker-src': ["'self'", 'blob:'],
    'manifest-src': ["'self'"],
    'media-src': ["'self'", 'blob:'],
    'frame-src': ["'self'"],
    ...common(https),
  });
}

/** Powerful features nobody on this site needs. Only names Chrome recognises (others log console errors). */
export const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'autoplay=()',
  'bluetooth=()',
  'camera=()',
  'display-capture=()',
  'geolocation=()',
  'gyroscope=()',
  'hid=()',
  'magnetometer=()',
  'microphone=()',
  'midi=()',
  'payment=()',
  'publickey-credentials-get=()',
  'screen-wake-lock=()',
  'serial=()',
  'usb=()',
  'xr-spatial-tracking=()',
].join(', ');

interface Header {
  key: string;
  value: string;
}

export function securityHeaders(env: NodeJS.ProcessEnv = process.env): { source: string; headers: Header[] }[] {
  const dev = env.NODE_ENV === 'development';
  const https = isHttpsProduction(env);
  const base: Header[] = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: PERMISSIONS_POLICY },
    { key: 'X-Frame-Options', value: 'DENY' },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    ...(https ? [{ key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' }] : []),
  ];
  return [
    {
      source: '/:path*',
      headers: [...base, { key: 'Content-Security-Policy', value: siteCsp({ dev, https, origin: siteOrigin(resolveSiteUrl(env)) }) }],
    },
    // Later entries win for the same header key: /admin gets its own CSP.
    {
      source: '/admin/:path*',
      headers: [{ key: 'Content-Security-Policy', value: adminCsp({ dev, https, origin: siteOrigin(resolveSiteUrl(env)) }) }],
    },
    // Private family shelf: never indexed, never cached by a shared cache. The static site CSP above
    // still applies (connect-src 'self' covers the login and logout fetches). The file and cover
    // routes set their own Cache-Control (a download: no-store; a cover: private, 1 hour).
    { source: '/estante/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
    ...['/estante', '/estante/:slug', '/entrar', '/sair'].map((source) => ({
      source,
      headers: [
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Cache-Control', value: 'private, no-store' },
      ],
    })),
  ];
}
