import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, sep } from 'node:path';

/**
 * The folder the built site expects to be served under, as on the static
 * host: the base address the build was given, which `version.json` records.
 */
export function siteFolderOf(output: string): string {
  const { base } = JSON.parse(
    readFileSync(join(output, 'version.json'), 'utf8'),
  ) as { base?: string | null };
  if (!base || !base.startsWith('/') || !base.endsWith('/')) {
    throw new Error(
      `The build in ${output} has no base address to be served under.`,
    );
  }
  return base;
}

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

/**
 * Serves a built site the way a static host with no rewrite rules does: a
 * file where there is one, and otherwise `404.html` with status 404. Nothing
 * outside the site's folder is answered.
 */
export function startStaticServer(
  output: string,
  folder: string,
): Promise<{ readonly server: Server; readonly origin: string }> {
  const server = createServer((request, response) => {
    const path = decodeURIComponent(
      new URL(request.url ?? '/', 'http://localhost').pathname,
    );
    if (!path.startsWith(folder)) {
      response.writeHead(404, { 'content-type': TYPES['.txt'] });
      response.end('Not this site');
      return;
    }
    const inside = normalize(path.slice(folder.length));
    let file = join(output, inside === '.' ? 'index.html' : inside);
    if (!file.startsWith(output + sep) && file !== output) {
      response.writeHead(404, { 'content-type': TYPES['.txt'] });
      response.end('Not this site');
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) {
      file = join(file, 'index.html');
    }
    if (!existsSync(file)) {
      response.writeHead(404, { 'content-type': TYPES['.html'] });
      response.end(readFileSync(join(output, '404.html')));
      return;
    }
    response.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    });
    response.end(readFileSync(file));
  });
  return new Promise((resolve) => {
    // Port 0: the system chooses a free one.
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}
