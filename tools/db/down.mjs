// Stops and removes the local database and Data API. The data is in memory
// only, so nothing is left behind.
//   node tools/db/down.mjs    (npm run db:down)
import { execFileSync } from 'node:child_process';
import { ENV_FILE, HERE, localEnv } from './local.mjs';

localEnv();
execFileSync(
  'docker',
  ['compose', '--env-file', ENV_FILE, '-f', 'compose.yml', 'down', '--volumes', '--remove-orphans'],
  { cwd: HERE, stdio: 'inherit' },
);
