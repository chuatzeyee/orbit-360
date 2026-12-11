// The takeover of the viewport, and its way back. Opening by hand plays three beats:
// the stage grows out of the switch, the deck's ticks flying out of it with the window;
// the splash says whose report this is while the ticks gather into a ring; then the
// stage moves the cover in from the splash, the name going down to its line and the
// ring coming apart into the strip. The first two beats
// are played here; the third is the stage's own move, to which this hands the splash
// and the ring's flight. Closing folds the stage back into the switch. The splash is
// drawn only while a takeover runs.
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import type { NeueDeck } from '../deck/deck.types';
import type { MoveExtras, Takeover } from '../engine/engine.contract';
import { lengthOf } from '../../design-view/blocks/heading.block';
import { NeueWordsComponent } from '../../design-view/kit/neue-words.component';
import { NEUE_NAV } from '../scene/scene.contract';
import { measureRing, ringAngles } from './ring';
import {
  type Step,
  centreOf,
  clipOf,
  fade,
  fold,
  gateOf,
  grow,
  hold,
  measureSplash,
  ringToStrip,
  splashEntrance,
} from './takeover.motion';

type Opened = Awaited<ReturnType<Takeover['open']>>;

const NOTHING: Opened = { from: null, extras: null };
const INK = '.nv-stage__ink';
/** A scene the stage has mounted. */
const SLOT = ':scope > .nv-slot';

@Component({
  selector: 'app-neue-takeover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  templateUrl: './neue-takeover.component.html',
  styleUrl: './neue-takeover.component.scss',
  host: { class: 'nv-takeover' },
})
export class NeueTakeoverComponent implements Takeover {
  /** The report whose name, cycle and template the splash says. */
  readonly report = input.required<RateeReportDetail>();
  /** The deck of that report: a tick of the ring a page. */
  readonly deck = input.required<NeueDeck>();

  /** No splash; the splash drawn and out of sight until the stage's faces are there; the splash playing or left from. */
  protected readonly state = signal<'none' | 'waiting' | 'playing'>('none');
  protected readonly reader = computed(() => {
    const { ratee, cycle, template } = this.report();
    return {
      name: ratee.displayName,
      len: lengthOf(ratee.displayName),
      cycle: cycle.name,
      template: template.name,
    };
  });
  protected readonly ring = computed(() => ringAngles(this.deck().chapters));
  protected readonly words = { cycle: 'Cycle', template: 'Report' } as const;

  private readonly section = viewChild<ElementRef<HTMLElement>>('section');
  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly nav = inject(NEUE_NAV);
  private readonly injector = inject(Injector);
  private readonly view = inject(DOCUMENT).defaultView;

  /** Everything that is playing or holding its end. */
  private running: Animation[] = [];
  /** What settles the promises that are pending, with nothing. */
  private pending: (() => void)[] = [];
  /** Counts the settlings: what was started under an older number plays no further. */
  private turn = 0;
  constructor() {
    inject(DestroyRef).onDestroy(() => this.settle());
  }

  open(
    origin: DOMRect | null,
    ready: Promise<void> = Promise.resolve(),
  ): Promise<Opened> {
    this.settle();
    return this.until(NOTHING, (turn) => this.opening(origin, ready, turn));
  }

  close(origin: DOMRect | null): Promise<void> {
    this.settle();
    return this.until(undefined, () => this.closing(origin));
  }

  settle(): void {
    this.turn += 1;
    const running = this.running;
    this.running = [];
    running.forEach((animation) => animation.cancel());
    this.state.set('none');
    const pending = this.pending;
    this.pending = [];
    pending.forEach((resolve) => resolve());
  }

  /** The dialog this stands in, where it can animate; null in a document that cannot. */
  private stage(): HTMLElement | null {
    const stage = this.host.nativeElement.closest<HTMLElement>('dialog');
    return stage && typeof stage.animate === 'function' ? stage : null;
  }

  /** The switch's rectangle as the stage's window. */
  private clip(stage: HTMLElement, origin: DOMRect): string {
    return clipOf(
      origin,
      {
        width: this.view?.innerWidth ?? 0,
        height: this.view?.innerHeight ?? 0,
      },
      getComputedStyle(stage).getPropertyValue('--nv-radius').trim() || '0px',
    );
  }

