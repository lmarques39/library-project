// Creates .env with a random PAYLOAD_SECRET and staff passwords (once).
// Never overwrites an existing .env, and never prints the secrets: they are
// only written to .env (mode 600, ignored by git). .env.example lists the keys.
import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

mkdirSync('db', { recursive: true });
mkdirSync('media/pdfs', { recursive: true });

if (existsSync('.env')) {
  console.log('.env already exists: left unchanged.');
  process.exit(0);
}
// 32 random bytes = 256-bit secret (64 hex chars). Passwords: 18 random bytes
// = 24 URL-safe characters (the policy asks for at least 12).
const pw = () => randomBytes(18).toString('base64url');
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
`,
  { mode: 0o600 },
);
console.log('.env created (secret and staff passwords are only in that file).');
