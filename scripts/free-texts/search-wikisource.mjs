// Finds candidate pages on Portuguese Wikisource for each work (by title, then
// checks the author appears on the page). Output is reviewed by hand before use.
// Sequential and slow on purpose (be gentle with Wikimedia's API).
import { readFileSync, writeFileSync } from 'node:fs';

const UA = 'BibliotecaGeralDaTuga-demo/0.1 (educational project; non-commercial)';
const API = 'https://pt.wikisource.org/w/api.php';
const works = JSON.parse(readFileSync('data/works.json', 'utf8'));
const persons = new Map(JSON.parse(readFileSync('data/persons.json', 'utf8')).map((p) => [p.id, p]));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const GAP = 2500;
async function api(params, attempt = 0) {
  const url = `${API}?${new URLSearchParams({ format: 'json', formatversion: '2', maxlag: '5', ...params })}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA } });
  if (res.status === 429 || res.status === 503) {
    if (attempt >= 6) throw new Error(`${res.status} after retries: ${url}`);
    const wait = Math.max(Number(res.headers.get('retry-after') ?? 0) * 1000, 15000 * 2 ** attempt);
    console.log(`  (${res.status}; a aguardar ${Math.round(wait / 1000)} s)`);
    await sleep(wait);
    return api(params, attempt + 1);
  }
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  await sleep(GAP);
  return res.json();
}

import { existsSync } from 'node:fs';
const OUT = 'scripts/free-texts/wikisource-candidates.json';
const out = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : [];
const done = new Set(out.map((o) => o.workId));
for (const w of works) {
  if (done.has(w.id)) continue;
  const author = persons.get(w.authorIds[0]);
  const surname = author.name.split(' ').at(-1);
  const r = await api({ action: 'query', list: 'search', srsearch: `${w.title} ${surname}`, srnamespace: '0', srlimit: '6' });
  const hits = (r.query?.search ?? []).map((h) => h.title);
  // Prefer a page whose title is (or starts with) the work's title.
  const t = fold(w.title);
  const best = hits.find((h) => fold(h) === t) ?? hits.find((h) => fold(h).startsWith(t)) ?? null;
  let authorOk = false;
  let subpages = 0;
  if (best) {
    const p = await api({ action: 'parse', page: best, prop: 'text|links', redirects: '1' });
    const html = p.parse?.text ?? '';
    authorOk = fold(html).includes(fold(surname));
    subpages = (p.parse?.links ?? []).filter((l) => l.ns === 0 && l.title.startsWith(`${p.parse.title}/`)).length;
  }
  out.push({ workId: w.id, title: w.title, author: author.name, lang: w.originalLanguage, best, authorOk, subpages, hits });
  console.log(`${w.id} ${w.title} → ${best ?? '—'} ${best ? (authorOk ? 'author✓' : 'author?') : ''} ${subpages ? `(${subpages} subpáginas)` : ''}`);
  writeFileSync(OUT, JSON.stringify(out, null, 1)); // resumable
}
