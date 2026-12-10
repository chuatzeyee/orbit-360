import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { siteFolderOf, startStaticServer } from './static-server';

/**
 * With no `BASE_URL`, serves the built site on a free port and puts its
 * address in `BASE_URL` for the tests; returns the function that stops it.
 * With one, the tests run against that address and nothing is started.
 */
export default async function globalSetup(): Promise<
  (() => Promise<void>) | undefined
> {
  if (process.env['BASE_URL']) {
    return undefined;
  }
  const output = resolve(__dirname, '../../../../dist/apps/web/browser');
  if (!existsSync(resolve(output, '404.html'))) {
    throw new Error(
      `No built site in ${output}. Run "npm run build:pages" first.`,
    );
  }
  const folder = siteFolderOf(output);
  const { server, origin } = await startStaticServer(output, folder);
  process.env['BASE_URL'] = origin + folder;
  return () =>
    new Promise<void>((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
}
