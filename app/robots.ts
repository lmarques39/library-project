import type { MetadataRoute } from 'next';

// The site is a demo with fictional data and sets `robots: noindex, nofollow`
// in its metadata (app/(site)/layout.tsx). robots.txt says the same thing:
// crawlers are asked to stay away altogether, so the two never contradict
// each other. No Sitemap line is published for the same reason (see sitemap.ts).
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
