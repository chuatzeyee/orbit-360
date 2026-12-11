import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { LANDING_WORDS } from '../landing.words';
import { LANDING_STAGE } from '../motion/landing-stage';
import { EXAMPLE_FACTS, exampleFigureOf } from './example.data';

/** A page of the miniature, and the chapter of the example report it is taken from. */
type Page = 'picture' | 'sections' | 'standouts' | 'who';
const CHAPTER: Readonly<Record<Page, number | null>> = {
  picture: 1,
  sections: 2,
  standouts: 3,
  who: null,
};
const PAGES: readonly Page[] = ['picture', 'sections', 'standouts', 'who'];
/** How long a page of the miniature is held. */
const HOLD = 4600;

/**
 * The example report in miniature: a few of its pages, one after another,
 * each brought on by the reel's own entrances (a figure counts up, bars
 * grow) and, where there is room, by its wipe. It turns its pages only
 * while it is in the window, it can be paused, and where nothing moves all
 * of its pages simply stand side by side. What it says is read once, as
 * plain sentences; the moving pages are a picture of them. Every figure is
 * the example's own (example.data.ts).
 */
@Component({
  selector: 'app-lp-mini',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'lp-mini',
    '[class.lp-mini--compact]': 'compact()',
    '[class.lp-mini--live]': 'live()',
  },
  template: `
    <p class="vh">{{ said }}</p>
    @if (!compact()) {
      <div class="lp-mini__bar">
        <span class="lp-mini__ticks" aria-hidden="true">
          @for (page of pages(); track page; let at = $index) {
            <i [class.is-on]="live() && at === now()"></i>
          }
        </span>
        @if (live()) {
          <button
            type="button"
            class="lp-mini__pause"
            data-act="pause-preview"
            [attr.aria-pressed]="paused()"
            (click)="toggle()"
          >
            <i [class.is-paused]="paused()" aria-hidden="true"></i
            >{{ paused() ? w.resume : w.pause }}
          </button>
        }
      </div>
    }
    <div class="lp-mini__pages" aria-hidden="true">
      @for (page of pages(); track page; let at = $index) {
        <div
          class="lp-mini__page"
          [attr.data-page]="page"
          [class.is-on]="at === now()"
          [class.is-leaving]="at === leaving()"
        >
          <div class="lp-mini__in">
            @switch (page) {
              @case ('picture') {
                <p class="lp-mini__what" data-in="fade" data-o="0">
                  {{ facts.overall.title }}
                </p>
                <p class="lp-mini__figure" data-in="rise" data-o="0">
                  <span [attr.data-count]="facts.overall.figure">{{
                    facts.overall.figure
                  }}</span>
                </p>
                <p class="lp-mini__of" data-in="fade" data-o="3">
                  {{ facts.overall.outOf }}
                </p>
                <p class="lp-mini__self" data-in="rise" data-o="5">
                  <span
                    >{{ facts.overall.self.label }}
                    <b>{{ facts.overall.self.figure }}</b></span
                  >
                  <span>{{ facts.overall.difference }}</span>
                </p>
              }
              @case ('sections') {
                <p class="lp-mini__what" data-in="fade" data-o="0">
                  {{ w.sections }}
                </p>
                <ul class="lp-mini__rows">
                  @for (row of facts.sections; track row.name; let i = $index) {
                    <li data-in="fade" [attr.data-o]="1 + i">
                      <span>{{ row.name }}</span>
                      <b>{{ row.figure }}</b>
                      <span class="lp-mini__track"
                        ><i
                          [style.--lp-share]="row.share"
                          data-in="grow"
                          [attr.data-o]="2 + i"
                        ></i
                      ></span>
                    </li>
                  }
                </ul>
              }
              @case ('standouts') {
                <p class="lp-mini__what" data-in="fade" data-o="0">
                  {{ w.standouts }}
                </p>
                <ul class="lp-mini__pair">
                  <li data-in="rise" data-o="1">
                    <span>{{ w.strength }}</span>
                    <b>{{ facts.strength }}</b>
                    <em [attr.data-count]="figureOf(facts.strength)">{{
                      figureOf(facts.strength)
                    }}</em>
                  </li>
                  <li data-in="rise" data-o="4">
                    <span>{{ w.area }}</span>
                    <b>{{ facts.area }}</b>
                    <em [attr.data-count]="figureOf(facts.area)">{{
                      figureOf(facts.area)
                    }}</em>
                  </li>
                </ul>
              }
              @case ('who') {
                <p class="lp-mini__what" data-in="fade" data-o="0">
                  {{ w.who }}
                </p>
                <ul class="lp-mini__who">
                  @for (
                    group of facts.groups;
                    track group.type;
                    let i = $index
                  ) {
                    <li
                      [class.is-held]="!group.shown"
                      data-in="rise"
                      [attr.data-o]="1 + i * 2"
                    >
                      <b>{{ group.label }}</b>
                      <span>{{ group.detail }}</span>
                    </li>
                  }
                </ul>
              }
            }
          </div>
        </div>
      }
    </div>
  `,
  styleUrl: './landing-mini.component.scss',
})
export class LandingMiniComponent {
  /** Set in the hero's ring: three pages, small, with no bar of its own. */
  readonly compact = input(false);
  /** The chapter of the example report the page now shown is taken from, or none. */
  readonly chapter = output<number | null>();

