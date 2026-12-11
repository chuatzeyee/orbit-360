// The platform backend's tests against the local harness (tools/db). They
// are not part of `nx test web`: they need the local database, the Data API
// and the auth stub. Run with `npm run test:platform` after `npm run db:up`
// and `node tools/db/auth-stub.mjs`.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  root,
  resolve: {
    alias: {
      '@orbit360/contract': `${root}libs/contract/src/index.ts`,
      '@orbit360/engine/sample': `${root}libs/engine/src/sample/index.ts`,
      '@orbit360/engine': `${root}libs/engine/src/index.ts`,
    },
  },
  test: {
    environment: 'node',
    include: ['apps/web/src/app/core/backend/platform/**/*.harness.ts'],
    exclude: ['**/testing/**', '**/node_modules/**'],
    globalSetup: ['apps/web/vitest.platform.setup.mjs'],
    // One database: the files run one after another.
    fileParallelism: false,
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
