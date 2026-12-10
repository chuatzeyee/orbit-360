import {
  type AnimateCall,
  type AnimateStandIn,
  standInForAnimate,
} from '../testing/animate.stand-in';
import { TOKENS } from '../testing/scene.testing';
import type { Kind, NeueEngine } from './engine.contract';
import { ReelEngine } from './reel-engine';

const SHOWN = [{ opacity: 0 }, { opacity: 1 }];

function sceneOf(html: string, key = 'section-1'): HTMLElement {
  const scene = document.createElement('section');
  scene.className = 'nv-scene';
  scene.dataset['key'] = key;
  scene.innerHTML = html;
  document.body.append(scene);
  return scene;
}

function engineOver(chrome: HTMLElement | null = null): NeueEngine {
  return new ReelEngine(document.body, () => chrome, TOKENS);
}

/** The animations asked of elements: a wait on the timeline has no target. */
const drawn = (animate: AnimateStandIn): readonly AnimateCall[] =>
  animate.calls.filter(({ target }) => target !== null);

/** Runs with ngDevMode as given, and puts back what it was. */
function inMode(dev: boolean, run: () => void): void {
  const holder = globalThis as { ngDevMode?: unknown };
  const before = holder.ngDevMode;
  holder.ngDevMode = dev;
  try {
    run();
  } finally {
    holder.ngDevMode = before;
  }
}

