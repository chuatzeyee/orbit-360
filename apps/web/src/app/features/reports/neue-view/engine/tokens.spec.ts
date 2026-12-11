import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { MotionTokens } from './engine.contract';
import { DEFAULT_TOKENS, curve, parseMs, readTokens } from './tokens';

/** The custom property each token is read from, with the literal value the token sheet gives it. */
const LITERALS: Readonly<Record<string, string>> = {
  '--nv-dur-micro': '120ms',
  '--nv-dur-exit': '180ms',
  '--nv-dur-short': '220ms',
  '--nv-dur-long': '420ms',
  '--nv-dur-back': '600ms',
  '--nv-dur-line': '640ms',
  '--nv-dur-stage': '720ms',
  '--nv-dur-draw': '1200ms',
  '--nv-dur-dwell': '6000ms',
  '--nv-step': '56ms',
  '--nv-dur-fade': '180ms',
  '--nv-arrive': 'cubic-bezier(0.16, 1, 0.3, 1)',
  '--nv-leave': 'cubic-bezier(0.7, 0, 0.84, 0)',
  '--nv-travel': 'cubic-bezier(0.65, 0, 0.35, 1)',
  '--nv-spring': 'cubic-bezier(0.3, 1.45, 0.5, 1)',
};

function stageWith(over: Readonly<Record<string, string>> = {}): HTMLElement {
  const stage = document.createElement('div');
  for (const [name, value] of Object.entries({ ...LITERALS, ...over })) {
    stage.style.setProperty(name, value);
  }
  document.body.append(stage);
  return stage;
}

/** Runs with ngDevMode as given, and puts back what it was. */
function inMode<T>(dev: boolean, run: () => T): T {
  const holder = globalThis as { ngDevMode?: unknown };
  const before = holder.ngDevMode;
  holder.ngDevMode = dev;
  try {
    return run();
  } finally {
    holder.ngDevMode = before;
  }
}

describe('the motion tokens of the stage', () => {
  afterEach(() => document.body.replaceChildren());

  describe('parseMs', () => {
    it('reads milliseconds and seconds', () => {
      expect(parseMs('120ms')).toBe(120);
      expect(parseMs('0.6s')).toBe(600);
      expect(parseMs(' 56ms ')).toBe(56);
      // As the production build writes them.
      expect(parseMs('.6s')).toBe(600);
      expect(parseMs('1.2s')).toBe(1200);
    });

    it('throws naming the token for anything else', () => {
      expect(() => parseMs('', '--nv-dur-fade')).toThrow('--nv-dur-fade');
      expect(() => parseMs('var(--motion-press)', '--nv-dur-micro')).toThrow(
        '--nv-dur-micro',
      );
      expect(() => parseMs('12')).toThrow();
    });
  });

  describe('curve', () => {
    const travel = curve('cubic-bezier(0.65, 0, 0.35, 1)');

    it('begins at nothing and ends whole', () => {
      expect(travel.at(0)).toBe(0);
      expect(travel.at(1)).toBe(1);
    });

    it('is half way at half its time, being symmetric', () => {
      expect(Math.abs(travel.when(0.5) - 0.5)).toBeLessThan(0.001);
    });

    it('reads the same curve both ways', () => {
      for (let step = 1; step < 10; step += 1) {
        const x = step / 10;

        expect(Math.abs(travel.when(travel.at(x)) - x)).toBeLessThan(0.001);
      }
    });
  });

  describe('readTokens', () => {
    it('reads the values this spec types for the sheet as the defaults', () => {
      expect(readTokens(stageWith())).toEqual(DEFAULT_TOKENS);
    });

    it('holds the defaults equal to the token sheet itself, with the product tokens it points at resolved', () => {
      const sheet = (path: string): string =>
        readFileSync(join(process.cwd(), 'apps/web/src', path), 'utf8');
      /** What a sheet declares a custom property as, the first time it does. */
      const declared = (text: string, name: string): string | undefined =>
        new RegExp(`${name}:\\s*([^;]+);`).exec(text)?.[1].trim();
      const stage = sheet(
        'app/features/reports/design-view/styles/_stage-token-parts.scss',
      );
      const product = sheet('styles/_tokens.scss');
      const values = Object.fromEntries(
        Object.keys(LITERALS).map((name) => {
          const value = declared(stage, name) ?? '';
          const pointed = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
          return [name, pointed ? (declared(product, pointed) ?? '') : value];
        }),
      );

      expect(values).toEqual(LITERALS);
      expect(readTokens(stageWith(values))).toEqual(DEFAULT_TOKENS);
    });

    it('throws naming the token that does not parse, in development', () => {
      const stage = stageWith({ '--nv-dur-stage': 'soon' });

      expect(() => inMode(true, () => readTokens(stage))).toThrow(
        '--nv-dur-stage',
      );
    });

    it('throws naming a curve that does not parse, in development', () => {
      const stage = stageWith({ '--nv-travel': 'ease-in-out' });

      expect(() => inMode(true, () => readTokens(stage))).toThrow(
        '--nv-travel',
      );
    });

    it('takes the default for a token that does not parse, in production', () => {
      const stage = stageWith({
        '--nv-dur-stage': 'soon',
        '--nv-travel': 'ease-in-out',
        '--nv-step': '0.1s',
      });

      expect(inMode(false, () => readTokens(stage))).toEqual({
        ...DEFAULT_TOKENS,
        step: 100,
      } satisfies MotionTokens);
    });
  });
});

describe('the tokens at a theme’s pace', () => {
  it('scales every duration and the stagger, and leaves the hold of a page and the curves', async () => {
    const { DEFAULT_TOKENS, paced } = await import('./tokens');
    const slow = paced(DEFAULT_TOKENS, 1.5);

    expect(slow.stage).toBe(1080);
    expect(slow.step).toBe(84);
    expect(slow.dwell).toBe(DEFAULT_TOKENS.dwell);
    expect(slow.arrive).toBe(DEFAULT_TOKENS.arrive);
    expect(paced(DEFAULT_TOKENS, 1)).toBe(DEFAULT_TOKENS);
    expect(paced(DEFAULT_TOKENS, 0)).toBe(DEFAULT_TOKENS);
  });
});
