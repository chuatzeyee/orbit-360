import type { NeueEngine } from '../../reports/neue-view/engine/engine.contract';
import { DEFAULT_TOKENS } from '../../reports/neue-view/engine/tokens';
import { SetupMotion } from './setup-motion';

interface Played {
  readonly el: Element;
  readonly frames: Keyframe[];
  readonly options: KeyframeAnimationOptions;
}

/** An engine that plays nothing and remembers what it was asked. */
function engineOf(reduced = false) {
  const asked: string[] = [];
  const engine = {
    t: DEFAULT_TOKENS,
    reduced: () => reduced,
    enter: () => {
      asked.push('enter');
      return 1;
    },
    settle: () => void asked.push('settle'),
    move: () => {
      asked.push('move');
      return { done: Promise.resolve(), entranceEnd: 0 };
    },
    finish: () => void asked.push('finish'),
    after: () => ({ cancel: () => undefined }),
    destroy: () => void asked.push('destroy'),
  } as unknown as NeueEngine;
  return { engine, asked };
}

describe('the motion of the set-up', () => {
  let played: Played[];
  let before: typeof Element.prototype.animate | undefined;

  beforeEach(() => {
    played = [];
    before = Element.prototype.animate;
    Element.prototype.animate = function (
      this: Element,
      frames: Keyframe[],
      options: KeyframeAnimationOptions,
    ) {
      played.push({ el: this, frames, options });
      return {
        finished: Promise.resolve(),
        cancel: () => undefined,
        onfinish: null,
        oncancel: null,
      } as unknown as Animation;
    } as typeof Element.prototype.animate;
  });

  afterEach(() => {
    if (before) {
      Element.prototype.animate = before;
    } else {
      delete (Element.prototype as { animate?: unknown }).animate;
    }
    document.body.replaceChildren();
  });

  const root = (): HTMLElement => {
    const el = document.createElement('div');
    document.body.append(el);
    return el;
  };
  const placed = (el: Element, top: number, left = 0, width = 100): void => {
    el.getBoundingClientRect = () =>
      ({ top, left, width, height: 40 }) as DOMRect;
  };

  it('moves nothing where less motion is asked for, and says so', () => {
    const motion = new SetupMotion(root(), engineOf(true).engine);
    const el = root();

    expect(motion.moves()).toBe(false);
    expect(motion.play(el, 'node')).toBe(0);
    motion.slide(el, 10, 10);
    motion.from(el, { left: 0, top: 0, width: 10 } as DOMRect);
    motion.hold(el, 'li')();
    expect(played).toEqual([]);
  });

  it('plays one kind on one element by the tokens, and nothing for a kind nobody wrote', () => {
    const motion = new SetupMotion(root(), engineOf().engine);
    const el = root();

    expect(motion.play(el, 'node')).toBe(DEFAULT_TOKENS.long);
    expect(played[0].options).toMatchObject({
      duration: DEFAULT_TOKENS.long,
      easing: DEFAULT_TOKENS.spring,
    });
    expect(motion.play(el, 'nothing')).toBe(0);
    expect(motion.play(null, 'node')).toBe(0);
  });

  it('lets the rows of a list travel to their new places, the one in hand a little raised', () => {
    const motion = new SetupMotion(root(), engineOf().engine);
    const list = root();
    list.innerHTML = '<li></li><li></li>';
    const [first, second] = Array.from(list.children);
    placed(list, 0);
    placed(first, 0);
    placed(second, 50);
    const release = motion.hold(list, 'li', second);
    placed(first, 50);
    placed(second, 0);
    release();

    expect(played.map(({ el }) => el)).toEqual([first, second]);
    expect(played[0].frames[0]).toEqual({ transform: 'translate(0px, -50px)' });
    expect(played[1].frames).toHaveLength(3);
    expect(String(played[1].frames[1]['transform'])).toContain('scale(');
    expect(played[0].options.duration).toBe(DEFAULT_TOKENS.long);
  });

  it('keeps a row that went where it stood for as long as it takes to fade, out of reach', () => {
    const motion = new SetupMotion(root(), engineOf().engine);
    const list = root();
    list.innerHTML = '<li></li><li></li>';
    const [, gone] = Array.from(list.children) as HTMLElement[];
    placed(list, 0);
    placed(gone, 50);
    const release = motion.hold(list, 'li');
    gone.remove();
    release();

    expect(gone.isConnected).toBe(true);
    expect(gone.inert).toBe(true);
    expect(gone.getAttribute('aria-hidden')).toBe('true');
    expect(played.at(-1)?.options.duration).toBe(DEFAULT_TOKENS.exit);
  });

  it('flies a thing in from where it stood, and not at all when it has not moved', () => {
    const motion = new SetupMotion(root(), engineOf().engine);
    const el = root();
    placed(el, 100, 100, 50);
    motion.from(el, { left: 100, top: 100, width: 50 } as DOMRect);
    expect(played).toEqual([]);

    motion.from(el, { left: 0, top: 0, width: 200 } as DOMRect);
    expect(played[0].frames[0]).toEqual({
      transform: 'translate(-100px, -100px) scale(4)',
    });
    expect(played[0].options.duration).toBe(DEFAULT_TOKENS.stage);
  });

  it('turns from one place to the next by the engine, and ends with it', async () => {
    const { engine, asked } = engineOf();
    const motion = new SetupMotion(root(), engine);
    const from = root();
    const to = root();

    await motion.turn(from, to, 1, 'rise');
    expect(asked).toEqual(['move']);
    expect(to.dataset['enter']).toBe('rise');

    motion.destroy();
    expect(asked).toContain('destroy');
    expect(motion.moves()).toBe(false);
    await motion.turn(from, to, 1, 'wipe');
    expect(asked.filter((one) => one === 'move')).toHaveLength(1);
  });
});