  private async opening(
    origin: DOMRect | null,
    ready: Promise<void>,
    turn: number,
  ): Promise<Opened> {
    const stage = this.stage();
    if (!stage) {
      return NOTHING;
    }
    const motion = this.nav.motion;
    const t = motion.t;
    if (motion.reduced()) {
      await this.play([fade(stage, t, false)]);
      return NOTHING;
    }
    // Beat 1 starts in the task that opened the dialog, so the whole stage is never seen before it.
    const grown = origin
      ? this.play([grow(stage, this.clip(stage, origin), t)])
      : Promise.resolve();
    this.state.set('waiting');
    // Beat 2 plays inside the growing window: it waits for the stage's faces, and not
    // for the window to be whole.
    await ready;
    if (turn !== this.turn) {
      return NOTHING;
    }
    await this.drawn();
    const section = this.section()?.nativeElement;
    const parts = section ? measureSplash(section) : null;
    if (turn !== this.turn || !section || !parts) {
      return NOTHING;
    }
    const { steps, end } = splashEntrance(
      parts,
      t,
      origin ? centreOf(origin) : null,
      this.deck().chapters.length,
    );
    this.state.set('playing');
    void this.play(steps);
    // One step of rest after the entrance, and never before the window is whole.
    await Promise.all([grown, this.play([hold(section, end + t.step)])]);
    if (turn !== this.turn) {
      return NOTHING;
    }
    if (stage.querySelector(SLOT)) {
      // A key turned the page while the splash played: the stage already holds a scene
      // that did not come from the splash, and the splash is not left under it.
      this.settle();
      return NOTHING;
    }
    return { from: section, extras: this.parting(section, turn) };
  }

  /**
   * Beat 3's own part, for the stage's move: the ring comes apart into the strip. The
   * splash goes when that move has had its time, or at once when it is cut short.
   */
  private parting(section: HTMLElement, turn: number): MoveExtras {
    return (ctx) => {
      const ring = section.querySelector<HTMLElement>('.nv-ring');
      if (turn !== this.turn || !ring) {
        return [];
      }
      const leave = (): void => {
        if (turn === this.turn) {
          this.settle();
        }
      };
      const flights = this.start(ringToStrip(measureRing(ring), ctx));
      flights.forEach((flight) => flight.addEventListener('cancel', leave));
      void this.play([hold(section, gateOf(ctx.t))]).then(leave);
      return flights;
    };
  }

  private async closing(origin: DOMRect | null): Promise<void> {
    const stage = this.stage();
    if (!stage) {
      return;
    }
    const motion = this.nav.motion;
    const t = motion.t;
    await this.play(
      origin && !motion.reduced()
        ? fold(stage, stage.querySelector(INK), this.clip(stage, origin), t)
        : [fade(stage, t, true)],
    );
  }

  /** A promise of what `run` gives, which a settling resolves with `nothing` instead. */
  private until<T>(nothing: T, run: (turn: number) => Promise<T>): Promise<T> {
    const turn = this.turn;
    return new Promise<T>((resolve) => {
      this.pending.push(() => resolve(nothing));
      void run(turn).then(
        (value) => resolve(turn === this.turn ? value : nothing),
        (error: unknown) => {
          // A beat that could not be played must not hold the stage shut.
          resolve(nothing);
          console.error('Report reel: the takeover could not be played.', error);
        },
      );
    });
  }

  /** Starts the animations of a plan and keeps them, so that a settling can end them. */
  private start(steps: readonly Step[]): readonly Animation[] {
    const made = steps.map(({ el, frames, options }) =>
      el.animate(frames, options),
    );
    this.running.push(...made);
    return made;
  }

  /** Plays a plan; resolves when every animation of it has ended or was cancelled. */
  private async play(steps: readonly Step[]): Promise<void> {
    await Promise.allSettled(this.start(steps).map(({ finished }) => finished));
  }

  /** Resolves when the splash that was asked for is drawn. */
  private drawn(): Promise<void> {
    return new Promise((resolve) =>
      afterNextRender(() => resolve(), { injector: this.injector }),
    );
  }
}
