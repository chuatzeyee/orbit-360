// The engine that plays nothing but one fade: a scene arrives at rest, and a change of
// scene is one fade of the scene and of the chrome. It is the engine of the stage
// before the reel engine is written, and stays as the path of reduced motion and of a
// document that cannot animate.
import { type Wait, after } from './after';
import type { Bar, Dwell, MotionTokens, NeueEngine } from './engine.contract';

type Move = Parameters<NeueEngine['move']>[0];
type Moved = ReturnType<NeueEngine['move']>;
const SHOWN: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const REDUCED = '(prefers-reduced-motion: reduce)';
const NO_DWELL: Dwell = {
  pause: () => undefined,
  play: () => undefined,
  cancel: () => undefined,
};
const NO_WAIT: Wait = { cancel: () => undefined };
/** Where a tick draws its bar inside its own box, which is its hit area (the chrome's sheet: 4 down, 4 high). */
const BAR = { top: 4, height: 4 } as const;

export class StillEngine implements NeueEngine {
  private moving: {
    readonly animations: readonly Animation[];
    readonly end: () => void;
  } | null = null;
  private readonly waits = new Set<Wait>();
  private destroyed = false;

  constructor(
    readonly t: MotionTokens,
    private readonly chrome: () => HTMLElement | null = () => null,
  ) {}

  reduced(): boolean {
    return globalThis.matchMedia?.(REDUCED).matches ?? false;
  }

  /** A scene arrives at rest: nothing is played. */
  enter(): number {
    return 0;
  }

  /** Nothing was started on a scene, so nothing is put back. */
  settle(): void {
    // A scene of the still engine is always at rest.
  }

  move({ to, chrome }: Move): Moved {
    this.finish();
    if (this.destroyed || typeof to.animate !== 'function') {
      return { done: Promise.resolve(), entranceEnd: 0 };
    }
    const animations = [to, chrome].map((el) =>
      // Where less motion is asked for, the page is cut to: two pages are never seen at once.
      el.animate(SHOWN, { duration: this.reduced() ? 0 : this.t.fade }),
    );
    let end: () => void = () => undefined;
    const done = new Promise<void>((resolve) => (end = resolve));
    const mine = { animations, end };
    this.moving = mine;
    void Promise.allSettled(animations.map(({ finished }) => finished)).then(
      () => {
        if (this.moving === mine) {
          this.finish();
        }
      },
    );
    return { done, entranceEnd: 0 };
  }

  finish(): void {
    const move = this.moving;
    if (!move) {
      return;
    }
    this.moving = null;
    move.animations.forEach((animation) => animation.cancel());
    move.end();
  }

  /** No scene holds under the still engine: the story does not play by itself. */
  dwell(): Dwell {
    return NO_DWELL;
  }

  /** A wait the engine can drop when it goes. */
  after(ms: number, run: () => void): Wait {
    if (this.destroyed) {
      return NO_WAIT;
    }
    const timer = after(ms, () => {
      this.waits.delete(wait);
      run();
    });
    const wait: Wait = {
      cancel: () => {
        this.waits.delete(wait);
        timer.cancel();
      },
    };
    this.waits.add(wait);
    return wait;
  }

  tickBar(i: number): Bar | null {
    const tick = this.chrome()?.querySelector(`.nv-tick[data-i="${i}"]`);
    if (!tick) {
      return null;
    }
    const { left, top, width } = tick.getBoundingClientRect();
    return {
      left,
      top: top + BAR.top,
      bottom: top + BAR.top + BAR.height,
      width,
      height: BAR.height,
      cx: left + width / 2,
      cy: top + BAR.top + BAR.height / 2,
    };
  }

  destroy(): void {
    this.finish();
    [...this.waits].forEach((wait) => wait.cancel());
    this.destroyed = true;
  }
}
