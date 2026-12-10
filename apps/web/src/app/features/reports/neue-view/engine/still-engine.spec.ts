import {
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import type { NeueEngine } from './engine.contract';
import { StillEngine } from './still-engine';
import { DEFAULT_TOKENS } from './tokens';

const SHOWN = [{ opacity: 0 }, { opacity: 1 }];

function parts(): {
  readonly from: HTMLElement;
  readonly to: HTMLElement;
  readonly chrome: HTMLElement;
} {
  const [from, to, chrome] = [0, 1, 2].map(() => {
    const el = document.createElement('section');
    document.body.append(el);
    return el;
  });
  return { from, to, chrome };
}

/** Whether a promise has resolved by the time the microtasks queued so far have run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => (done = true));
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
  return done;
}

describe('the still engine', () => {
  let animate: AnimateStandIn | null = null;

  const moveOf = (engine: NeueEngine, at = parts()) =>
    engine.move({ ...at, dir: 1, kinds: {}, ghost: null });

  afterEach(() => {
    animate?.restore();
    animate = null;
    document.body.replaceChildren();
  });

  it('holds the tokens it was given', () => {
    expect(new StillEngine(DEFAULT_TOKENS).t).toBe(DEFAULT_TOKENS);
  });

  it('plays no entrance: enter returns 0 and animates nothing', () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
    const scene = document.createElement('section');
    scene.innerHTML = '<h2 data-in="words"></h2><b data-count="8.3">8.3</b>';

    expect(engine.enter(scene, { kinds: {} })).toBe(0);
    engine.settle(scene);

    expect(animate.calls).toEqual([]);
    expect(scene.querySelector('b')?.textContent).toBe('8.3');
  });

  it('moves by one fade of the arriving scene and one of the chrome', async () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
    const at = parts();

    const { done, entranceEnd } = moveOf(engine, at);

    expect(entranceEnd).toBe(0);
    expect(animate.calls).toEqual([
      {
        target: at.to,
        frames: SHOWN,
        options: { duration: DEFAULT_TOKENS.fade },
      },
      {
        target: at.chrome,
        frames: SHOWN,
        options: { duration: DEFAULT_TOKENS.fade },
      },
    ]);
    expect(await settled(done)).toBe(false);
    animate.finishAll();
    expect(await settled(done)).toBe(true);
  });

  it('ends a move at once when told to finish', async () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);

    const { done } = moveOf(engine);
    engine.finish();

    expect(await settled(done)).toBe(true);
    // Nothing is left for the stand-in to end.
    expect(() => animate?.finishAll()).not.toThrow();
  });

  it('ends the move that is running when another begins', async () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);

    const first = moveOf(engine);
    const second = moveOf(engine);

    expect(await settled(first.done)).toBe(true);
    expect(await settled(second.done)).toBe(false);
    animate.finishAll();
    expect(await settled(second.done)).toBe(true);
  });

  it('resolves a move at once where the document cannot animate', async () => {
    expect('animate' in Element.prototype).toBe(false);
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);

    const { done } = moveOf(engine);

    expect(await settled(done)).toBe(true);
  });

  it('runs what is set for later on the timeline of the document, once', () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
    const ran = vi.fn();
    const dropped = vi.fn();

    engine.after(DEFAULT_TOKENS.step, ran);
    engine.after(DEFAULT_TOKENS.step, dropped).cancel();
    animate.finishAll();
    animate.finishAll();

    expect(ran).toHaveBeenCalledTimes(1);
    expect(dropped).not.toHaveBeenCalled();
  });

  it('waits by the clock where the document has no timeline', () => {
    vi.useFakeTimers();
    try {
      const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
      const ran = vi.fn();
      const dropped = vi.fn();

      engine.after(DEFAULT_TOKENS.step, ran);
      engine.after(DEFAULT_TOKENS.step, dropped).cancel();
      vi.advanceTimersByTime(DEFAULT_TOKENS.step);

      expect(ran).toHaveBeenCalledTimes(1);
      expect(dropped).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('runs no callback after it is destroyed in the middle of a move and of a wait', async () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
    const ran = vi.fn();

    const { done } = moveOf(engine);
    engine.after(DEFAULT_TOKENS.long, ran);
    engine.destroy();
    animate.finishAll();

    expect(await settled(done)).toBe(true);
    expect(ran).not.toHaveBeenCalled();
    // What is asked of it afterwards starts nothing.
    const asked = animate.calls.length;
    engine.after(DEFAULT_TOKENS.step, ran);
    expect(await settled(moveOf(engine).done)).toBe(true);
    animate.finishAll();
    expect(animate.calls).toHaveLength(asked);
    expect(ran).not.toHaveBeenCalled();
  });

  it('holds no scene still: a dwell never ends, and can be told anything', () => {
    animate = standInForAnimate();
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS);
    const ended = vi.fn();

    const dwell = engine.dwell(document.createElement('i'), 0, ended);
    dwell.pause();
    dwell.play();
    dwell.cancel();
    animate.finishAll();

    expect(animate.calls).toEqual([]);
    expect(ended).not.toHaveBeenCalled();
  });

  it('says where the strip draws a page, and null where no strip is on stage', () => {
    const chrome = document.createElement('div');
    chrome.innerHTML = '<button class="nv-tick" data-i="3"></button>';
    const tick = chrome.querySelector('button') as HTMLElement;
    tick.getBoundingClientRect = () =>
      ({ left: 100, top: 20, width: 30, height: 12 }) as DOMRect;
    const engine: NeueEngine = new StillEngine(DEFAULT_TOKENS, () => chrome);

    expect(engine.tickBar(3)).toEqual({
      left: 100,
      top: 24,
      bottom: 28,
      width: 30,
      height: 4,
      cx: 115,
      cy: 26,
    });
    expect(engine.tickBar(4)).toBeNull();
    expect(new StillEngine(DEFAULT_TOKENS).tickBar(3)).toBeNull();
  });

  it('reads reduced motion from the device, and as not asked for where it cannot be read', () => {
    const before = window.matchMedia;
    try {
      window.matchMedia = undefined as unknown as typeof window.matchMedia;
      expect(new StillEngine(DEFAULT_TOKENS).reduced()).toBe(false);
      window.matchMedia = ((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
      })) as unknown as typeof window.matchMedia;
      expect(new StillEngine(DEFAULT_TOKENS).reduced()).toBe(true);
    } finally {
      window.matchMedia = before;
    }
  });
});