  protected readonly w = LANDING_WORDS.report;
  protected readonly facts = EXAMPLE_FACTS;
  protected readonly figureOf = exampleFigureOf;
  protected readonly pages = computed(() =>
    this.compact() ? PAGES.filter((page) => CHAPTER[page] !== null) : PAGES,
  );
  /** What the miniature says, once, for a reader who is read to. */
  protected readonly said = said();

  protected readonly now = signal(0);
  protected readonly leaving = signal<number | null>(null);
  /** True where its pages turn: motion plays and the window can be watched. */
  readonly live = signal(false);
  readonly paused = signal(false);

  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly stage = inject(LANDING_STAGE);
  private readonly injector = inject(Injector);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private left: ReturnType<typeof setTimeout> | null = null;
  private seen = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    let gone = false;
    destroyRef.onDestroy(() => (gone = true));
    this.stage.whenMoving(() => {
      if (gone || typeof IntersectionObserver !== 'function') {
        return;
      }
      this.live.set(true);
      this.chapter.emit(CHAPTER[this.pages()[0]]);
      const observer = new IntersectionObserver(
        ([entry]) => {
          this.seen = entry.isIntersecting;
          this.run();
        },
        { threshold: 0.3 },
      );
      observer.observe(this.host);
      const onShown = (): void => this.run();
      document.addEventListener('visibilitychange', onShown);
      destroyRef.onDestroy(() => {
        observer.disconnect();
        document.removeEventListener('visibilitychange', onShown);
        this.stop();
        if (this.left) {
          clearTimeout(this.left);
        }
      });
    });
  }

  /** Pauses the pages, or lets them turn again. */
  toggle(): void {
    this.paused.update((paused) => !paused);
    this.run();
  }

  /** Holds the pages still while something else has the window (the example on the real stage). */
  hold(held: boolean): void {
    this.held = held;
    this.run();
  }
  private held = false;

  private run(): void {
    const turning =
      this.live() &&
      this.seen &&
      !this.paused() &&
      !this.held &&
      !document.hidden;
    if (!turning) {
      this.stop();
    } else if (!this.timer) {
      this.timer = setTimeout(() => {
        this.timer = null;
        this.turn();
        this.run();
      }, HOLD);
    }
  }

  private stop(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private turn(): void {
    const pages = this.pages();
    const from = this.now();
    const to = (from + 1) % pages.length;
    this.now.set(to);
    this.chapter.emit(CHAPTER[pages[to]]);
    // With room, the page before stays under the one that wipes in over it.
    if (!this.compact()) {
      this.leaving.set(from);
      if (this.left) {
        clearTimeout(this.left);
      }
      this.left = setTimeout(() => this.leaving.set(null), 900);
    }
    afterNextRender(
      () => {
        const page = this.host.querySelector<HTMLElement>(
          '.lp-mini__page.is-on',
        );
        if (page) {
          if (!this.compact()) {
            this.stage.turn(page, 'wipe');
          }
          this.stage.replay(page);
        }
      },
      { injector: this.injector },
    );
  }
}

function said(): string {
  const { overall, sections, groups, strength, area } = EXAMPLE_FACTS;
  const w = LANDING_WORDS.report;
  return [
    `${w.exampleSaid}.`,
    `${overall.title}: ${overall.figure} ${overall.outOf}.`,
    `${overall.self.label}: ${overall.self.figure}, ${overall.difference}.`,
    `${w.sections}: ${sections.map((row) => `${row.name} ${row.figure}`).join(', ')}.`,
    `${w.strength}: ${strength}. ${w.area}: ${area}.`,
    `${w.who}: ${groups.map((group) => `${group.label}, ${group.detail.toLowerCase()}`).join('; ')}.`,
  ].join(' ');
}
