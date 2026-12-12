// The motion of the set-up, which is the reel's: one engine over the wizard, each place
// entered by the engine's own entrances and reached by one of its page turns, and the
// small moves of a step (a row that travels, a person who takes a seat) timed by the
// same tokens. Nothing is hidden to wait for motion: without the engine, and under
// reduced motion, every part of the wizard simply stands.
import type {
  KindContext,
  NeueEngine,
} from '../../reports/neue-view/engine/engine.contract';
import { BASE_KINDS } from '../../reports/neue-view/engine/kinds/base';
import { curve } from '../../reports/neue-view/engine/tokens';
import { SETUP_KINDS } from './setup-kinds';
import type { SetupStage } from './setup-stage';

/** A page turn of the reel that moves by transform alone. */
export type Turn = 'wipe' | 'rise';

/** What stays behind for a moment when a row leaves its list. */
const LEFT: Keyframe[] = [
  { opacity: 1, transform: 'none' },
  { opacity: 0, transform: 'scaleY(0.6)' },
];
/** How much larger a row is while it crosses another. */
const LIFT = 1.02;

export class SetupMotion implements SetupStage {
  /** Stands in for the reel's chrome, which the set-up has none of. */
  private readonly nothing: HTMLElement;
  private readonly live = new Set<Animation>();
  private gone = false;

  constructor(
    private readonly root: HTMLElement,
    private readonly engine: NeueEngine,
  ) {
    this.nothing = root.ownerDocument.createElement('div');
  }

  moves(): boolean {
    return (
      !this.gone &&
      !this.engine.reduced() &&
      typeof this.root.animate === 'function'
    );
  }

  /** A place arrives with nothing before it. Returns when its entrance ends, from now. */
  enter(scene: HTMLElement, base = 0): number {
    return this.gone
      ? 0
      : this.engine.enter(scene, { kinds: SETUP_KINDS, base });
  }

  replay(part: HTMLElement | null | undefined): void {
    if (part && this.moves()) {
      this.engine.enter(part, { kinds: SETUP_KINDS });
    }
  }

  /** What holds a part out of sight ends here: the part stands whole. */
  settle(part: HTMLElement): void {
    this.engine.settle(part);
  }

  /**
   * One place gives way to the next: `from` is what was drawn of the place
   * left, laid under (going on) or over (going back) the place arrived at.
   * Resolves when `from` may be dropped.
   */
  turn(
    from: HTMLElement,
    to: HTMLElement,
    dir: 1 | -1,
    kind: Turn,
  ): Promise<void> {
    if (this.gone) {
      return Promise.resolve();
    }
    // Going on, the arriving place opens by its own turn; going back, the place left closes by the turn it came in with.
    to.dataset['enter'] = kind;
    from.dataset['enter'] = kind;
    return this.engine.move({
      from,
      to,
      dir,
      kinds: SETUP_KINDS,
      chrome: this.nothing,
      ghost: null,
    }).done;
  }

  /** Ends the turn that is running, at rest. */
  finish(): void {
    this.engine.finish();
  }

  play(el: Element | null | undefined, kind: string, at = 0): number {
    const kinds = { ...SETUP_KINDS, ...BASE_KINDS };
    const known = Object.hasOwn(kinds, kind) ? kinds[kind] : null;
    if (!el || !known || !this.moves()) {
      return 0;
    }
    const ctx = this.context();
    const measured = known.measure?.(el as HTMLElement, ctx);
    return known.plan(el as HTMLElement, at, ctx, measured);
  }

