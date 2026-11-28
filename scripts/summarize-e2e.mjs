// Prints a compact summary of reports/e2e-results.json (Playwright JSON reporter).
import { readFileSync } from 'node:fs';

const r = JSON.parse(readFileSync('reports/e2e-results.json', 'utf8'));
console.log(JSON.stringify(r.stats));
const fails = [];
const walk = (s) => {
  for (const sp of s.specs ?? [])
    for (const t of sp.tests)
      for (const res of t.results)
        if (res.status !== 'passed' && res.status !== 'skipped')
          fails.push(`[${t.projectName}] ${sp.title}: ${(res.error?.message ?? '').replace(/\x1b\[[0-9;]*m/g, '').slice(0, 600)}`);
  (s.suites ?? []).forEach(walk);
};
r.suites.forEach(walk);
console.log(`${fails.length} failed`);
fails.forEach((f) => console.log(`\n${f}`));
