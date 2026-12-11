import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import {
  BLOCK_ENTRANCES,
  PAGE_TRANSITIONS,
  type BlockEntrance,
  type PageTransition,
} from '@orbit360/contract';
import { NeueWordsComponent } from '../../reports/design-view/kit/neue-words.component';
import { LANDING_WORDS, MOTION_NAMES } from '../landing.words';
import { LANDING_STAGE } from '../motion/landing-stage';

/** An entrance a block may be given: every one of the builder's but "none". */
type Entrance = Exclude<BlockEntrance, 'NONE'>;
/** The blocks of the page the section draws. */
type Block = 'heading' | 'figure' | 'ticks' | 'mark' | 'bars';

/** The entrance each block of the page has when nothing was chosen: the one made for it. */
const OWN: Readonly<Record<Block, Entrance>> = {
  heading: 'WORDS',
  figure: 'COUNT_UP',
  ticks: 'TICKS',
  mark: 'DRAW',
  bars: 'BARS_GROW',
};

/** What the engine calls each entrance; a figure that counts up has no kind, it has a count. */
const KIND: Readonly<Record<Entrance, string | null>> = {
  RISE: 'rise',
  FADE: 'fade',
  WORDS: 'words',
  TICKS: 'ticks',
  DRAW: 'draw',
  COUNT_UP: null,
  BARS_GROW: 'grow',
};

const TURN: Readonly<
  Record<PageTransition, 'rise' | 'wipe' | 'split' | 'cut'>
> = { RISE: 'rise', WIPE: 'wipe', SPLIT: 'split', CUT: 'cut' };

/**
 * The builder: what can be designed, and the builder's own choices of motion
 * to try. The page drawn here is a small page of blocks; pressing a chip
 * plays that entrance, or that page turn, on it with the reel's engine. The
 * chips are the builder's own lists, so the section can offer nothing the
 * builder does not. The one figure on the page is the count of those
 * entrances.
 */
@Component({
  selector: 'app-lp-builder',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueWordsComponent],
  host: {
    class: 'lp-s lp-builder',
    role: 'region',
    'aria-labelledby': 'lp-builder-title',
    'data-field': 'white',
    'data-under': 'ink',
    'data-turn': 'wipe',
  },
  template: `
    <div class="lp-field"><i></i></div>
    <div class="lp-wrap">
      <div class="lp-builder__text">
        <h2 class="lp-title" id="lp-builder-title" data-in="words" data-o="0">
          <app-neue-words [text]="w.title" />
        </h2>
      </div>
      <div class="lp-builder__try">
        <div class="lp-canvas" role="img" [attr.aria-label]="w.canvas" data-in="fade" data-o="4">
          <div #page class="lp-canvas__window">
            <div class="lp-canvas__page">
              <p class="lp-canvas__h" [attr.data-in]="inOf('heading')" data-o="0">
                <app-neue-words [text]="w.page" />
              </p>
              <p class="lp-canvas__num" [attr.data-in]="inOf('figure')" data-o="2">
                <b [attr.data-count]="counts() ? entrances.length : null">{{
                  entrances.length
                }}</b>
                <span>{{ w.count }}</span>
              </p>
              <svg
                class="lp-canvas__mark"
                viewBox="0 0 120 120"
                [attr.data-in]="inOf('mark')"
                data-o="3"
              >
                <circle class="nv-d" cx="60" cy="60" r="46" />
                <path class="nv-d" d="M60 14 A46 46 0 0 1 106 60" />
              </svg>
              <span class="lp-canvas__ticks" [attr.data-in]="inOf('ticks')" data-o="4">
                @for (n of twelve; track n) {
                  <i></i>
                }
              </span>
              <div class="lp-canvas__bars">
                @for (share of bars; track share; let at = $index) {
                  <span
                    ><i
                      [style.--lp-share]="share"
                      [attr.data-in]="inOf('bars')"
                      [attr.data-o]="5 + at"
                    ></i
                  ></span>
                }
              </div>
            </div>
          </div>
        </div>
        <div class="lp-builder__chips" data-in="rise" data-o="8">
          <div role="group" [attr.aria-label]="w.entrances">
            <p class="lp-label" aria-hidden="true">{{ w.entrances }}</p>
            @for (entrance of entrances; track entrance) {
              <button
                type="button"
                class="lp-chip"
                [attr.aria-pressed]="chosen() === entrance"
                (click)="enterBy(entrance)"
              >
                {{ names.entrances[entrance] }}
              </button>
            }
          </div>
          <div role="group" [attr.aria-label]="w.turns">
            <p class="lp-label" aria-hidden="true">{{ w.turns }}</p>
            @for (turn of turns; track turn) {
              <button
                type="button"
                class="lp-chip"
                [attr.aria-pressed]="turned() === turn"
                (click)="turnBy(turn)"
              >
                {{ names.turns[turn] }}
              </button>
            }
          </div>
        </div>
      </div>
    </div>
  `,
  styleUrl: './builder.section.scss',
})
export class BuilderSection {
  protected readonly w = LANDING_WORDS.builder;
  protected readonly names = MOTION_NAMES;
  protected readonly entrances = BLOCK_ENTRANCES.filter(
    (entrance): entrance is Entrance => entrance !== 'NONE',
  );
  protected readonly turns = PAGE_TRANSITIONS;
  protected readonly twelve = Array.from({ length: 12 }, (_, at) => at);
  /** The lengths of the three bars, which stand for no figure. */
  protected readonly bars = [0.82, 0.56, 0.68];

  /** The entrance last tried, or none: every block then has its own. */
  protected readonly chosen = signal<Entrance | null>(null);
  protected readonly turned = signal<PageTransition | null>(null);
  /** Whether the figure counts up when the page is next played. */
  protected readonly counts = computed(
    () => this.chosen() === null || this.chosen() === 'COUNT_UP',
  );

  private readonly page = viewChild.required<ElementRef<HTMLElement>>('page');
  private readonly stage = inject(LANDING_STAGE);
  private readonly injector = inject(Injector);

  /** The kind a block is played by now: rise and fade move every block, any other entrance only the block made for it. */
  protected inOf(block: Block): string | null {
    const chosen = this.chosen();
    if (chosen === null) {
      return KIND[OWN[block]] ?? 'rise';
    }
    if (chosen === 'RISE' || chosen === 'FADE') {
      return KIND[chosen];
    }
    return OWN[block] === chosen ? (KIND[chosen] ?? 'fade') : null;
  }

  protected enterBy(entrance: Entrance): void {
    this.chosen.set(entrance);
    this.turned.set(null);
    this.play();
  }

  protected turnBy(turn: PageTransition): void {
    this.chosen.set(null);
    this.turned.set(turn);
    const page = this.page().nativeElement;
    this.stage.turn(page, TURN[turn]);
    this.play();
  }

  /** Plays the page once it is drawn with what was chosen. */
  private play(): void {
    afterNextRender(() => this.stage.replay(this.page().nativeElement), {
      injector: this.injector,
    });
  }
}
