import {
  type AnimateCall,
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import { TOKENS } from '../testing/scene.testing';
import type { NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';

const STAGE = [0, 0, 1000, 800] as const;

type Box = readonly [number, number, number, number];

function place(el: Element, [left, top, width, height]: Box): void {
  el.getBoundingClientRect = () =>
    ({
      left,
      top,
      width,
      height,
      right: left + width,
      bottom: top + height,
    }) as DOMRect;
}

/** A scene as the frame draws it: the window, its page, its scroller, and what the spec puts in it. */
function sceneOf(key: string, enter: string, body: string): HTMLElement {
  const scene = document.createElement('section');
  scene.className = 'nv-scene';
  scene.dataset['key'] = key;
  scene.dataset['enter'] = enter;
  scene.innerHTML = `<div class="nv-scene__in"><div class="nv-scene__body">${body}</div></div>`;
  document.body.append(scene);
  return scene;
}

function chromeOf(): HTMLElement {
  const chrome = document.createElement('div');
  chrome.className = 'nv-chrome';
  chrome.innerHTML = '<div class="nv-chrome__in"></div>';
  document.body.append(chrome);
  return chrome;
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

describe('a move of the reel engine', () => {
  let animate: AnimateStandIn;
  let engine: NeueEngine;
  /** Every animation started on an element, with the call that asked for it. */
  let started: { readonly call: AnimateCall; readonly animation: Animation }[];
  /** Told of every animation as it is asked for, where a spec wants to hear. */
  let heard: (() => void) | null = null;

  const on = (el: Element | null): readonly AnimateCall[] =>
    animate.calls.filter(({ target }) => target === el);
  const stateOf = (el: Element | null): readonly string[] =>
    started
      .filter(({ call }) => call.target === el)
      .map(({ animation }) => animation.playState);

  beforeEach(() => {
    animate = standInForAnimate();
    started = [];
    heard = null;
    const play = Element.prototype.animate;
    vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
      this: Element,
      ...asked
    ) {
      heard?.();
      const animation = play.apply(this, asked);
      started.push({
        call: animate.calls[animate.calls.length - 1],
        animation,
      });
      return animation;
    });
    document.body.style.setProperty('--nv-bar-top', '100px');
    place(document.body, STAGE);
    engine = new ReelEngine(document.body, () => null, TOKENS);
  });

  afterEach(() => {
    // The spy on animate is taken off before the stand-in it spies on, or it would put it back.
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    animate.restore();
    document.body.replaceChildren();
    document.body.removeAttribute('style');
    Reflect.deleteProperty(document.body, 'getBoundingClientRect');
  });

  const moveOf = (
    from: HTMLElement,
    to: HTMLElement,
    over: Partial<Parameters<NeueEngine['move']>[0]> = {},
  ) =>
    engine.move({
      from,
      to,
      dir: 1,
      kinds: {},
      chrome: chromeOf(),
      ghost: null,
      ...over,
    });

  describe('the end of a move', () => {
    it('comes when the gate has run: the move, and the last carried thing with it', async () => {
      const from = sceneOf('cover', 'rise', '<p data-in="rise"></p>');
      const to = sceneOf('how-to-read', 'wipe', '<p data-in="rise"></p>');
      const chrome = chromeOf();

      const { done } = moveOf(from, to, { chrome });

      const gate = on(to).find(
        ({ frames }) =>
          JSON.stringify(frames) === JSON.stringify({ opacity: [1, 1] }),
      );
      expect(gate?.options).toEqual({ duration: 720 });
      expect(await settled(done)).toBe(false);
      animate.finishAll();
      expect(await settled(done)).toBe(true);
      // The window, the chrome and the leaving words are let go; nothing holds the scenes.
      expect(stateOf(to).every((state) => state === 'idle')).toBe(true);
      expect(stateOf(chrome)).toEqual(['idle']);
      expect(stateOf(from.querySelector('p'))).toEqual(['idle']);
    });

    it('lets the entrance of the arriving scene play on after the gate', async () => {
      const to = sceneOf(
        'how-to-read',
        'wipe',
        '<p data-in="rise" data-o="9"></p>',
      );
      let gate: Animation | null = null;

      const { done } = moveOf(sceneOf('cover', 'rise', ''), to);
      for (const { call, animation } of started) {
        if (
          JSON.stringify(call.frames) === JSON.stringify({ opacity: [1, 1] })
        ) {
          gate = animation;
        }
      }
      (gate as Animation | null)?.finish();

      expect(await settled(done)).toBe(true);
      expect(stateOf(to.querySelector('p'))).toEqual(['running']);
    });

    it('is forced by finish: every animation of the move cancelled, both scenes settled, done resolved', async () => {
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
      const from = sceneOf('cover', 'rise', '<p data-in="rise"></p>');
      const to = sceneOf(
        'how-to-read',
        'wipe',
        '<p data-in="rise"></p><b data-count="8.3">8.3</b>',
      );
      const chrome = chromeOf();

      const { done } = moveOf(from, to, { chrome });
      expect(to.querySelector('b')?.textContent).toBe('0.0');
      engine.finish();

      expect(await settled(done)).toBe(true);
      expect(started.length).toBeGreaterThan(5);
      expect(
        started.every(({ animation }) => animation.playState === 'idle'),
      ).toBe(true);
      expect(to.querySelector('b')?.textContent).toBe('8.3');
      // Nothing is left for the stand-in to end, and finishing again does nothing.
      engine.finish();
      expect(() => animate.finishAll()).not.toThrow();
    });

    it('of the move that is running comes when another begins', async () => {
      const first = moveOf(
        sceneOf('cover', 'rise', ''),
        sceneOf('how-to-read', 'wipe', ''),
      );
      const second = moveOf(
        sceneOf('how-to-read', 'wipe', ''),
        sceneOf('overall', 'rise', ''),
      );

      expect(await settled(first.done)).toBe(true);
      expect(await settled(second.done)).toBe(false);
      animate.finishAll();
      expect(await settled(second.done)).toBe(true);
    });
  });

  it('reads every rectangle and every computed style of a move before it animates anything', () => {
    const from = sceneOf(
      'overall',
      'rise',
      '<h2 class="nv-title" data-carry="t" data-in="words">a</h2><i data-carry="who-0" style="font-size: 20px">b</i>',
    );
    const to = sceneOf(
      'section-2',
      'wipe',
      '<h2 class="nv-title" data-in="words"><span class="nv-w__i">a</span></h2><i data-carry="who-0" data-fit="font" style="font-size: 10px">b</i><svg data-in="draw"><path class="nv-d"></path></svg><span class="nv-wash--live"><b data-count="8.3">8.3</b></span>',
    );
    const log: string[] = [];
    for (const el of [
      ...Array.from(from.querySelectorAll('[data-carry]')),
      ...Array.from(to.querySelectorAll('[data-carry], .nv-title')),
    ]) {
      el.getBoundingClientRect = () => {
        log.push('rect');
        return {
          left: 100,
          top: 300,
          width: 100,
          height: 20,
          right: 200,
          bottom: 320,
        } as DOMRect;
      };
    }
    document.body.getBoundingClientRect = () => {
      log.push('rect');
      return {
        left: 0,
        top: 0,
        width: 1000,
        height: 800,
        right: 1000,
        bottom: 800,
      } as DOMRect;
    };
    (to.querySelector('.nv-d') as SVGPathElement).getTotalLength = () => {
      log.push('length');
      return 10;
    };
    const read = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((...asked) => {
      log.push('style');
      return read(...asked);
    });
    heard = () => log.push('animate');

    moveOf(from, to);

    const first = log.indexOf('animate');
    expect(first).toBeGreaterThan(0);
    expect(log.slice(0, first)).toContain('rect');
    expect(log.slice(0, first)).toContain('style');
    expect(log.slice(0, first)).toContain('length');
    expect(new Set(log.slice(first))).toEqual(new Set(['animate']));
  });

  it('is a cut under reduced motion, as the still engine moves: two pages are never seen at once', async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const to = sceneOf('how-to-read', 'wipe', '<p data-in="rise"></p>');
    const chrome = chromeOf();

    const { done, entranceEnd } = moveOf(sceneOf('cover', 'rise', ''), to, {
      chrome,
    });

    expect(entranceEnd).toBe(0);
    expect(animate.calls).toEqual(
      [to, chrome].map((target) => ({
        target,
        frames: [{ opacity: 0 }, { opacity: 1 }],
        options: { duration: 0 },
      })),
    );
    animate.finishAll();
    expect(await settled(done)).toBe(true);
  });
});
