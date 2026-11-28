---
name: library-deploy
description: Deploy Biblioteca Geral da Tuga to production (Vercel project bibliotuga + Turso + Vercel Blob) — run migrations against Turso before a push, (re)seed production safely, verify the live site, and avoid the known traps (migrate:fresh half-failing, Turso ECONNRESET, shared seed context, .env.production.local). Use whenever a change touches Payload collections/migrations, data/*.json, uploads, or before telling the user to push.
---

# Deploy: Vercel + Turso + Vercel Blob

The user pushes to GitHub themselves (`main` → automatic Vercel deploy). Never push for them. Give them the commands:

```bash
git add -A && git status   # .env, .env.vercel-production, .vercel, db/, media/, reports/ must NOT appear
git commit -m "…"
gh auth switch -u lmarques39 && git push origin main && gh auth switch -u luismarques-tech
```

## Where things live
- Vercel project **bibliotuga** (team lmarques39s-projects), production URL https://bibliotuga.vercel.app, functions pinned to `dub1` (`vercel.json`). The repo is linked locally (`.vercel/`, gitignored).
- Turso DB **biblioteca-tuga** (aws-eu-west-1). CLI: `turso db shell biblioteca-tuga "select count(*) from items;"`.
- Blob store **bibliotuga-media** (dub1, public). Prefixes `pdfs/` and `covers/`; filenames carry a random suffix.
- Production secrets (PAYLOAD_SECRET, DATABASE_URI, DATABASE_AUTH_TOKEN, BLOB_READ_WRITE_TOKEN, prod staff passwords) are in **`.env.vercel-production`** (chmod 600, gitignored). Never print or read its values into the conversation; only `source` it.
- **Never** name it `.env.production.local`: Next auto-loads that in local builds, so the e2e tests would write to production.
- Local dev and tests use `.env` (SQLite file + `media/`). Without `BLOB_READ_WRITE_TOKEN`, the Blob plugin is off.

## 1. Schema changed (new migration) → migrate Turso BEFORE the user pushes
```bash
npm run payload -- migrate:create <name>    # check the SQL: additive only, no DROP TABLE / table rebuild
npm run payload -- migrate                  # local
set -a; source .env.vercel-production; set +a
npm run payload -- migrate                  # production (Turso)
npm run payload -- migrate:status           # every migration must show Ran = Yes
```
- Payload runs a migration in a transaction where `PRAGMA foreign_keys=OFF` has no effect. A table rebuild (DROP + recreate, generated when a NOT NULL column changes) can cascade-delete related rows on Turso. Avoid it: hide or soft-deprecate fields instead.
- If a rebuild is unavoidable, follow `migrations/20261128_122430_username_login.ts`:
  - list the children with `select m.name, p."from", p.on_delete from sqlite_master m join pragma_foreign_key_list(m.name) p where p."table"='<table>'`;
  - copy the CASCADE children aside (`CREATE TABLE __keep_x AS SELECT *`) and save the SET NULL references;
  - after the rebuild, restore them with `INSERT OR IGNORE` / `UPDATE … WHERE id IN`;
  - compare the counts before and after, and throw so the transaction rolls back.
- Also read the generated INSERT…SELECT: drizzle can select a column that does not exist yet. The username migration did; it is fixed to `NULL`.
- Before a risky migration:
  - back up Turso with `turso db shell biblioteca-tuga .dump > db/turso-backup-<date>.sql` (gitignored, umask 077);
  - restore that dump into a scratch SQLite with `sqlite3 x.sqlite < dump`;
  - run `DATABASE_URI=file:x.sqlite npm run payload -- migrate` on it first.

## 2. Data changed (data/*.json, PDFs, covers) → re-seed production
The seed is all-or-nothing: it skips when editions already exist.
```bash
set -a; source .env.vercel-production; set +a
# 1. empty the Blob store (otherwise old files stay as orphans)
node --input-type=module -e 'import {list,del} from "@vercel/blob"; let c; do { const r = await list({cursor:c,limit:1000}); if (r.blobs.length) await del(r.blobs.map(b=>b.url)); c = r.cursor } while (c)'
# 2. drop and recreate the schema — then CHECK it really finished
npm run payload -- migrate:fresh --force-accept-warning
npm run payload -- migrate:status           # all "Yes"; a network blip can leave it half-done ("no such column: prefix")
# 3. seed in the background (about 10–11 min) and verify
npm run seed > "$CLAUDE_JOB_DIR/tmp/seed-prod.log" 2>&1
turso db shell biblioteca-tuga "select count(*) from items; select count(*) from files;"
```
- Costs about 100 Blob advanced operations per full seed (Hobby: 2,000/month). Don't repeat it without need.
- `npm run db:reset` refuses to run against Turso or with a Blob token; that is intended.

Known traps (already fixed in `scripts/seed.ts`; keep them fixed):
- Each `payload.create` must get its own `context` object (`opts()`). The Blob plugin sets `req.context.skipCloudStorage` after an upload, and a shared object silently skipped every later upload.
- Turso can drop a connection mid-seed (ECONNRESET / "fetch failed"). `withRetry` retries transient errors and treats a duplicate id on retry as done.

## 3. After the user pushes
```bash
git fetch -q origin && git log --oneline -1 origin/main
vercel ls bibliotuga | head -8               # wait for ● Ready (Monitor until-loop, not sleep)
vercel inspect <deployment-url> --logs | grep -E "Generating static|Build Completed|rror"
```
Smoke test (curl and a Playwright script with the iPhone SE profile):
- `/`, `/livro/<id>-<slug>`, `/pesquisa?q=eca`, `/sobre` → 200;
- `/api/users` → 403; a POST to a download route → 405;
- security headers present (`curl -sI`): CSP, HSTS, nosniff, DENY;
- a download works and no `blob.vercel-storage.com` URL appears in the HTML;
- no console errors; no horizontal overflow at 320/375.

## Free-tier facts (Hobby, checked 2026-11-28)
- Exceeding a limit blocks the feature for about 30 days; nothing is ever billed.
  - Blob: 1 GB storage, 10 GB/month transfer, 2,000 advanced ops.
  - Functions: 4.5 MB request/response body, streamed responses exempt.
  - Turso: 500 M rows read/month.
- Firewall on Hobby: 3 custom rules, of which 1 rate-limit rule (per IP). Bot Protection and Attack Mode are free. Blocked traffic doesn't count.
- The user can see usage under Dashboard → Usage, or with `vercel billing usage` (CLI ≥ 65.11).
