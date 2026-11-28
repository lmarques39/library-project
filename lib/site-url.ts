// The public address of the site. SITE_URL wins; on Vercel, when it is not
// set, the project's production domain (VERCEL_PROJECT_PRODUCTION_URL, set by
// Vercel at build and run time) is used, so CSP, CORS/CSRF, cookies and
// permalinks never fall back to localhost in a deployment.
export function siteUrl(env: Record<string, string | undefined> = process.env): string | undefined {
  if (env.SITE_URL) return env.SITE_URL;
  if (env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return undefined;
}
