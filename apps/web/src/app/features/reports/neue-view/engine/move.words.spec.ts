import {
  type AnimateCall,
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import { TOKENS } from '../testing/scene.testing';
import type { Kind, MoveExtras, NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';
import { curve } from './tokens';

const STAGE = [0, 0, 1000, 800] as const;
const MOVE = { duration: 720, easing: TOKENS.travel };
const GONE = [
  { opacity: 1, transform: 'none' },
  { opacity: 0, transform: 'translateY(-8px)' },
];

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

  describe('forward: the words', () => {
    it('follow the edge: the entrance starts when the field has passed the title', () => {
      const from = sceneOf('cover', 'rise', '');
      const to = sceneOf(
        'how-to-read',
        'wipe',
        '<h2 class="nv-title" data-in="words"><span class="nv-w__i">a</span></h2>',
      );
      place(to.querySelector('.nv-title') as Element, [100, 200, 200, 80]);
      const lead = 720 * curve(TOKENS.travel).when(0.3);

      const { entranceEnd } = moveOf(from, to);

      expect(on(to.querySelector('.nv-w__i'))[0].options.delay).toBeCloseTo(
        lead,
      );
      expect(entranceEnd).toBeCloseTo(lead + 56 + 640);
    });

    it('hands the kinds of the arriving scene the move as their clear', () => {
      const to = sceneOf('how-to-read', 'wipe', '<p data-in="probe"></p>');
      const clears: number[] = [];
      const probe: Kind = {
        plan: (_el, at, ctx) => {
          clears.push(ctx.clear);
          return at;
        },
      };

      moveOf(sceneOf('cover', 'rise', ''), to, { kinds: { probe } });

      expect(clears).toEqual([720]);
    });

    it('take the leaving ones away, shorter than they came: every outermost thing that is not carried', () => {
      const from = sceneOf(
        'cover',
        'rise',
        '<div id="block" data-in="rise"><p id="inner" data-in="fade"></p><b id="held" data-carry="name"></b><i id="free"></i></div><p id="plain" data-in="fade"></p><p id="still"></p>',
      );
      const to = sceneOf('how-to-read', 'wipe', '<b data-carry="name"></b>');
      place(from.querySelector('#held') as Element, [100, 300, 100, 20]);
      place(to.querySelector('b') as Element, [100, 300, 100, 20]);

      moveOf(from, to);

      const leaving = animate.calls.filter(
        ({ frames }) => JSON.stringify(frames) === JSON.stringify(GONE),
      );
      expect(leaving.map(({ target }) => target.id)).toEqual([
        'inner',
        'free',
        'plain',
      ]);
      for (const { options } of leaving) {
        expect(options).toEqual({
          duration: 180,
          easing: TOKENS.leave,
          fill: 'forwards',
        });
      }
    });

    it("settles the leaving scene's own entrance first", () => {
      vi.stubGlobal('requestAnimationFrame', () => 1);
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
      const from = sceneOf('comments-1', 'wipe', '<b data-count="8.3">8.3</b>');
      const figure = from.querySelector('b') as HTMLElement;

      engine.enter(from, { kinds: {} });
      expect(figure.textContent).toBe('0.0');
      moveOf(from, sceneOf('comments-2', 'rise', ''));

      expect(figure.textContent).toBe('8.3');
    });
  });

  describe('forward: what the takeover adds', () => {
    it('plays the extras with the tokens and the strip, keeps what they move out of the leaving words, and ends them with the move', async () => {
      const from = sceneOf(
        'splash',
        'rise',
        '<div id="ring" data-in="ring"><i id="t0"></i><i id="t1"></i></div>',
      );
      const to = sceneOf('cover', 'rise', '');
      let handed: unknown = null;
      const flights: Animation[] = [];
      const extras: MoveExtras = (ctx) => {
        handed = [ctx.t, ctx.tickBar(0)];
        from
          .querySelectorAll('i')
          .forEach((tick) =>
            flights.push(
              tick.animate({ transform: ['none', 'scale(2)'] }, MOVE),
            ),
          );
        return flights;
      };

      const { done } = moveOf(from, to, { extras });

      expect(handed).toEqual([TOKENS, null]);
      expect(
        animate.calls.filter(
          ({ frames }) => JSON.stringify(frames) === JSON.stringify(GONE),
        ),
      ).toEqual([]);
      engine.finish();
      expect(await settled(done)).toBe(true);
      expect(flights.map(({ playState }) => playState)).toEqual([
        'idle',
        'idle',
      ]);
    });
  });

  describe('Back', () => {
    it("runs the leaving scene's own window the other way, the ghost with it, and nothing else", () => {
      const from = sceneOf(
        'section-2',
        'split',
        '<h2 class="nv-title" data-carry="t-overall" data-in="words"><span class="nv-w__i">a</span></h2>',
      );
      const to = sceneOf(
        'overall',
        'rise',
        '<h2 class="nv-title" data-carry="t-overall" data-in="words"><span class="nv-w__i">a</span></h2><b data-count="4">4</b>',
      );
      for (const root of [from, to]) {
        place(root.querySelector('h2') as Element, [100, 300, 400, 80]);
      }
      const chrome = chromeOf();
      const ghost = chromeOf();
      const back = {
        duration: 600,
        easing: TOKENS.travel,
        direction: 'reverse',
        fill: 'both',
      };

      const { entranceEnd } = moveOf(from, to, { dir: -1, chrome, ghost });

      expect(entranceEnd).toBe(0);
      expect(animate.calls).toEqual(
        [from, ghost].map((target) => ({
          target,
          frames: { clipPath: ['inset(50% 0 50% 0)', 'inset(0 0 0 0)'] },
          options: back,
        })),
      );
      expect(to.querySelector('b')?.textContent).toBe('4');
    });

    it('takes a wipe back as a wipe: the window and its page, the ghost and its inside', () => {
      const from = sceneOf('how-to-read', 'wipe', '');
      const ghost = chromeOf();

      moveOf(from, sceneOf('cover', 'rise', ''), { dir: -1, ghost });

      expect(animate.calls.map(({ target }) => target)).toEqual([
        from,
        from.firstElementChild,
        ghost,
        ghost.firstElementChild,
      ]);
      expect(animate.calls[0].frames).toEqual({
        transform: ['translateX(-100%)', 'translateX(0)'],
      });
    });

    it('ends when the window has closed, leaving the scene that left out of sight until it is dropped', async () => {
      const from = sceneOf('how-to-read', 'wipe', '');
      const ghost = chromeOf();

      const { done } = moveOf(from, sceneOf('cover', 'rise', ''), {
        dir: -1,
        ghost,
      });
      expect(await settled(done)).toBe(false);
      animate.finishAll();

      expect(await settled(done)).toBe(true);
      // Still held at their closed end: a cancelled window would show the scene again.
      expect(stateOf(from)).toEqual(['finished']);
      expect(stateOf(ghost)).toEqual(['finished']);
    });

    it('is cut short at its closed end, too', async () => {
      const from = sceneOf('how-to-read', 'wipe', '');

      const { done } = moveOf(from, sceneOf('cover', 'rise', ''), {
        dir: -1,
      });
      engine.finish();

      expect(await settled(done)).toBe(true);
      expect(stateOf(from)).toEqual(['finished']);
    });
  });
});
