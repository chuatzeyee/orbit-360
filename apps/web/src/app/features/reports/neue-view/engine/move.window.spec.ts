import {
  type AnimateCall,
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import { TOKENS } from '../testing/scene.testing';
import type { NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';

const STAGE = [0, 0, 1000, 800] as const;
const MOVE = { duration: 720, easing: TOKENS.travel };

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

  describe('forward: the window', () => {
    it('wipes: the window comes in from the left and its page stands still, the chrome likewise', () => {
      const from = sceneOf('cover', 'rise', '');
      const to = sceneOf('how-to-read', 'wipe', '');
      const chrome = chromeOf();

      moveOf(from, to, { chrome });

      for (const el of [to, chrome]) {
        expect(on(el)[0]).toEqual({
          target: el,
          frames: { transform: ['translateX(-100%)', 'translateX(0)'] },
          options: MOVE,
        });
        expect(on(el.firstElementChild)).toEqual([
          {
            target: el.firstElementChild,
            frames: { transform: ['translateX(100%)', 'translateX(0)'] },
            options: MOVE,
          },
        ]);
      }
    });

    it('rises: the same on the other axis, from below', () => {
      const from = sceneOf('how-to-read', 'wipe', '');
      const to = sceneOf('overall', 'rise', '');
      const chrome = chromeOf();

      moveOf(from, to, { chrome });

      for (const el of [to, chrome]) {
        expect(on(el)[0].frames).toEqual({
          transform: ['translateY(100%)', 'translateY(0)'],
        });
        expect(on(el)[0].options).toEqual(MOVE);
        expect(on(el.firstElementChild)[0].frames).toEqual({
          transform: ['translateY(-100%)', 'translateY(0)'],
        });
      }
    });

    it('splits: the window alone opens from its middle', () => {
      const from = sceneOf('closing', 'rise', '');
      const to = sceneOf('standouts', 'split', '');
      const chrome = chromeOf();

      moveOf(from, to, { chrome });

      for (const el of [to, chrome]) {
        expect(on(el)[0]).toEqual({
          target: el,
          frames: { clipPath: ['inset(50% 0 50% 0)', 'inset(0 0 0 0)'] },
          options: MOVE,
        });
        expect(on(el.firstElementChild)).toEqual([]);
      }
    });

    it('leaves the ghost alone: it is what the live chrome comes in over', () => {
      const ghost = chromeOf();

      moveOf(sceneOf('cover', 'rise', ''), sceneOf('how-to-read', 'wipe', ''), {
        ghost,
      });

      expect(on(ghost)).toEqual([]);
      expect(on(ghost.firstElementChild)).toEqual([]);
    });

    it('starts the arriving page at its top', () => {
      const to = sceneOf('how-to-read', 'wipe', '');
      const body = to.querySelector('.nv-scene__body') as HTMLElement;
      body.scrollTop = 300;

      moveOf(sceneOf('cover', 'rise', ''), to);

      expect(body.scrollTop).toBe(0);
    });
  });

  describe('forward: what both scenes hold', () => {
    const held = (extra = '') => {
      const from = sceneOf(
        'overall',
        'rise',
        `<h2 class="nv-title" data-carry="t-overall" data-in="words">a</h2><i data-carry="who-0">b</i>${extra}`,
      );
      const to = sceneOf(
        'section-2',
        'split',
        `<h2 class="nv-title" data-carry="t-overall" data-in="words"><span class="nv-w__i">a</span></h2><i data-carry="who-0" data-fit="font">b</i>${extra}`,
      );
      const pick = (root: HTMLElement, name: string) =>
        root.querySelector(`[data-carry="${name}"]`) as HTMLElement;
      place(pick(from, 't-overall'), [100, 300, 400, 80]);
      place(pick(to, 't-overall'), [60, 120, 200, 40]);
      place(pick(from, 'who-0'), [100, 500, 100, 20]);
      place(pick(to, 'who-0'), [300, 200, 100, 20]);
      pick(from, 'who-0').style.fontSize = '20px';
      pick(to, 'who-0').style.fontSize = '15px';
      return { from, to, pick };
    };

    it('carries each from its place in the one to its place in the other, on both sides of the edge', () => {
      const { from, to, pick } = held();

      moveOf(from, to);

      expect(on(pick(from, 't-overall'))).toEqual([
        {
          target: pick(from, 't-overall'),
          frames: {
            transform: ['none', 'translate(-40px, -200px) scale(0.5)'],
          },
          options: { ...MOVE, delay: 0, fill: 'both' },
        },
      ]);
      expect(on(pick(to, 't-overall'))).toEqual([
        {
          target: pick(to, 't-overall'),
          frames: { transform: ['translate(40px, 200px) scale(2)', 'none'] },
          options: { ...MOVE, delay: 0, fill: 'both' },
        },
      ]);
    });

    it('scales by the height, or by the size of the type where the thing fits by its font, a quarter step apart', () => {
      const { from, to, pick } = held();

      moveOf(from, to);

      expect(on(pick(from, 'who-0'))[0]).toEqual({
        target: pick(from, 'who-0'),
        frames: { transform: ['none', 'translate(200px, -300px) scale(0.75)'] },
        options: { ...MOVE, delay: 14, fill: 'both' },
      });
    });

    it('starts no more than six one after another', () => {
      const names = Array.from({ length: 9 }, (_, n) => `map-${n}`);
      const marks = names
        .map((name) => `<b data-carry="${name}"></b>`)
        .join('');
      const from = sceneOf('standouts', 'split', marks);
      const to = sceneOf('section-1', 'wipe', marks);
      for (const root of [from, to]) {
        root
          .querySelectorAll('[data-carry]')
          .forEach((el) => place(el, [100, 300, 20, 20]));
      }

      const { done } = moveOf(from, to);

      expect(
        Array.from(to.querySelectorAll('[data-carry]'), (el) =>
          Number(on(el)[0].options.delay),
        ),
      ).toEqual([0, 14, 28, 42, 56, 70, 84, 84, 84]);
      // The gate is as long as the move and the last carried thing's start.
      const gate = animate.calls.find(
        ({ frames }) =>
          JSON.stringify(frames) === JSON.stringify({ opacity: [1, 1] }),
      );
      expect(gate?.target).toBe(to);
      expect(gate?.options).toEqual({ duration: 720 + 6 * 14 });
      void done;
    });

    it('turns each about its left middle for the move, and gives back what it had when the move ends', async () => {
      const { from, to, pick } = held();
      pick(to, 'who-0').style.transformOrigin = '10px 10px';

      const { done } = moveOf(from, to);

      for (const el of [pick(from, 't-overall'), pick(to, 'who-0')]) {
        expect(el.style.transformOrigin).toBe('0 50%');
      }
      animate.finishAll();
      expect(await settled(done)).toBe(true);
      expect(pick(from, 't-overall').style.transformOrigin).toBe('');
      expect(pick(to, 'who-0').style.transformOrigin).toBe('10px 10px');
    });

    it('does not carry what stands off the stage in either scene', () => {
      const { from, to, pick } = held();
      place(pick(to, 'who-0'), [300, 800, 100, 20]);

      moveOf(from, to);

      expect(on(pick(from, 'who-0'))).toEqual([]);
      expect(on(pick(to, 'who-0'))).toEqual([]);
      expect(on(pick(to, 't-overall'))).toHaveLength(1);
    });

    it('lets the words wait until a carried title is nearly home, and plays the entrance without what is carried', () => {
      const { from, to } = held('<p data-in="rise" data-o="2"></p>');
      const rising = to.querySelector('p') as HTMLElement;

      const { entranceEnd } = moveOf(from, to);

      const lead = 720 * 0.6;
      // The carried title's own words stay out of the entrance.
      expect(on(to.querySelector('.nv-w__i'))).toEqual([]);
      expect(on(rising)[0].options).toMatchObject({
        delay: lead + 2 * 56,
        duration: 420,
      });
      expect(entranceEnd).toBe(lead + 2 * 56 + 420);
    });
  });
});
