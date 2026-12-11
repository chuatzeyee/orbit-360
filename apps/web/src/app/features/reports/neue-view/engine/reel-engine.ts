// The engine of the reel: a scene's entrance, the move between two scenes, the hold
// of a story page. Plain TypeScript fed by the attributes a scene's template writes;
// it holds no number of its own. Under reduced motion, and in a document that cannot
// animate, it is the still engine: one fade, and nothing else.
import { type Wait, after } from './after';
import type { Bar, Dwell, MotionTokens, NeueEngine } from './engine.contract';
import {
  type EnterOptions,
  type EntranceEnv,
  type Run,
  planEntrance,
} from './enter';
import { type Move, type Moving, playBack, playForward } from './move';
import { StillEngine } from './still-engine';
import { curve, readTokens } from './tokens';

type Moved = ReturnType<NeueEngine['move']>;

/** On a tick while its page holds: the tick shows its run bar filling in place of itself. */
const RUNNING = 'nv-is-running';
const FILL: Keyframe[] = [{ transform: 'scaleX(0)' }, { transform: 'none' }];
const NO_DWELL: Dwell = {
  pause: () => undefined,
  play: () => undefined,
  cancel: () => undefined,
};

export class ReelEngine implements NeueEngine {
  private readonly still: StillEngine;
  private readonly env: EntranceEnv;
  /** The entrance each scene last played, until the scene is settled. */
  private readonly runs = new Map<HTMLElement, Run>();
  private readonly dwells = new Set<Dwell>();
  private moving:
    | (Moving & { readonly to: HTMLElement; readonly resolve: () => void })
    | null = null;
  /** The unknown kinds already reported, so that each is said once. */
  private readonly said = new Set<string>();
  private destroyed = false;

  constructor(
    private readonly stage: HTMLElement,
    chrome: () => HTMLElement | null,
    readonly t: MotionTokens = readTokens(stage),
  ) {
    this.still = new StillEngine(t, chrome);
    this.env = {
      t,
      arrive: curve(t.arrive),
      travel: curve(t.travel),
      tickBar: (i) => this.tickBar(i),
      after,
      unknown: (kind, scene) => this.unknown(kind, scene),
    };
  }

  reduced(): boolean {
    return this.still.reduced();
  }

  enter(scene: HTMLElement, options: EnterOptions): number {
    this.settle(scene);
    if (this.plain()) {
      return 0;
    }
    const entrance = planEntrance(scene, options, this.env);
    this.runs.set(scene, entrance.play());
    return entrance.end;
  }

  settle(scene: HTMLElement): void {
    const run = this.runs.get(scene);
    this.runs.delete(scene);
    run?.stop();
  }

  move(m: Move): Moved {
    this.finish();
    if (this.plain()) {
      return this.still.move(m);
    }
    this.settle(m.from);
    this.settle(m.to);
    const playing =
      m.dir < 0 ? playBack(m, this.env) : playForward(m, this.stage, this.env);
    if (playing.entrance) {
      this.runs.set(m.to, playing.entrance);
    }
    let resolve: () => void = () => undefined;
    const done = new Promise<void>((ended) => (resolve = ended));
    const mine = { ...playing, to: m.to, resolve };
    this.moving = mine;
    playing.gate.onfinish = () => {
      if (this.moving === mine) {
        // The move has run its length: the entrance of the arriving scene plays on.
        this.end();
      }
    };
    return { done, entranceEnd: playing.entranceEnd };
  }

  /** Cuts the move that is running short: both scenes at rest, and its `done` resolved. */
  finish(): void {
    this.still.finish();
    const to = this.moving?.to;
    this.end();
    if (to) {
      this.settle(to);
    }
  }

  /** A story page holds: its tick's run bar fills for the length of the hold, after the entrance, and then the deck goes on. */
  dwell(
    run: HTMLElement,
    lead: number,
    ended: () => void,
    ms = this.t.dwell,
  ): Dwell {
    if (this.plain()) {
      return NO_DWELL;
    }
    const tick = run.parentElement;
    const hold = run.animate(FILL, {
      delay: lead,
      duration: ms,
      easing: 'linear',
    });
    const lit = after(lead, () => tick?.classList.add(RUNNING));
    const end = (): void => {
      hold.onfinish = null;
      lit.cancel();
      tick?.classList.remove(RUNNING);
      this.dwells.delete(dwell);
    };
    const dwell: Dwell = {
      pause: () => hold.pause(),
      play: () => hold.play(),
      cancel: () => {
        end();
        hold.cancel();
      },
    };
    hold.onfinish = () => {
      end();
      ended();
    };
    this.dwells.add(dwell);
    return dwell;
  }

  after(ms: number, run: () => void): Wait {
    return this.still.after(ms, run);
  }

  tickBar(i: number): Bar | null {
    return this.still.tickBar(i);
  }

  destroy(): void {
    this.finish();
    [...this.runs.keys()].forEach((scene) => this.settle(scene));
    [...this.dwells].forEach((dwell) => dwell.cancel());
    this.still.destroy();
    this.destroyed = true;
  }

  /** Lets go of the move that is running and says it is done. */
  private end(): void {
    const move = this.moving;
    if (!move) {
      return;
    }
    this.moving = null;
    move.gate.onfinish = null;
    move.end();
    move.resolve();
  }

  /** Whether nothing is played: the engine has gone, motion is reduced, or the document cannot animate. */
  private plain(): boolean {
    return (
      this.destroyed ||
      this.reduced() ||
      typeof Element.prototype.animate !== 'function'
    );
  }

  /** A scene whose kind is not written yet must not break: it fades, and development is told once. */
  private unknown(kind: string, scene: HTMLElement): void {
    const key = scene.dataset['key'] ?? '';
    const id = `${key} ${kind}`;
    if (ngDevMode && !this.said.has(id)) {
      this.said.add(id);
      console.error(
        `Report reel: the scene "${key}" names an entrance nobody wrote, data-in="${kind}"; it fades instead.`,
      );
    }
  }
}
