import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { THEME_CASES, ThemeCase } from './theme-cases';

// The start-up script is a plain file of the product (no inline script), so it
// cannot be imported. The test evaluates its text against a stand-in storage, device
// setting and document, one case at a time.
const SCRIPT_PATH = join(process.cwd(), 'apps/web/public/theme-init.js');

interface Outcome {
  readonly attributes: Readonly<Record<string, string>>;
  readonly keysRead: readonly string[];
  readonly queries: readonly string[];
  readonly keysRemoved: readonly string[];
}

function runScript(testCase: ThemeCase): Outcome {
  const attributes: Record<string, string> = {};
  const keysRead: string[] = [];
  const queries: string[] = [];
  const keysRemoved: string[] = [];
  const storage = {
    removeItem(key: string): void {
      if (testCase.stored === 'refused') {
        throw new Error('storage is refused');
      }
      keysRemoved.push(key);
    },
    getItem(key: string): string | null {
      keysRead.push(key);
      if (testCase.stored === 'refused') {
        throw new Error('storage is refused');
      }
      return testCase.stored;
    },
  };
  const matchMedia = (query: string) => {
    queries.push(query);
    return { matches: testCase.deviceIsDark };
  };
  const document = {
    documentElement: {
      setAttribute(name: string, value: string): void {
        attributes[name] = value;
      },
    },
  };
  const text = existsSync(SCRIPT_PATH) ? readFileSync(SCRIPT_PATH, 'utf8') : '';
  new Function('localStorage', 'matchMedia', 'document', text)(
    storage,
    matchMedia,
    document,
  );
  return { attributes, keysRead, queries, keysRemoved };
}

describe('theme-init.js', () => {
  for (const testCase of THEME_CASES) {
    it(testCase.title, () => {
      expect(runScript(testCase).attributes).toEqual({
        'data-theme': testCase.expected,
      });
    });
  }

  it('reads the key orbit360.theme and, with nothing stored, does not ask the device', () => {
    const outcome = runScript({
      title: '',
      stored: null,
      deviceIsDark: true,
      expected: 'light',
    });

    expect(outcome.keysRead).toEqual(['orbit360.theme']);
    expect(outcome.queries).toEqual([]);
  });

  it('asks the device only for its colour scheme, and only when device is stored', () => {
    const outcome = runScript({
      title: '',
      stored: 'device',
      deviceIsDark: true,
      expected: 'dark',
    });

    expect(outcome.queries).toEqual(['(prefers-color-scheme: dark)']);
  });

  it('removes the stored look of the time when there was a choice, and reads it nowhere', () => {
    const outcome = runScript({
      title: '',
      stored: 'dark',
      deviceIsDark: false,
      expected: 'dark',
    });

    expect(outcome.keysRemoved).toEqual(['orbit360.look']);
    expect(outcome.keysRead).toEqual(['orbit360.theme']);
  });

  it('still sets the theme where storage is refused', () => {
    const outcome = runScript({
      title: '',
      stored: 'refused',
      deviceIsDark: false,
      expected: 'light',
    });

    expect(outcome.attributes).toEqual({ 'data-theme': 'light' });
    expect(outcome.keysRemoved).toEqual([]);
  });

  it('is one small file that imports nothing and leaves nothing behind', () => {
    const text = readFileSync(SCRIPT_PATH, 'utf8');

    expect(Buffer.byteLength(text)).toBeLessThan(1024);
    expect(text).not.toMatch(/\bimport\b|\brequire\b|\bfetch\b/);
    expect(text).not.toMatch(/\b(window|globalThis|self)\s*\.\s*\w+\s*=/);
  });
});
