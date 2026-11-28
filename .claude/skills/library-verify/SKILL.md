---
name: library-verify
description: Run the full verification for Biblioteca Geral da Tuga — production build, next start, Playwright + axe in light and dark — and summarise the results (pass/fail counts and axe scans per theme). Use before committing, pushing, or reporting results to the user, and after changing Payload collections.
---

# Verify Biblioteca Geral da Tuga

All commands run from the project root.

## 0. Prerequisites (first time on a machine)

```bash
npm install
npm run setup                    # creates .env (secret + staff passwords), runs migrations, seeds the DB
npx playwright install chromium  # needed after any @playwright/test upgrade, otherwise every test fails with "Executable doesn't exist"
```

## 1. If Payload collections changed (cms/collections.ts)

Do this before building. Otherwise the build fails with "no such table".

```bash
npm run payload -- migrate:create <short_name>
npm run payload -- migrate
npm run generate:types
npm run generate:importmap
```

The DB uses migrations (`push: false`), never dev push.

## 2. Static checks

```bash
npx tsc --noEmit && npx eslint .
```

ESLint runs jsx-a11y in strict mode. `role="list"` on `ul`/`ol` is allowed on purpose.

## 3. Build

If the full-text PDFs in `media/free-texts/` were rebuilt, or `data/*.json` changed, reload the DB first: `npm run db:reset`. Otherwise the download tests fail, because they pick a work whose PDF exists on disk while the DB still holds an older file or none.

```bash
pkill -f "next start"   # a stray server blocks port 4173 or serves an old build
rm -rf .next && npm run build
# if the user's `npm run dev` is running on :3000, keep .next/dev instead:
# find .next -mindepth 1 -maxdepth 1 ! -name dev -exec rm -rf {} +
```

- Expect about 1,458 static pages. The build needs the seeded DB (it reads it through the Payload Local API).
- `prebuild`/`predev` run `scripts/copy-vendor.mjs`, which copies the MapLibre worker into `public/vendor/` (gitignored). Without it the map fails with "Worker failed to load".

## 4. Playwright + axe

The config starts `next start -p 4173` itself.

```bash
PLAYWRIGHT_JSON_OUTPUT_FILE=reports/e2e-results.json npx playwright test --reporter=json >/dev/null 2>reports/stderr.txt
node scripts/summarize-e2e.mjs
```

- **Reporters:** passing a plain `--reporter=dot` or `line` REPLACES the config reporters, so no JSON is written. The summary would then show an old report (check `startTime`).
- **Baseline (2026-11-28):** 213 passed, 11 skipped. Skips are expected; new tests raise the passed count.
- **Never source `.env.vercel-production` for tests:** the suite changes data (CMS tests) and must only run against the local SQLite and `media/` from `.env`. Make sure `DATABASE_URI` is a `file:` path and `BLOB_READ_WRITE_TOKEN` is unset.
- **Skips:** the CMS, account and upload tests (`cms.spec.ts`, and the API part of `security.spec.ts`) run once, in the light project, in series, and revert their own changes.
- **`security.spec.ts` checks:**
  - headers, with exactly one CSP;
  - zero CSP violations and zero console errors on the site, the map and /admin;
  - the anonymous API returns 403;
  - CORS/CSRF, the password policy and fake-file uploads;
  - lockout, on a throwaway user.
- **`shelf.spec.ts` (estante privada):** needs `READER_EMAIL`, `READER_PASSWORD` and `SEED_SHELF_DEMO=1` in `.env` (`node scripts/setup-env.mjs` appends them to an existing `.env`), plus a seeded DB with the two demo shelf books (`npm run seed` adds them even if the catalogue is already loaded). It skips without `READER_PASSWORD`/`ADMIN_PASSWORD`. Covers anonymous 404/403/redirect, UI login, search and filters, PDF headers, reader lockout, isolation from the public data, open redirect, logout, and axe on `/entrar`, `/estante` and a book in both themes. It needs `npm run payload -- migrate` (the `shelf` migration) first.
- **Flakiness:** for a reliability check, add `--repeat-each=2`.

## 5. Summarise axe scans per theme

```bash
node -e '
const r=require("./reports/e2e-results.json");const rows=[];
const walk=s=>{(s.specs||[]).forEach(sp=>sp.tests.forEach(t=>t.results.forEach(res=>(res.attachments||[]).filter(a=>a.name.startsWith("axe-")).forEach(a=>{const j=JSON.parse(a.body?Buffer.from(a.body,"base64").toString():require("fs").readFileSync(a.path,"utf8"));rows.push([a.name,j.violations.length,j.incomplete.join(",")])}))));(s.suites||[]).forEach(walk)};
r.suites.forEach(walk);
console.log("scans",rows.length,"light",rows.filter(x=>/-light\.json$/.test(x[0])).length,"dark",rows.filter(x=>/-dark\.json$/.test(x[0])).length,"violations",rows.reduce((n,x)=>n+x[1],0));'
```

**Expected "incomplete" (needs review) `color-contrast` items, which are not real issues:**
- the decorative arrows (→ ←) inside links and buttons;
- the footer wordmark SVG (aria-hidden, outline text, stroke ≥ 6.17:1).

## 6. Report

Give the user:
- passed / failed / skipped counts;
- axe scans light/dark with 0 violations;
- anything fixed along the way.

Report in pt-PT when the user writes in Portuguese.

## Gotchas seen before

- `getByRole('status').first()` can pick the combobox's status. Use `#resultados-contagem` for the results count.
- `getByRole('alert')` also matches Next's route announcer. Pass a `name`.
- Playwright text selectors skip `<noscript>`. Use `locator('main').innerText()`.
- The site CSP blocks inline styles. In tests, don't use `page.addStyleTag`; inject CSS through `adoptedStyleSheets`. In components, don't use `style={}`; use classes.
- Next syncs `useSearchParams` in a transition. Controlled inputs must use local state (see `components/search/SearchApp.tsx`).
