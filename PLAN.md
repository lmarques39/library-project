# Biblioteca Geral da Tuga — Approved Plan (Phase 1)

Status: **approved 2026-11-27**. Milestones 1–3 done on 2026-11-27. Scope change the same day (owner's decision): PDF downloads + CMS (/admin), see §12.

## 1. Concept
A single public catalogue of PDF books held by Portugal's municipal libraries, inspired by bnportugal.gov.pt but more intuitive, fully responsive, classical/minimalist, and WCAG 2.1 AA conformant.

## 2. Phase 1 scope
**In:** catalogue search, filters, book pages, author pages, library + municipality pages (with map), themes, Sobre/Ajuda, Declaração de Acessibilidade, dark mode. **Portuguese only** (`lang="pt-PT"`).

**Out:** no public login/signup/accounts, no real data, no cookies/trackers. ~~No downloads~~: downloads and staff CMS added, see §12.

**Mock data:** ~1,000–2,000 fictional records: public-domain Portuguese titles (Camões, Eça, Camilo, Pessoa, Júlio Dinis, Florbela Espanca, etc.), real municipality/district names, generic "Biblioteca Municipal de …" holdings. A visible banner reads "Demonstração – dados fictícios". The PDF button is `aria-disabled="true"`, stays focusable, and explains that downloads aren't available in the demo.

## 3. Lessons from the BNP site audit (avoid)
No search on the home page; fragmented subsites with different designs; legacy Joomla/table layout; event-led home page; empty alt text on image links; "Mais informações" link text; single heading level; auto-rotating carousel; `maximum-scale=1` blocking zoom.
**Keep:** collections/themes, permalinks per record, per-item access status, field-based advanced search, Open Data page (placeholder), accessibility statement.

## 4. Information architecture
Single-level nav, same header on every page:
**Catálogo · Temas · Autores · Bibliotecas · Sobre/Ajuda** + dark-mode toggle.

| Route | Content |
|---|---|
| `/` | Hero search (scope: livros / autores / bibliotecas); shelf *Os mais vistos* (semana / mês) as a **manual** carousel: ranked `<ol>`, prev/next buttons, never auto-rotates (added 2026-11-27 at the owner's request); shelves *Recentes*, *Por tema*, *Por distrito*; "como funciona". |
| `/pesquisa?q=…` | Result list (cover, title, author, year, language, holding library, PDF badge). Facets: língua, período, assunto, distrito/município, acesso. Result count (live region), sort, removable chips. Filters become a `<dialog>` drawer on mobile. Pagination. |
| `/pesquisa/avancada` | Labelled fields: título, autor, editor, local, intervalo de anos, with help text. |
| `/livro/[id]-[slug]` | Title as h1, metadata `<dl>`, permalink, "Citar", "Existe em…" holdings list with status (icon + text + shape), rights note, more by the same author. |
| `/autores`, `/autor/[id]-[slug]` | A–Z list; bio, dates, works. |
| `/bibliotecas` | A–Z list grouped by district (primary content) + interactive map (enhancement). |
| `/bibliotecas/[municipio]` | Address, hours, contacts, PDF count, highlights, link to filtered catalogue, small map. |
| `/temas`, `/temas/[slug]` | Curated collections. |
| `/sobre`, `/ajuda`, `/acessibilidade`, `/dados-abertos` | Static pages (`/acessibilidade` follows the AMA template). |

## 5. Design system
Classical-minimal: warm paper background, ink text, generous white space, hairline rules, almost no shadows, one accent.

**Fonts (self-hosted WOFF2, `font-display: swap`, Latin + Latin-Ext):** Source Serif 4 (headings); Atkinson Hyperlegible Next (body/UI), fallback Source Sans 3.
Scale (rem): 0.875 / 1 (UI) / 1.125 (reading) / 1.25 / 1.5 / 1.875 / 2.375 (h1, `clamp()`). Line height 1.6 body, 1.25 headings; prose max 70ch; no justified text.

**Light palette (contrast verified):**

| Token | Hex | On paper `#FAF7F0` |
|---|---|---|
| paper | `#FAF7F0` | — |
| card | `#FFFFFF` | — |
| sunk | `#F0EBDF` | — |
| ink | `#1F1B16` | 16.0 |
| grey | `#5C554B` | 6.87 |
| rule (UI borders) | `#8A8275` | 3.55 |
| **green (primary)** | `#1F4A3A` | 9.35 |
| oxblood (secondary, sparing) | `#7A2230` | 9.35 |
| gold (limited status) | `#8A5A00` | 5.54 |
| focus | `#0B57D0` | 5.97 |
| error | `#B3261E` | 6.11 |
| success | `#1B6B3A` | 6.11 |

⚠ Focus on green is only 1.57 → always use `outline-offset: 2px` (ring sits on paper) or a double ring (2px paper inner + 3px focus outer).

**Dark palette (contrast verified, on bg `#14181A` / surface `#1D2326`):**
ink `#EDE8DC` 14.6/13.0 · grey `#B3ADA0` 8.0/7.1 · green `#7FC4A5` 8.8/7.8 (button text `#14181A` on it 8.8) · oxblood `#E0A8B0` 8.85 · gold `#E0B060` 8.98 · focus `#8AB4F8` 8.5/7.6 · rule `#7D8588` 4.75/4.23 · error `#F2A099` 8.7/7.8 · success `#8FD3A4` 10.2/9.1.

**Dark mode:** defaults to `prefers-color-scheme`; header toggle persisted in localStorage (wrapped in try/catch); tiny inline script in `<head>` sets `data-theme` before paint (no flash). Toggle is a real `<button aria-pressed>` with a text label.

**Layout:** mobile-first; breakpoints 30em / 48em / 64em / 80em; max container 1200px; book grid `repeat(auto-fill, minmax(min(100%, 14rem), 1fr))`; targets ≥44×44px with ≥8px spacing; header not sticky on small screens / high zoom.

## 6. Tech stack
- **Next.js 16 (App Router) + React 19 + TypeScript**, mostly **Server Components**, `output: 'export'` (static) for Phase 1 *(superseded, see §12)*.
- **Client components only for:** search combobox, filters drawer/facets, map, theme toggle.
- **Route-change accessibility:** a small `RouteAnnouncer`/focus handler: on navigation, move focus to `<main>`'s h1 (or `#main` with `tabindex="-1"`) and announce the page title in a polite live region; update `<title>` per page via metadata.
- **Styling:** plain CSS with design tokens (custom properties) + cascade layers; CSS Modules for components. No Tailwind, no heavy UI kit.
- **A11y primitives:** native `<dialog>`, `<details>`, form controls first; React Aria only for the combobox (and dialog if needed).
- **Data:** mock JSON + **Zod** schemas; all access through `lib/data.ts` (`getRecord`, `listRecords`, `getLibrary`, …) and `lib/search.ts` (interface) so Phase 2 can swap sources/engines.
- **Search:** *(superseded by the in-memory index, see §12)* **Pagefind** (post-build index over the static export; Portuguese stemming, diacritic folding; filters via `data-pagefind-filter`). Test queries: "Eça"/"Eca", "ação"/"acção".
- **Map:** **MapLibre GL** (or react-leaflet) loaded via `next/dynamic` with `ssr: false`, only on library pages; EU tile provider (not OSM's public tile servers in production); keyboard-operable markers; attribution visible; the list is always the primary content.
- **Hosting:** *(superseded, see §12)* static, EU-only CDN (Cloudflare Pages EU / Scaleway / OVH / Hetzner). Self-hosted fonts; no third-party requests besides map tiles.
- **Phase 2 path:** switch to on-demand rendering + CDN cache on a Node host; Meilisearch/Typesense (OpenSearch if real PT stemming at millions of records); PDF.js reader as a lazy client component with keyboard support and fallback.

## 7. Accessibility requirements (WCAG 2.1 AA)
- Skip link "Saltar para o conteúdo" → `<main id="main" tabindex="-1">`.
- Landmarks: `header`, `nav aria-label="Principal"`, `main`, `footer`, `<search>`/`role="search"`.
- One h1 per page, no skipped levels; unique `<title>` ("Pesquisa: X – Biblioteca Geral da Tuga").
- Search: visible `<label>`; ARIA APG combobox (list autocomplete): `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, listbox/options; ↑↓ Enter Esc; suggestion count in polite live region.
- Facets: `<fieldset><legend>`, native checkboxes; chips "Remover filtro: …"; no focus jump on change; result count in `role="status"` (debounced).
- Pagination: `<nav aria-label="Paginação">`, `<ol>`, `aria-current="page"`, links.
- Cards: single link on the title, stretched with `::after`; cover `alt=""` (title adjacent); no nested interactives.
- Status never by colour alone: "Disponível em PDF" ✓ / "Só consulta no local" ◷ / "Indisponível" ✕; icons `aria-hidden`, ≥3:1.
- `lang="pt-PT"` on `<html>`; foreign titles get `lang` from metadata.
- `:focus-visible` 3px outline, offset 2px; never `outline: none` without replacement; focus not hidden by sticky elements.
- No keyboard traps; `<dialog>` closes with Esc and returns focus.
- `prefers-reduced-motion` respected; no auto-play/rotation; nothing flashes.
- Reflow at 320px, 200%/400% zoom, text-spacing test (1.4.12), no zoom blocking, orientation unlocked.
- Descriptive link text ("Ver mais: *Os Lusíadas*"); body links underlined.
- Errors: summary + inline messages via `aria-describedby`, `aria-invalid`; helpful "sem resultados" state.
- Map: supplementary to the list; keyboard-operable or skippable.
- Publish **Declaração de Acessibilidade** (DL 83/2018, AMA model) in the footer; target **Selo** Bronze at launch.

## 8. Data model (mock now, real later)
- **Work**: id, title, originalLanguage, firstPublished, subjects[]
- **Edition**: id, workId, title, subtitle, publisher, place, year, isbn, language, pages
- **Item/DigitalFile**: id, editionId, libraryId, accessUrl, format ("PDF"), sizeBytes, access (`pdf` | `local` | `unavailable`), rights (`public_domain` | `in_copyright` | `orphan` | `unknown`), checkedAt
- **Person**: id, name, birthYear, deathYear, bio, role
- **Subject**: id, label, scheme (CDU), code
- **Library**: id, name, municipalityId, address, lat, lon, hours, phone, email, website
- **Municipality**: code (INE/CAOP), name, districtId · **District**: code, name
- Phase 2: SourceRecord raw layer; harvest BNP OAI-PMH (`https://oai.bnportugal.gov.pt/servlet/OAIHandler`, sets `porbase`, `bndlivre`); UNIMARC mapping (200 title, 700/701 authors, 010 ISBN, 856 URL); dedupe ISBN → title+author+year → human review; rights default `unknown`; link to holders, never rehost PDFs.

## 9. Milestones
1. **Tokens + reference page:** design tokens (light/dark), fonts, layout shell (header, skip link, footer, theme toggle, demo banner), mock data + Zod, and the accessible `/pesquisa` page with facets, chips, live count, pagination. Playwright + axe green.
2. Home, book detail, author pages; Pagefind integration; combobox.
3. Libraries list + map, municipality pages, themes, static pages, accessibility statement.
4. A11y hardening: axe/Pa11y/Lighthouse CI in the pipeline, token contrast test.
5. Manual testing (keyboard, NVDA, VoiceOver, TalkBack, zoom, forced colours) and fixes.

## 10. Quality gates
Playwright + `@axe-core/playwright` on every template (light and dark), Pa11y CI, Lighthouse CI (a11y 100, perf budget), a contrast unit test on tokens, ESLint with `jsx-a11y`.

## 12. Change log: 2026-11-27 (owner's decision)
- **PDF downloads are in.** PDFs are stored by us (not only linked) and served by `/descarregar/[item]` only when access = PDF, rights = public domain and a file is attached. The CMS refuses "Disponível em PDF" otherwise. In the demo every PDF is a one-page placeholder.
- **CMS at `/admin`: Payload 3 (MIT, self-hosted, free) + SQLite.** Roles: *administrador* (everything, including all catalogue metadata) and *bibliotecário* (only their library's holdings and their own PDF uploads; no edits to works, authors, editions, themes or libraries, see the 2026-11-28 update below). The public site still has no accounts.
- **Rendering:** no longer `output: 'export'`. It runs on a Node server (the Phase 2 path in §6). Public pages are still prerendered and regenerated on demand when content changes in /admin (tag-based revalidation since 2026-11-28).
- **Search:** the in-memory engine over `/dados/pesquisa.json` (regenerated after edits) replaces Pagefind, whose post-build index would go stale with a CMS. Same `SearchEngine` interface; Meilisearch/Typesense is still the Phase 2 option.
- **Combobox:** own ARIA APG implementation instead of React Aria (smaller bundle; covered by tests).
- **Home:** "Os mais vistos" manual carousel (no auto-rotation). View counts are fictional until server-side, cookie-less counting exists.
- **Map:** MapLibre + OpenFreeMap (EU, free), loaded only when the user presses «Mostrar o mapa».
- **Hosting:** EU Node host (e.g. Hetzner, Scaleway or OVH) with persistent disk for SQLite and PDFs, or Postgres + S3-compatible EU storage at scale.

- **Update 2026-11-28 (Vercel, Turso, Blob).** The site is deployed on **Vercel** (functions in dub1); the database is **Turso/libSQL** in production (SQLite file locally) and PDFs and covers live in **Vercel Blob** (`@payloadcms/storage-vercel-blob`; locally in `media/`). This supersedes the "persistent disk" hosting note above.
- **Redirect downloads.** `/descarregar/…` checks access and rights, then redirects (302) to the unguessable Blob URL (`?download=1`) instead of streaming, because Vercel caps a response at 4.5 MB. Locally it still streams. Covers load straight from the public Blob store.
- **Admin-only catalogue (decision).** Works, authors, editions, themes, subjects, libraries, municipalities and districts can only be created, changed and deleted by administrators. Librarians manage only the holdings and PDF files of their own library.
- **Caching.** Catalogue reads are cached per collection with tags (`unstable_cache`); an edit in /admin expires only that collection's tag, after the transaction commits (`cms/revalidate.ts`), replacing the earlier site-wide `revalidatePath`.
- **Superseded:** `output: 'export'` (static) and the CDN-only hosting in §6; **Pagefind** (see Search above; the in-memory index is used); and `next start` on a Node host as the way to run in production (production is Vercel; `next start` is still used by the local test run).

## 11. Risks
Most municipal libraries may hold no PDFs (a national e-book lending service with DRM was announced Dec 2024: verify before Phase 2); few library systems expose harvest endpoints (rely on PORBASE); rights errors carry legal exposure; no machine-readable library directory with coordinates; App Router client navigation needs explicit focus/announcement handling.
