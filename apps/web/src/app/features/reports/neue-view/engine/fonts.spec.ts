import { fontsReady } from './fonts';
import { DEFAULT_TOKENS } from './tokens';

type Load = (font: string) => Promise<unknown>;

/** Puts a font set on the document, and takes it away again. */
function standInForFonts(load: Load): { restore(): void } {
  const before = Object.getOwnPropertyDescriptor(document, 'fonts');
  Object.defineProperty(document, 'fonts', {
    value: { load },
    configurable: true,
  });
  return {
    restore(): void {
      if (before) {
        Object.defineProperty(document, 'fonts', before);
      } else {
        Reflect.deleteProperty(document, 'fonts');
      }
    },
  };
}

function stage(): HTMLElement {
  const el = document.createElement('div');
  el.style.setProperty('--font-display', 'Display');
  el.style.setProperty('--nv-display-weight', '400');
  el.style.fontFamily = 'Body';
  document.body.append(el);
  return el;
}

/** Whether a promise has resolved by the time the microtasks queued so far have run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => (done = true));
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  return done;
}

describe("the wait for the stage's faces", () => {
  let fonts: { restore(): void } | null = null;

  afterEach(() => {
    fonts?.restore();
    fonts = null;
    vi.useRealTimers();
    document.body.replaceChildren();
  });

  it('resolves at once where the document has no font set', async () => {
    expect('fonts' in document).toBe(false);

    expect(await settled(fontsReady(stage(), DEFAULT_TOKENS))).toBe(true);
  });

  it('resolves after one long beat when the faces never load', async () => {
    vi.useFakeTimers();
    const load = vi.fn<Load>(() => new Promise(() => undefined));
    fonts = standInForFonts(load);

    const ready = fontsReady(stage(), DEFAULT_TOKENS);

    expect(load).toHaveBeenCalledTimes(2);
    expect(await settled(ready)).toBe(false);
    vi.advanceTimersByTime(DEFAULT_TOKENS.long - 1);
    expect(await settled(ready)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(await settled(ready)).toBe(true);
  });

  it('resolves when the faces have loaded, and leaves no timer', async () => {
    vi.useFakeTimers();
    let loaded: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (loaded = resolve));
    fonts = standInForFonts(() => gate);

    const ready = fontsReady(stage(), DEFAULT_TOKENS);

    expect(await settled(ready)).toBe(false);
    loaded();
    expect(await settled(ready)).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('asks for the display face and the body face at the weights of the stage', () => {
    const load = vi.fn<Load>(() => Promise.resolve());
    fonts = standInForFonts(load);

    void fontsReady(stage(), DEFAULT_TOKENS);

    const asked = load.mock.calls.map(([font]) => font);
    expect(asked[0]).toMatch(/^400 \S+ Display$/);
    expect(asked[1]).toMatch(/Body$/);
  });

  it('resolves when a face fails to load', async () => {
    fonts = standInForFonts(() => Promise.reject(new Error('no such face')));

    expect(await settled(fontsReady(stage(), DEFAULT_TOKENS))).toBe(true);
  });
});
