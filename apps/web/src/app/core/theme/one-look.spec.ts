import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

// There was once a choice of looks, marked on the page by an attribute and kept in the
// browser under a key. There is one look now. This spec fails if either comes back:
// the attribute anywhere, or the key anywhere but the one line that removes it.
const ROOTS = ['apps/web/src', 'apps/web/public'].map((folder) =>
  join(process.cwd(), folder),
);
const ATTRIBUTE = ['data', 'look'].join('-');
const KEY = ['orbit360', 'look'].join('.');
const TEXT = /\.(ts|js|html|scss|css|json)$/;

function filesUnder(folder: string): string[] {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}

const said = (word: string): string[] =>
  ROOTS.flatMap(filesUnder)
    .filter((path) => TEXT.test(path))
    .flatMap((path) =>
      readFileSync(path, 'utf8')
        .split('\n')
        .filter((line) => line.includes(word))
        .map(() => relative(process.cwd(), path)),
    );

describe('the one look', () => {
  it('marks the page with no attribute for a look', () => {
    expect(said(ATTRIBUTE)).toEqual([]);
  });

  it('names the stored choice only where the start-up script removes it, and where that is tested', () => {
    expect(said(KEY).sort()).toEqual([
      'apps/web/public/theme-init.js',
      'apps/web/src/app/core/theme/theme-init.spec.ts',
    ]);
  });
});
