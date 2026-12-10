import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { startPlatformSite } from './platform-site';
import { siteFolderOf, startStaticServer } from './static-server';

/**
 * With no `BASE_URL`, serves the built site on a free port and puts its
 * address in `BASE_URL` for the tests; returns the function that stops it.
 * With one, the tests run against that address and nothing is started.
 */
/** True when this run names the `platform` project, or the environment asks for its site. */
function wantsPlatform(): boolean {
  const args = process.argv.join(' ');
  return (
    process.env['ORBIT_E2E_PLATFORM'] === '1' ||
    /--project[= ]platform\b/.test(args)
  );
}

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
  // The platform journeys need the local harness, so their site is made only
  // when that project is asked for: the other projects never look for Docker.
  const stopPlatform = wantsPlatform()
    ? await startPlatformSite(output)
    : undefined;
  return async () => {
    await stopPlatform?.();
    await new Promise<void>((done) => {
      server.closeAllConnections();
      server.close(() => done());
    });
  };
}