describe('the reel engine', () => {
  let animate: AnimateStandIn | null = null;
  /** The frames the engine asked for, to be run by the spec. */
  let frames: FrameRequestCallback[] = [];

  beforeEach(() => {
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
      frames.push(run);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {
      frames = [];
    });
  });

  afterEach(() => {
    // A spy on animate is taken off before the stand-in it spies on, or it would put it back.
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    animate?.restore();
    animate = null;
    document.body.replaceChildren();
  });

  it('holds the tokens it was given', () => {
    expect(engineOver().t).toBe(TOKENS);
  });

  describe('an entrance', () => {
    it('starts each thing at its order: a step for each, read from itself or from what holds it', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<p id="first" data-in="probe"></p><div data-o="3"><p id="held" data-in="probe"></p></div><p id="own" data-in="probe" data-o="2"></p>',
      );
      const starts: [string, number][] = [];
      const probe: Kind = {
        plan: (el, at) => {
          starts.push([el.id, at]);
          return at;
        },
      };

      engineOver().enter(scene, { kinds: { probe }, base: 100 });

      expect(starts).toEqual([
        ['first', 100],
        ['held', 100 + 168],
        ['own', 100 + 112],
      ]);
    });

    it('ends when the last of its things ends', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<p data-in="rise"></p><p data-in="rule" data-o="2"></p>',
      );

      expect(engineOver().enter(scene, { kinds: {}, base: 100 })).toBe(
        100 + 2 * 56 + 640,
      );
      expect(drawn(animate)).toHaveLength(2);
    });

    it('reads the layout of the whole scene before it animates anything', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<p id="a" data-in="probe"></p><p id="b" data-in="probe"></p><p id="c" data-in="probe"></p>',
      );
      const log: string[] = [];
      const play = Element.prototype.animate;
      vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
        this: Element,
        ...asked
      ) {
        log.push(`animate ${this.id}`);
        return play.apply(this, asked);
      });
      const probe: Kind = {
        measure: (el) => {
          log.push(`measure ${el.id}`);
          return el.id;
        },
        plan: (el, at, ctx, measured) => {
          log.push(`plan ${String(measured)}`);
          ctx.add(el, SHOWN, { duration: ctx.t.long, delay: at });
          return at + ctx.t.long;
        },
      };

      engineOver().enter(scene, { kinds: { probe } });

      expect(log).toEqual([
        'measure a',
        'measure b',
        'measure c',
        'plan a',
        'plan b',
        'plan c',
        'animate a',
        'animate b',
        'animate c',
      ]);
    });

    it('gives an animation its defaults, and spreads it round what is being carried in', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<div id="block" data-in="rise"><b id="held"></b><i id="free"></i></div>',
      );
      const held = scene.querySelector('#held') as Element;

      engineOver().enter(scene, { kinds: {}, carried: new Set([held]) });

      expect(drawn(animate)).toHaveLength(1);
      expect(drawn(animate)[0].target.id).toBe('free');
      expect(drawn(animate)[0].options).toEqual({
        fill: 'backwards',
        easing: TOKENS.arrive,
        duration: 420,
        delay: 0,
      });
    });

    it('fades what names a kind nobody wrote, and says so once in development, without throwing', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<p data-in="nowhere"></p><p data-in="nowhere"></p>',
        'comments-2',
      );
      const said = vi.spyOn(console, 'error').mockImplementation(() => 0);
      const engine = engineOver();

      inMode(true, () => {
        expect(engine.enter(scene, { kinds: {}, base: 10 })).toBe(10 + 420);
        engine.enter(scene, { kinds: {}, base: 10 });
      });

      expect(said).toHaveBeenCalledTimes(1);
      expect(String(said.mock.calls[0][0])).toContain('nowhere');
      expect(String(said.mock.calls[0][0])).toContain('comments-2');
      const shown = drawn(animate).slice(0, 2);
      expect(shown.map(({ frames: asked }) => asked)).toEqual([SHOWN, SHOWN]);
      expect(shown[0].options).toMatchObject({ duration: 420, delay: 10 });
    });

    it('says nothing of an unknown kind outside development', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<p data-in="nowhere"></p>');
      const said = vi.spyOn(console, 'error').mockImplementation(() => 0);

      inMode(false, () => engineOver().enter(scene, { kinds: {} }));

      expect(said).not.toHaveBeenCalled();
      expect(drawn(animate)).toHaveLength(1);
    });

    it("adds a scene's own kinds to the base ones, and lets them override none", () => {
      animate = standInForAnimate();
      const scene = sceneOf('<p data-in="rise"></p><p data-in="own"></p>');
      const mine = vi.fn((_el: HTMLElement, at: number) => at + 1);
      const own = vi.fn((_el: HTMLElement, at: number) => at + 2);

      const end = engineOver().enter(scene, {
        kinds: { rise: { plan: mine }, own: { plan: own } },
      });

      expect(mine).not.toHaveBeenCalled();
      expect(own).toHaveBeenCalledTimes(1);
      expect(end).toBe(420);
    });

    it('hands a kind the tokens, the travel curve, the base, the clear and where the strip draws a page', () => {
      animate = standInForAnimate();
      const chrome = document.createElement('div');
      chrome.innerHTML = '<button class="nv-tick" data-i="3"></button>';
      const scene = sceneOf('<p data-in="probe"></p>');
      let seen: Record<string, unknown> = {};
      const probe: Kind = {
        plan: (el, at, ctx) => {
          seen = {
            t: ctx.t,
            half: ctx.travel.when(0.5),
            base: ctx.base,
            clear: ctx.clear,
            bar: ctx.tickBar(3) !== null,
            none: ctx.tickBar(4),
            origin: ctx.origin,
            carried: ctx.carried(el),
          };
          return at;
        },
      };

      engineOver(chrome).enter(scene, {
        kinds: { probe },
        base: 40,
        clear: 720,
      });

      expect(seen).toEqual({
        t: TOKENS,
        half: expect.closeTo(0.5, 3),
        base: 40,
        clear: 720,
        bar: true,
        none: null,
        origin: null,
        carried: false,
      });
    });

    it('takes the clear as the base where none is given', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<p data-in="probe"></p>');
      const clears: number[] = [];
      const probe: Kind = {
        plan: (_el, at, ctx) => {
          clears.push(ctx.clear);
          return at;
        },
      };

      engineOver().enter(scene, { kinds: { probe }, base: 90 });

      expect(clears).toEqual([90]);
    });

    it('runs what a kind sets for later on the timeline, and not once the scene is settled', () => {
      animate = standInForAnimate();
      const ran = vi.fn();
      const probe: Kind = {
        plan: (_el, at, ctx) => {
          ctx.later(ran, ctx.t.step);
          return at;
        },
      };
      const engine = engineOver();
      const first = sceneOf('<p data-in="probe"></p>');
      const second = sceneOf('<p data-in="probe"></p>');

      engine.enter(first, { kinds: { probe } });
      engine.enter(second, { kinds: { probe } });
      engine.settle(second);
      animate.finishAll();

      expect(ran).toHaveBeenCalledTimes(1);
    });

    it('is played again from the start when its scene enters again', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<p data-in="rise"></p>');
      const engine = engineOver();

      engine.enter(scene, { kinds: {} });
      engine.enter(scene, { kinds: {}, base: TOKENS.step });

      expect(drawn(animate).map(({ options }) => options.delay)).toEqual([
        0,
        TOKENS.step,
      ]);
    });

    it('plays nothing, and ends at once, under reduced motion', () => {
      animate = standInForAnimate();
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
      }));
      const scene = sceneOf(
        '<p data-in="rise"></p><b data-count="8.3">8.3</b>',
      );

      expect(engineOver().enter(scene, { kinds: {}, base: 100 })).toBe(0);
      expect(animate.calls).toEqual([]);
      expect(scene.querySelector('b')?.textContent).toBe('8.3');
    });

    it('plays nothing where the document cannot animate', () => {
      expect('animate' in Element.prototype).toBe(false);
      const scene = sceneOf('<p data-in="rise"></p><b data-count="4">4</b>');

      expect(engineOver().enter(scene, { kinds: {} })).toBe(0);
      expect(scene.querySelector('b')?.textContent).toBe('4');
    });
  });
});
