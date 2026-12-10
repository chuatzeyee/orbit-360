// @vitest-environment node
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The platform's session never outlives its tab and is never told to another
 * tab: nothing under this folder, or among the platform's pages, may name
 * the browser's lasting storage or a channel between tabs.
 */
const ROOT = join(process.cwd(), 'apps/web/src/app');
const FOLDERS = ['core/platform', 'platform', 'core/auth/google'];

function filesUnder(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) {
      return filesUnder(path);
    }
    return /\.(ts|html)$/.test(entry.name) && !/\.spec\.ts$/.test(entry.name)
      ? [path]
      : [];
  });
}

describe('what the platform keeps', () => {
  const files = FOLDERS.flatMap((folder) => filesUnder(join(ROOT, folder)));

  it('reads the files it is about', () => {
    expect(files.length).toBeGreaterThan(15);
  });

  it.each(['localStorage', 'BroadcastChannel', 'indexedDB', 'document.cookie'])(
    'never names %s',
    (name) => {
      const naming = files.filter((file) =>
        readFileSync(file, 'utf8').includes(name),
      );
      expect(naming).toEqual([]);
    },
  );
});

describe('how the platform writes', () => {
  const files = [...FOLDERS, 'core/auth/pages'].flatMap((folder) =>
    filesUnder(join(ROOT, folder)),
  );

  // No long dash, no middle dot, no bullet: the product's copy uses none.
  it.each([
    ['an em dash', '\u2014'],
    ['an en dash', '\u2013'],
    ['a middle dot', '\u00b7'],
    ['a bullet', '\u2022'],
  ])('never uses %s', (_name, mark) => {
    const using = files.filter((file) =>
      readFileSync(file, 'utf8').includes(mark),
    );
    expect(using).toEqual([]);
  });
});
