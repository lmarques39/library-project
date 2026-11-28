// Downloads the cover images listed in data/covers.json from Wikimedia Commons
// into media/covers/<workId>.<ext> (the input of `npm run seed`).
// Only JPEG, PNG and WebP are kept (checked by magic bytes, never SVG), and the
// licence is re-checked on Commons: anything that is not public domain, CC0,
// CC BY or CC BY-SA is refused. Polite: generic User-Agent, >= 1 s between requests.
//   node scripts/covers/fetch-covers.mjs [--width=800] [--force]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'library-project-builder/1.0';
const FREE = /^(public domain|pd\b|cc0|cc[ -]by(-sa)?\b)/i;
const width = Number(process.argv.find((a) => a.startsWith('--width='))?.split('=')[1] ?? 800);
const force = process.argv.includes('--force');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const kindOf = (b) =>
  b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff
    ? 'jpg'
    : b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      ? 'png'
      : b.subarray(0, 4).toString('latin1') === 'RIFF' && b.subarray(8, 12).toString('latin1') === 'WEBP'
        ? 'webp'
        : null;

async function get(url) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.status === 429) {
      await sleep((Number(res.headers.get('retry-after')) || 20) * 1000 + 2000);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    return res;
  }
  throw new Error(`rate-limited: ${url}`);
}

mkdirSync('media/covers', { recursive: true });
const entries = JSON.parse(readFileSync('data/covers.json', 'utf8'));
for (const e of entries) {
  if (!force && existsSync(`media/covers/${e.file}`)) continue;
  const q = new URLSearchParams({
    action: 'query', format: 'json', prop: 'imageinfo', titles: e.commonsTitle,
    iiprop: 'url|extmetadata|mime', iiurlwidth: String(width),
  });
  const page = Object.values((await (await get(`${API}?${q}`)).json()).query.pages)[0];
  const info = page.imageinfo?.[0];
  const licence = info?.extmetadata?.LicenseShortName?.value ?? '';
  if (!info || !FREE.test(licence)) throw new Error(`${e.workId}: not a free licence (${licence || 'unknown'})`);
  await sleep(1500);
  const bytes = Buffer.from(await (await get(info.thumburl ?? info.url)).arrayBuffer());
  const kind = kindOf(bytes);
  if (!kind) throw new Error(`${e.workId}: not a JPEG/PNG/WebP file`);
  const file = `${e.workId}.${kind}`;
  if (file !== e.file) throw new Error(`${e.workId}: expected ${e.file}, got ${file}`);
  writeFileSync(`media/covers/${file}`, bytes);
  console.log(`✓ ${file} (${Math.round(bytes.length / 1024)} KB) ${licence}`);
  await sleep(1500);
}