  hold(
    list: HTMLElement | null | undefined,
    rows: string,
    lifted: Element | null = null,
  ): () => void {
    if (!list || !this.moves()) {
      return () => undefined;
    }
    const { t } = this.engine;
    const before = new Map(
      Array.from(list.querySelectorAll<HTMLElement>(rows), (row) => [
        row,
        row.getBoundingClientRect(),
      ]),
    );
    return () => {
      if (!this.moves() || !list.isConnected) {
        return;
      }
      // Every layout read first, and nothing animated until all are taken.
      const moved = [...before]
        .filter(([row]) => row.isConnected)
        .map(([row, was]) => {
          const now = row.getBoundingClientRect();
          return { row, x: was.left - now.left, y: was.top - now.top };
        })
        .filter(({ x, y }) => Math.abs(x) > 0.5 || Math.abs(y) > 0.5);
      const now = list.getBoundingClientRect();
      for (const [row, was] of before) {
        if (!row.isConnected) {
          // The row that went, put back where it stood for as long as it takes to fade.
          row.inert = true;
          row.setAttribute('aria-hidden', 'true');
          Object.assign(row.style, {
            position: 'absolute',
            left: `${was.left - now.left}px`,
            top: `${was.top - now.top}px`,
            width: `${was.width}px`,
            height: `${was.height}px`,
            margin: '0',
            pointerEvents: 'none',
          });
          list.append(row);
          const fading = this.keep(
            row.animate(LEFT, {
              duration: t.exit,
              easing: t.leave,
              fill: 'forwards',
            }),
          );
          fading.onfinish = fading.oncancel = () => row.remove();
        }
      }
      for (const { row, x, y } of moved) {
        const high = row === lifted;
        const frames: Keyframe[] = high
          ? [
              { transform: `translate(${x}px, ${y}px)` },
              {
                transform: `translate(${x / 2}px, ${y / 2}px) scale(${LIFT})`,
              },
              { transform: 'none' },
            ]
          : [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }];
        if (high) {
          row.style.zIndex = '1';
        }
        const travelling = this.keep(
          row.animate(frames, { duration: t.long, easing: t.travel }),
        );
        if (high) {
          travelling.onfinish = travelling.oncancel = () =>
            row.style.removeProperty('z-index');
        }
      }
    };
  }

  from(el: HTMLElement | null | undefined, box: DOMRect | null): void {
    if (!el || !box || box.width === 0 || !this.moves()) {
      return;
    }
    const { t } = this.engine;
    const now = el.getBoundingClientRect();
    const x = box.left - now.left;
    const y = box.top - now.top;
    const scale = box.width / now.width;
    // It stands where it stood: there is nowhere to fly from.
    if (
      now.width === 0 ||
      (Math.abs(x) < 1 && Math.abs(y) < 1 && Math.abs(scale - 1) < 0.01)
    ) {
      return;
    }
    const origin = el.style.transformOrigin;
    el.style.transformOrigin = '0 0';
    const flight = this.keep(
      el.animate(
        [
          {
            transform: `translate(${x}px, ${y}px) scale(${scale})`,
          },
          { transform: 'none' },
        ],
        { duration: t.stage, easing: t.travel },
      ),
    );
    flight.onfinish = flight.oncancel = () =>
      (el.style.transformOrigin = origin);
  }

  slide(el: Element | null | undefined, x: number, y: number): void {
    if (!el || !this.moves() || (Math.abs(x) < 0.5 && Math.abs(y) < 0.5)) {
      return;
    }
    const { t } = this.engine;
    this.keep(
      el.animate(
        [{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }],
        { duration: t.long, easing: t.travel },
      ),
    );
  }

  destroy(): void {
    this.gone = true;
    [...this.live].forEach((animation) => animation.cancel());
    this.live.clear();
    this.engine.destroy();
  }

  private keep(animation: Animation): Animation {
    this.live.add(animation);
    void animation.finished
      .catch(() => undefined)
      .finally(() => this.live.delete(animation));
    return animation;
  }

  /** What one kind is played with, outside a scene's entrance. */
  private context(): KindContext {
    const { t } = this.engine;
    const raw: KindContext['raw'] = (el, frames, given) => {
      if (el) {
        this.keep(
          el.animate(frames, { fill: 'backwards', easing: t.arrive, ...given }),
        );
      }
    };
    return {
      t,
      travel: curve(t.travel),
      base: 0,
      clear: 0,
      raw,
      add: raw,
      carried: () => false,
      later: (run, ms) => void this.engine.after(ms, run),
      tickBar: () => null,
      origin: null,
    };
  }
}
