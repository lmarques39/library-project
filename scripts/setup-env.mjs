// Creates .env with a random PAYLOAD_SECRET and staff passwords (once).
// Never overwrites an existing .env, and never prints the secrets: they are
// only written to .env (mode 600, ignored by git). .env.example lists the keys.
import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

mkdirSync('db', { recursive: true });
mkdirSync('media/pdfs', { recursive: true });

const pw = () => randomBytes(18).toString('base64url');
const SHELF = `
# Family shelf (/estante): reader account created by the seed, plus two demo books (local only)
READER_EMAIL=familia@example.org
READER_PASSWORD=${pw()}
SEED_SHELF_DEMO=1
`;

if (existsSync('.env')) {
  // Never overwritten; only the shelf keys are appended when they are missing (names only are printed).
  if (!/^READER_PASSWORD=/m.test(readFileSync('.env', 'utf8'))) {
    appendFileSync('.env', SHELF);
    console.log('.env already exists: added READER_EMAIL, READER_PASSWORD and SEED_SHELF_DEMO (the rest is unchanged).');
  } else {
    console.log('.env already exists: left unchanged.');
  }
  process.exit(0);
}
// 32 random bytes = 256-bit secret (64 hex chars). Passwords: 18 random bytes
// = 24 URL-safe characters (the policy asks for at least 12).
writeFileSync(
  '.env',
  `# Local development only. Not committed (see .gitignore and .env.example).
PAYLOAD_SECRET=${randomBytes(32).toString('hex')}
DATABASE_URI=file:./db/payload.sqlite
SITE_URL=http://localhost:3000

# Staff accounts created by the seed (log in at /admin)
ADMIN_EMAIL=admin@example.org
ADMIN_PASSWORD=${pw()}
LIBRARIAN_EMAIL=bm-lisboa@example.org
LIBRARIAN_PASSWORD=${pw()}
${SHELF}`,
  { mode: 0o600 },
);
console.log('.env created (secret and staff passwords are only in that file).');
