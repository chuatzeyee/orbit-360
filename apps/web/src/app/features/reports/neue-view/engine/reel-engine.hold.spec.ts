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

/** Whether a promise has resolved by the time the microtasks queued so far have run. */
async function settled(promise: Promise<void>): Promise<boolean> {
  let done = false;
  void promise.then(() => (done = true));
  for (let turn = 0; turn < 5; turn += 1) {
    await Promise.resolve();
  }
  return done;
}

describe('the reel engine', () => {
  let animate: AnimateStandIn | null = null;
  /** The frames the engine asked for, to be run by the spec. */
  let frames: FrameRequestCallback[] = [];

  const clock = (ms: number): void => {
    (document.timeline as { currentTime: number }).currentTime = ms;
  };
  const frame = (): void => {
    const due = frames;
    frames = [];
    due.forEach((run) => run(0));
  };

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

  describe('a figure that counts', () => {
    it('counts from nought to its text with the same decimals, and ends on the text as it was written', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<b data-count="8.30">8.30</b>');
      const figure = scene.querySelector('b') as HTMLElement;

      const end = engineOver().enter(scene, { kinds: {} });

      expect(end).toBe(56 + 720);
      expect(figure.textContent).toBe('0.00');
      clock(56 + 360);
      frame();
      expect(figure.textContent).toMatch(/^\d\.\d\d$/);
      expect(Number(figure.textContent)).toBeGreaterThan(0);
      expect(Number(figure.textContent)).toBeLessThan(8.3);
      clock(56 + 720);
      frame();
      expect(figure.textContent).toBe('8.30');
      expect(frames).toEqual([]);
    });

    it('is given back its text exactly when its scene is settled', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<b data-count="8.30">8.30</b>');
      const figure = scene.querySelector('b') as HTMLElement;
      const engine = engineOver();

      engine.enter(scene, { kinds: {} });
      expect(figure.textContent).toBe('0.00');
      engine.settle(scene);

      expect(figure.textContent).toBe('8.30');
      expect(frames).toEqual([]);
    });

    it('does not count inside what is being carried in', () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<p id="held"><b data-count="4.5">4.5</b></p><i data-count="7">7</i>',
      );
      const held = scene.querySelector('#held') as Element;

      engineOver().enter(scene, { kinds: {}, carried: new Set([held]) });

      expect(scene.querySelector('b')?.textContent).toBe('4.5');
      expect(scene.querySelector('i')?.textContent).toBe('0');
    });

    it("gives a rating's chip its wash and its ink only as the figure lands", () => {
      animate = standInForAnimate();
      const scene = sceneOf(
        '<span class="nv-wash nv-wash--live"><i class="nv-wash__bg"></i><b data-count="8.3">8.3</b></span>',
      );
      const chip = scene.querySelector('.nv-wash--live') as HTMLElement;
      const wash = scene.querySelector('.nv-wash__bg') as HTMLElement;
      chip.style.color = 'rgb(1, 2, 3)';
      chip.style.setProperty('--nv-fg', 'rgb(9, 9, 9)');

      engineOver().enter(scene, { kinds: {} });

      const land = 56 + 720 - 220;
      expect(drawn(animate)).toEqual([
        {
          target: wash,
          frames: SHOWN,
          options: {
            fill: 'backwards',
            easing: TOKENS.arrive,
            duration: 220,
            delay: land,
          },
        },
        {
          target: chip,
          frames: { color: ['rgb(9, 9, 9)', 'rgb(1, 2, 3)'] },
          options: {
            fill: 'backwards',
            easing: TOKENS.arrive,
            duration: 220,
            delay: land,
          },
        },
      ]);
    });
  });

  describe('settling a scene', () => {
    it('cancels what its entrance started, and can be asked of a scene that never entered', () => {
      animate = standInForAnimate();
      const scene = sceneOf('<p data-in="rise"></p><p data-in="fade"></p>');
      const engine = engineOver();
      const started: Animation[] = [];
      const play = Element.prototype.animate;
      vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
        this: Element,
        ...asked
      ) {
        started.push(play.apply(this, asked));
        return started[started.length - 1];
      });

      engine.settle(scene);
      engine.enter(scene, { kinds: {} });
      expect(started.map(({ playState }) => playState)).toEqual([
        'running',
        'running',
      ]);
      engine.settle(scene);
      engine.settle(scene);

      expect(started.map(({ playState }) => playState)).toEqual([
        'idle',
        'idle',
      ]);
    });
  });

  describe('a dwell', () => {
    const tick = (): { run: HTMLElement; button: HTMLElement } => {
      const button = document.createElement('button');
      button.className = 'nv-tick';
      button.innerHTML = '<i class="nv-tick__run"></i>';
      document.body.append(button);
      return { run: button.firstElementChild as HTMLElement, button };
    };

    it("fills the page's run bar for the length of the hold, after the entrance, then says it ended", () => {
      animate = standInForAnimate();
      const { run, button } = tick();
      const ended = vi.fn();

      engineOver().dwell(run, 900, ended);

      expect(drawn(animate)).toEqual([
        {
          target: run,
          frames: [{ transform: 'scaleX(0)' }, { transform: 'none' }],
          options: { delay: 900, duration: TOKENS.dwell, easing: 'linear' },
        },
      ]);
      expect(ended).not.toHaveBeenCalled();
      animate.finishAll();
      expect(ended).toHaveBeenCalledTimes(1);
      expect(button.classList.contains('nv-is-running')).toBe(false);
    });

    it('marks the tick as running once the lead has passed', () => {
      animate = standInForAnimate();
      const { run, button } = tick();
      let hold: Animation | null = null;
      const play = Element.prototype.animate;
      vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
        this: Element,
        ...asked
      ) {
        hold = play.apply(this, asked);
        return hold;
      });

      const dwell = engineOver().dwell(run, 900, vi.fn());
      expect(button.classList.contains('nv-is-running')).toBe(false);
      // The hold is taken off the stand-in, so that only the wait for the lead is ended.
      (hold as Animation | null)?.cancel();
      animate.finishAll();

      expect(button.classList.contains('nv-is-running')).toBe(true);
      dwell.cancel();
      expect(button.classList.contains('nv-is-running')).toBe(false);
    });

    it('can be paused and played, and says nothing once cancelled', () => {
      animate = standInForAnimate();
      const { run } = tick();
      const ended = vi.fn();
      const states: string[] = [];
      const play = Element.prototype.animate;
      let held: Animation | null = null;
      vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
        this: Element,
        ...asked
      ) {
        held = play.apply(this, asked);
        return held;
      });

      const dwell = engineOver().dwell(run, 0, ended);
      dwell.pause();
      states.push((held as Animation | null)?.playState ?? '');
      dwell.play();
      states.push((held as Animation | null)?.playState ?? '');
      dwell.cancel();
      states.push((held as Animation | null)?.playState ?? '');
      animate.finishAll();

      expect(states).toEqual(['paused', 'running', 'idle']);
      expect(ended).not.toHaveBeenCalled();
    });

    it('holds nothing under reduced motion', () => {
      animate = standInForAnimate();
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      const { run } = tick();
      const ended = vi.fn();

      const dwell = engineOver().dwell(run, 0, ended);
      dwell.pause();
      dwell.play();
      dwell.cancel();
      animate.finishAll();

      expect(animate.calls).toEqual([]);
      expect(ended).not.toHaveBeenCalled();
    });
  });

  describe('destroyed', () => {
    it('runs no callback after it is destroyed in the middle of an entrance, a dwell and a wait', async () => {
      animate = standInForAnimate();
      const engine = engineOver();
      const ran = vi.fn();
      const later: Kind = {
        plan: (_el, at, ctx) => {
          ctx.later(ran, ctx.t.step);
          return at;
        },
      };
      const scene = sceneOf(
        '<p data-in="later"></p><b data-count="8.3">8.3</b>',
      );
      const run = document.createElement('i');
      document.body.append(run);
      const [from, to, chrome] = [0, 1, 2].map(() => sceneOf(''));

      engine.enter(scene, { kinds: { later } });
      engine.dwell(run, 0, ran);
      engine.after(TOKENS.long, ran);
      const { done } = engine.move({
        from,
        to,
        chrome,
        dir: 1,
        kinds: {},
        ghost: null,
      });
      engine.destroy();
      animate.finishAll();
      frame();

      expect(await settled(done)).toBe(true);
      expect(ran).not.toHaveBeenCalled();
      expect(scene.querySelector('b')?.textContent).toBe('8.3');
      expect(frames).toEqual([]);
      // What is asked of it afterwards starts nothing.
      const asked = animate.calls.length;
      engine.after(TOKENS.step, ran);
      engine.dwell(run, 0, ran);
      expect(engine.enter(scene, { kinds: {} })).toBe(0);
      expect(
        await settled(
          engine.move({ from, to, chrome, dir: 1, kinds: {}, ghost: null })
            .done,
        ),
      ).toBe(true);
      animate.finishAll();
      expect(animate.calls).toHaveLength(asked);
      expect(ran).not.toHaveBeenCalled();
    });
  });

  it('says where the strip draws a page, and null where no strip is on stage', () => {
    const chrome = document.createElement('div');
    chrome.innerHTML = '<button class="nv-tick" data-i="3"></button>';
    const tick = chrome.querySelector('button') as HTMLElement;
    tick.getBoundingClientRect = () =>
      ({ left: 100, top: 20, width: 30, height: 12 }) as DOMRect;

    expect(engineOver(chrome).tickBar(3)).toEqual({
      left: 100,
      top: 24,
      bottom: 28,
      width: 30,
      height: 4,
      cx: 115,
      cy: 26,
    });
    expect(engineOver(chrome).tickBar(4)).toBeNull();
    expect(engineOver().tickBar(3)).toBeNull();
  });

  it('runs what is set for later once, and not at all once cancelled', () => {
    animate = standInForAnimate();
    const engine = engineOver();
    const ran = vi.fn();
    const dropped = vi.fn();

    engine.after(TOKENS.step, ran);
    engine.after(TOKENS.step, dropped).cancel();
    animate.finishAll();

    expect(ran).toHaveBeenCalledTimes(1);
    expect(dropped).not.toHaveBeenCalled();
  });
});
