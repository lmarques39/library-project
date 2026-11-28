// Builds complete, tagged (accessible) PDFs for the works listed in
// data/free-texts.json, from public-domain sources:
//   - Project Gutenberg (via the official mirror aleph.pglaf.org; the PG licence is kept)
//   - Portuguese Wikisource (via the MediaWiki API; credited CC BY-SA 4.0)
// Output: media/free-texts/<workId>.pdf (not committed; re-run any time).
// Sequential and polite: one request at a time, with pauses; honours 429/Retry-After.
//   npm run texts:build                       (entries missing a PDF or a cached source)
//   npm run texts:build -- w001 w002          (re-render these, from the cache when present)
//   npm run texts:build -- --refetch w002     (ignore the cache: fetch these again)
//   npm run texts:build -- --force            (alias of --all; PDFs newer than their cache are skipped otherwise)
//   npm run texts:build -- --all              (re-render every PDF from the cache)
// Fetched, cleaned source text is cached in media/free-texts/.src/<workId>.html,
// so a re-render (e.g. after changing the layout) does not hit the sources again.
//
// Wikisource entries may set (extra keys are ignored by the seed):
//   follow: "subpages" (default) – include pages linked from the main page whose
//           title is "<main title>/…" (or "<title without ' (edition)'>/…"), recursively;
//   follow: "links" – include every existing main-namespace page linked from the
//           main page's body (collections whose poems are separate pages);
//   exclude: [titles] – linked pages to skip;
//   allowIncomplete: true – only after checking by hand that the "obra incompleta"
//           banner is stale (otherwise the build refuses the work).
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const UA = 'library-project-builder/1.0';
const OUT = 'media/free-texts';
const SRC = `${OUT}/.src`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const list = JSON.parse(readFileSync('data/free-texts.json', 'utf8'));
const works = new Map(JSON.parse(readFileSync('data/works.json', 'utf8')).map((w) => [w.id, w]));
const persons = new Map(JSON.parse(readFileSync('data/persons.json', 'utf8')).map((p) => [p.id, p]));
const covers = new Map(existsSync('data/covers.json') ? JSON.parse(readFileSync('data/covers.json', 'utf8')).map((c) => [c.workId, c]) : []);
const MIME = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif' };
const args = process.argv.slice(2);
const refetch = args.includes('--refetch');
const all = args.includes('--all') || args.includes('--force'); // --force: re-render even if the PDF is up to date
const only = args.filter((a) => !a.startsWith('--'));
mkdirSync(SRC, { recursive: true });

