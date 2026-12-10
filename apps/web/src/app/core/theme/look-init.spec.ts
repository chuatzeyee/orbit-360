import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// The start-up script is a plain file of the product, so it cannot be imported:
// the test evaluates its text against a stand-in storage and document.
const SCRIPT_PATH = join(process.cwd(), 'apps/web/public/look-init.js');

function runScript(stored: string | null | 'refused'): Record<string, string> {
  const attributes: Record<string, string> = {};
  const storage = {
    getItem(): string | null {
      if (stored === 'refused') throw new Error('storage is refused');
      return stored;
    },
  };
  const document = {
    documentElement: {
      setAttribute(name: string, value: string): void {
        attributes[name] = value;
      },
    },
  };
  new Function('localStorage', 'document', readFileSync(SCRIPT_PATH, 'utf8'))(
    storage,
    document,
  );
  return attributes;
}

describe('look-init.js', () => {
  it('marks the page for the Instrument look only when that is stored', () => {
    expect(runScript('instrument')).toEqual({ 'data-look': 'instrument' });
  });

  it('marks the page for Instrument x Luminous with its own name', () => {
    expect(runScript('instrument-luminous')).toEqual({
      'data-look': 'instrument-luminous',
    });
  });

  it.each([null, 'luminous', 'sepia', 'refused'] as const)(
    'leaves the default look for %s',
    (stored) => {
      expect(runScript(stored)).toEqual({});
    },
  );

  it('is one small file that imports nothing and leaves nothing behind', () => {
    const text = readFileSync(SCRIPT_PATH, 'utf8');
    expect(Buffer.byteLength(text)).toBeLessThan(1024);
    expect(text).not.toMatch(/\bimport\b|\brequire\b|\bfetch\b/);
  });
});
