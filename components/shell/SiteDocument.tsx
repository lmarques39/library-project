import { SkipLink } from './SkipLink';
import { SiteHeader } from './SiteHeader';
import { SiteFooter } from './SiteFooter';
import { RouteFocus } from './RouteFocus';

// Runs before first paint so the stored/system theme applies without a flash.
// Kept tiny and dependency-free; storage access is wrapped in try/catch.
const themeScript = `(function(){var t;try{t=localStorage.getItem('bgt-theme')}catch(e){}if(t!=='light'&&t!=='dark'){t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)})();`;

/** The public site's <html> shell: used by the root layout and the global 404. */
export function SiteDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-PT" suppressHydrationWarning>
      {/* Root layout of the site: a real <head> is correct in the App Router. */}
      {/* eslint-disable-next-line @next/next/no-head-element */}
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link
          rel="preload"
          href="/fonts/atkinson-hyperlegible-next-latin-400-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        <link
          rel="preload"
          href="/fonts/source-serif-4-latin-600-normal.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
      </head>
      <body>
        <SkipLink />
        <SiteHeader />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <SiteFooter />
        <RouteFocus />
      </body>
    </html>
  );
}