async function get(url, init = {}, attempt = 0) {
  let res;
  try {
    res = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...init.headers } });
  } catch (e) {
    // "fetch failed" / "terminated": transient network errors.
    if (attempt >= 4) throw e;
    console.log(`  (${e.message}; nova tentativa)`);
    await sleep(10000 * 2 ** attempt);
    return get(url, init, attempt + 1);
  }
  if ((res.status === 429 || res.status === 503) && attempt < 6) {
    const wait = Math.max(Number(res.headers.get('retry-after') ?? 0) * 1000, 15000 * 2 ** attempt);
    console.log(`  (${res.status}; a aguardar ${Math.round(wait / 1000)} s)`);
    await sleep(wait);
    return get(url, init, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await sleep(2500);
  return res;
}

/** Project Gutenberg HTML edition → body HTML (images removed, licence kept). */
async function gutenberg(id) {
  const html = await (await get(`https://aleph.pglaf.org/cache/epub/${id}/pg${id}-images.html`)).text();
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  return body.replace(/<img[^>]*>/gi, '').replace(/<script[\s\S]*?<\/script>/gi, '');
}

// ---------- Wikisource ----------
const WS_API = 'https://pt.wikisource.org/w/api.php';
const PARSE = { action: 'parse', prop: 'text|links|templates|limitreportdata', disableeditsection: '1', format: 'json', formatversion: '2' };
const isIncomplete = (p) => p.templates.some((t) => /^Predefinição:Incompleto/.test(t.title));

async function wsApi(params) {
  const j = await (await get(WS_API, { method: 'POST', body: new URLSearchParams({ ...PARSE, ...params }) })).json();
  if (j.error) throw new Error(`${params.page ?? params.title}: ${j.error.info}`);
  return j.parse;
}

let cleaner; // a Chromium page used to clean HTML with the DOM (regexes break on nested divs)
/** Removes Wikisource's header, notices, page numbers and images; returns the clean HTML
 *  (links flattened) and the titles it links to, in document order. */
async function clean(html) {
  await cleaner.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`);
  return cleaner.evaluate(() => {
    const drop = '#navigationHeader, #navigationNotes, .headertemplate, .ws-noexport, .noprint, .mw-editsection,'
      + ' .ambox, .licenseContainer, .pagenum, .ws-pagenum, .mw-collapsible, style, link, script, img, [typeof="mw:File"], #toc, .toc';
    document.querySelectorAll(drop).forEach((e) => e.remove());
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
    const comments = [];
    while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach((c) => c.remove());
    const links = [];
    document.querySelectorAll('a').forEach((a) => {
      const t = a.getAttribute('title');
      if (t && !a.classList.contains('new') && !a.classList.contains('selflink') && /^\/wiki\//.test(a.getAttribute('href') ?? '')) links.push(t);
      a.replaceWith(...a.childNodes);
    });
    return { html: document.body.innerHTML.trim(), links };
  });
}

/** Parses many pages in ONE request by transcluding them ({{:Title}}) between markers.
 *  Splits the batch when it nears the parser's post-expand size limit. */
async function wsParseMany(titles, context) {
  const text = titles.map((t, i) => `<div id="bgtpart${i}"></div>\n{{:${t}}}\n`).join('\n');
  const p = await wsApi({ text, title: context, contentmodel: 'wikitext' });
  const lim = p.limitreportdata?.find((d) => d.name === 'limitreport-postexpandincludesize');
  const [used, max] = lim ? [lim['0'], lim['1']] : [0, Infinity];
  const pieces = p.text.split(/<div id="bgtpart(\d+)"><\/div>/);
  if ((used > 0.9 * max || pieces.length !== titles.length * 2 + 1) && titles.length > 1) {
    const half = Math.ceil(titles.length / 2);
    return [...(await wsParseMany(titles.slice(0, half), context)), ...(await wsParseMany(titles.slice(half), context))];
  }
  if (used > 0.9 * max) throw new Error(`${titles[0]}: demasiado grande para o parser`);
  const ns0 = new Set(p.links.filter((l) => l.ns === 0 && l.exists !== false).map((l) => l.title));
  const out = [];
  for (let i = 0; i < titles.length; i++) {
    const c = await clean(pieces[i * 2 + 2]);
    out.push({ title: titles[i], html: c.html, links: c.links.filter((t) => ns0.has(t)), incomplete: isIncomplete(p) });
  }
  return out;
}

/** Wikisource page plus the pages it is made of, in the order they are linked. */
async function wikisource(title, entry) {
  const main = await wsApi({ page: title, redirects: '1' });
  if (main.templates.some((t) => /^Predefinição:Desambiguação/.test(t.title))) throw new Error(`${title}: página de desambiguação`);
  if (isIncomplete(main) && !entry.allowIncomplete) throw new Error(`${title}: marcada como obra incompleta`);
  const ns0 = new Set(main.links.filter((l) => l.ns === 0 && l.exists !== false).map((l) => l.title));
  const first = await clean(main.text);
  const bases = [main.title, main.title.replace(/ \([^)]*\)$/, '')].map((b) => `${b}/`);
  const exclude = new Set(entry.exclude ?? []);
  const seen = new Set([main.title]);
  const pick = (links, prefixes, any) => [...new Set(links)].filter((t) => {
    if (seen.has(t) || exclude.has(t)) return false;
    return any || prefixes.some((b) => t.startsWith(b));
  });
  const label = (t) => {
    const b = bases.find((x) => t.startsWith(x));
    return (b ? t.slice(b.length) : t.replace(/ \([^)]*\)$/, '')).replace(/\//g, ' – ');
  };
  let html = first.html;
  let count = 0;
  let incomplete = false;
  async function collect(titles, depth) {
    titles.forEach((t) => seen.add(t));
    let out = '';
    for (let i = 0; i < titles.length; i += 8) {
      for (const part of await wsParseMany(titles.slice(i, i + 8), main.title)) {
        incomplete ||= part.incomplete;
        count++;
        out += `<section class="parte"><h2>${esc(label(part.title))}</h2>${part.html}</section>`;
        const kids = depth < 3 ? pick(part.links, [`${part.title}/`], false) : [];
        if (kids.length) out += await collect(kids, depth + 1);
      }
    }
    return out;
  }
  const subs = pick(first.links.filter((t) => ns0.has(t)), bases, entry.follow === 'links');
  console.log(`  ${subs.length} páginas ligadas: ${subs.slice(0, 6).join(' | ')}${subs.length > 6 ? ' | …' : ''}`);
  html += await collect(subs, 1);
  if (incomplete && !entry.allowIncomplete) throw new Error(`${title}: uma das partes está marcada como incompleta`);
  console.log(`  ${count} partes, ${Math.round(html.replace(/<[^>]+>/g, '').length / 1000)} mil caracteres`);
  return html;
}

const browser = await chromium.launch();
const page = await browser.newPage();
cleaner = await browser.newPage();
let built = 0;
const failed = [];

for (const entry of list) {
  const file = `${OUT}/${entry.workId}.pdf`;
  const cached = `${SRC}/${entry.workId}.html`;
  if (only.length ? !only.includes(entry.workId) : !all && existsSync(file) && existsSync(cached) && statSync(file).mtimeMs >= statSync(cached).mtimeMs) continue; // resumable: PDF newer than cache = done
  if (refetch) rmSync(cached, { force: true });
  const work = works.get(entry.workId);
  const authors = work.authorIds.map((a) => persons.get(a).name).join(', ');
  console.log(`${entry.workId} ${work.title} ← ${entry.source} ${entry.ref}`);
  try {
    let text = '';
    if (existsSync(cached)) {
      text = readFileSync(cached, 'utf8');
    } else {
      const refs = Array.isArray(entry.ref) ? entry.ref : [entry.ref];
      for (const [i, ref] of refs.entries()) {
        const part = entry.source === 'gutenberg' ? await gutenberg(ref) : await wikisource(ref, entry);
        text += refs.length > 1 ? `<section class="${i ? 'parte' : ''}">${part}</section>` : part;
      }
      writeFileSync(cached, text);
    }
    // Cover image (data: URI, shown at most at its natural size), with alt text and a credit line.
    const cover = covers.get(entry.workId);
    const coverPath = cover && `media/covers/${cover.file}`;
    const mime = cover && MIME[cover.file.split('.').pop().toLowerCase()];
    const hasCover = Boolean(cover && mime && existsSync(coverPath));
    const coverHtml = hasCover
      ? `<figure class="imagem"><img src="data:${mime};base64,${readFileSync(coverPath).toString('base64')}" alt="${esc(cover.alt)}"></figure>`
      : '';
    const coverCredit = hasCover
      ? `<br>Imagem da capa: ${esc(cover.credit)} — ${esc(cover.license)} (${esc(cover.sourceUrl)}).`
      : '';
    const lang = work.originalLanguage === 'pt' ? 'pt-PT' : work.originalLanguage;
    await page.setContent(
      `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(work.title)} – ${esc(authors)}</title>
      <style>
        @page { size: A5; margin: 18mm 16mm 20mm; }
        body { font: 11pt/1.5 Georgia, 'Times New Roman', serif; color: #111; }
        h1, h2, h3 { font-family: Georgia, serif; line-height: 1.2; break-after: avoid; }
        .capa { break-after: page; display: flex; flex-direction: column; justify-content: center; min-height: 160mm; }
        .capa h1 { font-size: 26pt; margin: 0 0 8pt; }
        .capa .autor { font-size: 14pt; margin: 0 0 28pt; }
        .capa .nota { font: 8.5pt/1.45 Helvetica, Arial, sans-serif; color: #333; border-top: 0.5pt solid #999; padding-top: 8pt; }
        .capa .imagem { margin: 0 0 14pt; text-align: center; }
        .capa .imagem img { display: inline-block; max-width: 62mm; max-height: 78mm; width: auto; height: auto; border: 0.5pt solid #bbb; }
        .parte { break-before: page; }
        table { border-collapse: collapse; max-width: 100%; }
        pre { white-space: pre-wrap; }
      </style></head><body>
      <section class="capa" lang="pt-PT">
        ${coverHtml}
        <h1 lang="${lang}">${esc(work.title)}</h1>
        <p class="autor">${esc(authors)}</p>
        <p class="nota">Texto integral em domínio público, obtido de ${esc(entry.sourceName)} (${esc(entry.sourceUrl)}). ${esc(entry.license)}.<br>
        Edição digital preparada pela Biblioteca Geral da Tuga (projeto de demonstração). Não é a digitalização de nenhuma edição em papel.${coverCredit}</p>
      </section>
      <main>${text}</main></body></html>`,
      { waitUntil: 'load' },
    );
    await page.pdf({
      path: file,
      format: 'A5',
      printBackground: false,
      tagged: true,
      outline: true,
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: '<div style="font:8px Helvetica,Arial,sans-serif;width:100%;text-align:center;color:#555"><span class="pageNumber"></span></div>',
      margin: { top: '18mm', bottom: '20mm', left: '16mm', right: '16mm' },
    });
    built++;
  } catch (e) {
    failed.push(entry.workId);
    console.log(`  ✗ ${e.message}`);
  }
}
await browser.close();
console.log(`${built} PDF gerados em ${OUT}/${failed.length ? `; falharam: ${failed.join(' ')}` : ''}`);
