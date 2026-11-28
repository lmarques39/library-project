---
name: library-free-texts
description: Find, review and build complete public-domain PDFs for the catalogue's works (Project Gutenberg + Portuguese Wikisource), attach them via the seed, and add only verified publisher "view/buy" links. Use when adding works, refreshing PDFs, or when a book page lacks a free text or publisher link.
---

# Complete free texts and publisher links

**Rules:**
- A PDF is offered only for public-domain works. In Portugal that means 70 years after the author's death.
- Every PDF credits its source.
- Never guess a URL. Every publisher link must be fetched and checked to show the right title.

**Files:**
- `data/free-texts.json`: work → source. Committed.
- `media/free-texts/<workId>.pdf`: generated, not committed.
- `data/buy-links.json`: verified publisher pages. Committed.
- Scripts: `scripts/free-texts/search-wikisource.mjs`, `scripts/free-texts/build-pdfs.mjs`.

Use a generic User-Agent, with no personal data.

## 1. Gutenberg candidates

www.gutenberg.org blocks scripts with a 503, so use the official mirror. The file is about 13 MB and slow: resume and retry, in the background if needed.

```bash
curl -s -C - -A "BibliotecaGeralDaTuga-demo/0.1 (educational project)" --max-time 900 \
  -o <scratch>/pg_catalog.csv https://aleph.pglaf.org/cache/epub/feeds/pg_catalog.csv
```

Match it against `data/works.json`:
- same language;
- the author's surname appears in Authors;
- every title word longer than 2 letters appears in Title.

Writes `scripts/free-texts/gutenberg-candidates.json`.

**Review by hand:**
- Prefer a "(Completo)" edition.
- Join multi-volume works with an array ref, e.g. `[9654, 17005]`.
- Reject partial works (a single volume, monthly issues such as As Farpas).

## 2. Wikisource candidates (for works Gutenberg lacks)

```bash
npm run texts:search   # resumable; writes scripts/free-texts/wikisource-candidates.json
```

- **Rate limit:** about 5 s per work. HTTP 429s are normal; the script backs off and honours Retry-After. If it dies on a network error, run it again: it resumes.
- **Old spellings:** titles often live under them, so check the `hits` list, e.g. «O Mysterio da Estrada de Cintra», «Clepsydra», «Peregrinaçam», «Livro das Mágoas».
- **Reject:**
  - a different author (e.g. "Rimas (Francisco Álvares de Nóbrega)" is not Bocage);
  - incomplete compilations (e.g. Livro do Desassossego).

## 3. Write data/free-texts.json

Each entry has:
- `workId`, `source` (`gutenberg` or `wikisource`) and `ref` (a number, an array of numbers, or a page title);
- `sourceName`;
- `sourceUrl` (`https://www.gutenberg.org/ebooks/<id>` or `https://pt.wikisource.org/wiki/<Title>`);
- `license`: "Domínio público; inclui a licença do Project Gutenberg" or "Texto em domínio público; transcrição do Wikisource sob CC BY-SA 4.0".

## 4. Build the PDFs

```bash
npm run texts:build          # only missing ones; slow on purpose (2.5 s between requests)
npm run texts:build -- w002  # rebuild one (from the cache if present)
npm run texts:build -- --refetch w002  # ignore the cache and fetch again
npm run texts:build -- --force         # re-render everything from the cache
```

The build is resumable: an entry is skipped when its PDF exists and is newer than its `.src` cache, so an interrupted run can simply be started again. User-Agent is `library-project-builder/1.0`; requests are 2.5 s apart, and 429/503 back off (15 s doubling, honouring Retry-After). Wikisource answers 429 often on long works (the log shows "429; a aguardar"): that is normal, just wait. Run it in the background with the log in a file and watch with Monitor.

**Completeness gate (never ship a partial text):**
- The build refuses a page marked `Predefinição:Incompleto` (also subpages). Drop those entries (and delete PDF and `.src`); do not set `allowIncomplete` without checking by hand.
- "0 partes, 0 mil caracteres" means a disambiguation or empty page: wrong ref. Check with the API (`action=parse&prop=links|templates`) that the main page has no red links (`exists:false`) and that `ns0 links` equals the number of parts built.
- Works with only a few subpages on Wikisource (e.g. Frei Luís de Sousa, Rimas de Camões, Peregrinação with 66 of 226 chapters) are partial: drop them.
- Every kept entry must keep its `media/free-texts/.src/<workId>.html` cache (cover images are added later by re-rendering from it).

This renders tagged, outlined A5 PDFs with Chromium. A cover page names the source and says it is not a scan of any printed edition.

The Wikisource PDF tools don't work: ws-export was down, and the REST `/page/pdf` endpoint renders a single page only.

**Check completeness:** a very small PDF (under about 150 KB for prose) probably holds only an index page. Check the page count and the subpage links, and fix the `ref` or drop the entry.

## 5. Publisher links (when there is no free text, or for translations still in copyright)

Fetch each candidate with a browser User-Agent and grep for the title:

```bash
curl -sL -A "Mozilla/5.0 ..." "$url" -o /tmp/p.html -w '%{http_code}'; grep -i -m1 "<title words>" /tmp/p.html
```

- Use web search to find the official page. Many guessed slugs 404 (e.g. ndbooks.com/book/cousin-bazilio).
- Dedalus uses `book.php?id=000001NN`.
- global.oup.com returns 202 with an empty body, so it can't be verified.

Add to `data/buy-links.json`: `{ workId, title, publisher, language, url, verifiedAt }`.

## 6. Load into the CMS and verify

```bash
npm run db:reset   # deletes the local DB + uploaded PDFs, migrates, seeds
```

The seed:
- uploads one file per work into `freeText.file`;
- attaches it to the holdings marked "pdf";
- turns "pdf" holdings of works without a free text into "local";
- adds `buyLinks`.

Then follow the `library-verify` skill. The tests use `seed.pdfRecord()`, which picks a work whose PDF exists in `media/free-texts/`.

## 5. Covers on the PDF cover page

`build-pdfs.mjs` reads `data/covers.json`. When the work has an entry and `media/covers/<file>` exists, the cover page embeds the image (data: URI, `max-width: 62mm`, `max-height: 78mm`, never upscaled; `alt` from covers.json, so the tagged PDF has alt text) and adds the line "Imagem da capa: <credit> — <license> (<sourceUrl>)". Works without a cover keep the typographic page.
- To add covers to existing PDFs, re-render only those ids from the cache (`npm run texts:build -- w001 w008 …`); never `--refetch`.
- Covers themselves come from `npm run covers:fetch` (Wikimedia Commons, free licences only; see `scripts/covers/fetch-covers.mjs`).
- Preview page 1 on macOS: `sips -s format png --resampleHeight 1000 media/free-texts/w001.pdf --out /tmp/p.png`.
