import { defineConfig, devices } from '@playwright/test';

// Staff credentials for the CMS tests come from .env (created by `npm run setup`).
try {
  process.loadEnvFile('.env');
} catch {
  /* CMS tests will skip themselves */
}

const PORT = 4173;

// Tests run against the production build (`npm run build`) served by
// `next start`, with the seeded SQLite database.
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'reports/e2e-results.json' }]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'pt-PT',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'light', use: { ...devices['Desktop Chrome'], colorScheme: 'light' } },
    { name: 'dark', use: { ...devices['Desktop Chrome'], colorScheme: 'dark' } },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
