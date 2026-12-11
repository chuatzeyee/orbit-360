import { defineConfig, devices } from '@playwright/test';

/**
 * Four projects. One run serves one build, so name the project.
 *
 * `journey` walks the application with people in it. It runs against the
 * test-only build (`npm run build:fixture` first), whose backend is in the
 * browser and holds invented people; that build is never published. The
 * global set-up serves it as static files under `/orbit-360/` on a free
 * port, the way the static host does: a deep link is answered by `404.html`
 * with status 404.
 *
 * `shipped` walks the build that is published (`npm run build:pages`
 * first), which holds no organisation and no person: the front door, the
 * addresses that lead to it and the smoke.
 *
 * `smoke` is the short check run against the published address after each
 * deployment: `BASE_URL=https://.../orbit-360/ npx playwright test -c
 * apps/web-e2e/playwright.config.ts --project=smoke`. Without `BASE_URL` it
 * runs against the locally served shipped build.
 *
 * `platform` walks the platform end to end against the LOCAL harness of
 * `tools/db` (Postgres and the Data API in Docker, and the auth stub that
 * stands in for Google). The global set-up copies the built site, points the
 * copy at the harness and serves it, only when this project is named:
 * `npm run db:up && npm run build:pages && npm run e2e:platform`. The other
 * projects need no Docker and never look for it.
 *
 * The address is read from the environment by each test (`support/site.ts`),
 * because the local server's port is known only once it is listening.
 */
export default defineConfig({
  testDir: './src',
  outputDir: './test-results',
  globalSetup: './src/support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  timeout: 120_000,
  expect: { timeout: 10_000 },
  reporter: process.env['CI'] ? [['github'], ['list']] : [['list']],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1440, height: 900 },
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'journey', testMatch: 'journeys/**/*.spec.ts' },
    { name: 'shipped', testMatch: ['shipped/**/*.spec.ts', 'smoke/**/*.spec.ts'] },
    { name: 'smoke', testMatch: 'smoke/**/*.spec.ts' },
    // One database: its journeys run one after another.
    {
      name: 'platform',
      testMatch: 'platform/**/*.spec.ts',
      fullyParallel: false,
    },
  ],
});
