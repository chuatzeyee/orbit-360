// The stage of Neue: one native modal dialog over the live web report, holding the
// scene on stage (two for the length of a move), the chrome and its ghost, the ink
// layer and the live line. It owns the dialog, the way in and the way out, the keys
// and the presses. Which scenes are mounted and what the address is told is kept in
// stage/stage-scenes.ts, the pace of the story in stage/stage-story.ts; what moves,
// and how, is the engine's.
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  Injector,
  ViewEncapsulation,
  afterNextRender,
  computed,
  effect,
  forwardRef,
  inject,
  input,
  output,
  untracked,
  viewChild,
} from '@angular/core';
import type { RateeReportDetail } from '@orbit360/contract';
import {
  type ChromeAct,
  type ChromeView,
  chromeView,
} from './chrome/chrome.model';
import { NeueChromeComponent } from './chrome/neue-chrome.component';
import { DesignStylesComponent } from '../design-view/design-styles.component';
import { themeVars } from '../design-view/page/theme-vars';
import { deckOf } from './deck/deck-of';
import { entryOf } from './deck/deck-walk';
import type { NeuePageKey } from './deck/deck.types';
import type { NeueEngine, Takeover } from './engine/engine.contract';
import { NEUE_ENGINE } from './engine/engine.token';
import { fontsReady } from './engine/fonts';
import { NEUE_WORDS } from './neue.words';
import {
  NEUE_NAV,
  NEUE_SCENE_LOADERS,
  type NeueNav,
} from './scene/scene.contract';
import { SceneStore } from './scene/scene-store';
import { onePress, rectOf, scrollDown } from './stage/stage-dom';
import { type KeyHands, answerKey, keyAsk } from './stage/stage-keys';
import { StageMenu } from './stage/stage-menu';
import { pressUnder } from './stage/stage-press';
import { CONTROL, LIVE_CHROME, OPEN } from './stage/stage-parts';
import { StageScenes } from './stage/stage-scenes';
import { StageStory } from './stage/stage-story';
import { NeueTakeoverComponent } from './takeover/neue-takeover.component';

@Component({
  selector: 'app-neue-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [
    NgComponentOutlet,
    DesignStylesComponent,
    NeueChromeComponent,
    NeueTakeoverComponent,
  ],
  providers: [
    { provide: NEUE_NAV, useExisting: forwardRef(() => NeueViewComponent) },
  ],
  templateUrl: './neue-view.component.html',
  styleUrl: './styles/stage.scss',
  host: {
    // Heard here and not on the dialog: a press is listened for, and nothing is made a control by it.
    '(document:keydown)': 'key($event)',
    '(document:visibilitychange)': 'story.pace()',
    '(window:pointerup)': 'story.hand(false)',
    '(window:pointercancel)': 'story.hand(false)',
    '(window:resize)': 'resized()',
  },
})
export class NeueViewComponent implements NeueNav {
  readonly report = input.required<RateeReportDetail>();
  /** The page the address names; null, or a key the deck lacks, is the first page. */
  readonly page = input<NeuePageKey | null>(null);
  /** The View Report button: the takeover grows from it and folds back into it. Its rectangle is read when needed, not kept. */
  readonly anchor = input<HTMLElement | null>(null);
  /** Called once, when the stage opens: true plays the takeover, false opens settled. */
  readonly byHand = input<() => boolean>(() => false);
  /** Once, at rest, with the key of the page on stage. */
  readonly pageChange = output<NeuePageKey>();
  readonly closed = output<void>();

  /** The deck of the report in hand: every page, chapter and name the stage and the chrome draw. */
  protected readonly deck = computed(() => deckOf(this.report()));
  /** The Pages menu. */
  protected readonly menu = new StageMenu({
    stage: () => this.stage().nativeElement,
    pace: () => this.story.pace(),
  });
  /** The copyright line of the report's template, for both bars and for every scene's frame; `null` for none. */
  readonly copyright = computed(() => this.report().template.copyrightLine);
  /** What the design's theme sets on the stage: its faces, the scale of its type, its corners and lines. */
  protected readonly theme = computed(() =>
    themeVars(this.report().design.theme),
  );
  protected readonly label = computed(() =>
    NEUE_WORDS.stage(this.report().ratee.displayName),
  );

  private readonly stage =
    viewChild.required<ElementRef<HTMLDialogElement>>('stage');
  private readonly takeover = viewChild.required<Takeover>('takeover');
  private readonly injector = inject(Injector);
  private readonly makeEngine = inject(NEUE_ENGINE);
  private readonly loaders = inject(NEUE_SCENE_LOADERS);

  private engine: NeueEngine | null = null;
  /** The takeover, kept from the moment the stage opens so that it can be settled when the stage goes. */
  private seat: Takeover | null = null;
  private phase: 'shut' | 'open' | 'closing' | 'ended' = 'shut';
  /** The report the scenes on stage were drawn from. */
  private drawn: RateeReportDetail | null = null;
  /** The press that is down, or was last down: what the browser itself makes of one the stage answered is stopped. */
  private readonly press = onePress();

  protected readonly store = new SceneStore(
    this.loaders,
    () => this.report(),
    () => this.deck(),
  );
  /** What the stage does for each thing a key asks. */
  private readonly hands: KeyHands = {
    shut: () => this.shut(),
    menu: () => this.menu.shut(true),
    replay: () => this.scenes.replay(),
    play: () => this.story.toggle(),
    read: (repeat) => this.story.readOn(repeat),
    readBack: () => this.story.scrollOn(-1),
    scroll: (by, repeat) => {
      const body = this.scenes.body();
      if (body) {
        scrollDown(body, by, !repeat && !this.motor.reduced());
      }
    },
    turn: (way) => this.scenes.byKey(way),
  };

  protected readonly story: StageStory = new StageStory({
    engine: () => this.motor,
    body: () => this.scenes.body(),
    canPlay: () => this.chrome()?.canPlay ?? false,
    run: () =>
      this.stage().nativeElement.querySelector<HTMLElement>(
        `${LIVE_CHROME} .nv-tick[data-i="${this.chrome()?.now}"] .nv-tick__run`,
      ),
    menuOpen: () => this.menu.open(),
    forward: () => this.scenes.forward(),
    dwellMs: () => {
      const key = this.scenes.heading;
      return key === null ? null : entryOf(this.deck(), key).dwellMs;
    },
  });
  protected readonly scenes: StageScenes = new StageScenes({
    dialog: () => this.stage().nativeElement,
    engine: () => this.motor,
    deck: () => this.deck(),
    store: this.store,
    story: this.story,
    seat: () => this.seat,
    chrome: () => this.chrome(),
    isOpen: () => this.phase === 'open',
    hasEnded: () => this.phase === 'ended',
    shutMenu: (refocus) => this.menu.shut(refocus),
    tell: (page) => this.pageChange.emit(page),
    injector: this.injector,
  });
  protected readonly chrome = computed<ChromeView | null>(() => {
    const place = this.scenes.place();
    return place
      ? chromeView(this.deck(), place.scene, {
          was: place.was,
          playing: this.story.playing(),
          hasMore: this.story.hasMore(),
          reduced: this.scenes.calm(),
        })
      : null;
  });

  constructor() {
    afterNextRender(() => void this.open());
    effect(() => {
      const page = this.page();
      untracked(() => this.scenes.addressed(page));
    });
    effect(() => {
      const report = this.report();
      untracked(() => {
        if (this.drawn !== null && this.drawn !== report) {
          // The report changed under the stage: the scene on stage is drawn again from it.
          this.drawn = report;
          this.scenes.redraw();
        }
      });
    });
    inject(DestroyRef).onDestroy(() => this.leave());
  }

  /** What a scene asks of the stage: a page, come to as a move, forward or back by the order of the deck, its title taking the focus. */
  goTo(page: NeuePageKey): void {
    this.scenes.jump(page, 'title');
  }

  /** The tokens and the reduced-motion reading, for a scene's own small moves. */
  get motion(): Pick<NeueEngine, 't' | 'reduced'> {
    return this.motor;
  }

  protected key(event: KeyboardEvent): void {
    const stage = this.stage().nativeElement;
    if (this.phase !== 'open' || !stage.open) {
      return;
    }
    const asked = keyAsk(event, stage, {
      menu: this.menu.open(),
      ready: this.scenes.heading !== null,
      hasBody: this.scenes.body() !== null,
      runsOn: () => this.story.runsOn(),
    });
    answerKey(asked, this.hands);
  }

  /** What the reader asks through the chrome. */
  protected act(act: ChromeAct): void {
    switch (act.kind) {
      case 'go':
        return this.scenes.forward();
      case 'back':
        return this.scenes.back();
      case 'page':
        return this.scenes.jump(act.key, 'title');
      case 'shut':
        return this.shut();
      case 'play':
        return this.story.toggle();
      case 'pages':
        return this.menu.toggle();
      case 'more':
        return this.story.scrollOn();
      case 'print':
        // Paper is the whole report, a sheet a page, whatever page is on stage.
        this.menu.shut(true);
        return this.stage().nativeElement.ownerDocument.defaultView?.print();
    }
  }

  /** A pointer held on a scene holds the story; a press outside the menu closes it; a press on a control a move has covered is answered here. */
  protected pressed(event: Event): void {
    const target = event.target instanceof Element ? event.target : null;
    if (!target?.closest('.nv-pages, [data-act="pages"]')) {
      this.menu.shut(false);
    }
    if (!target?.closest(`${CONTROL}, .nv-chrome`)) {
      this.story.hand(true);
    }
    this.press.down(
      this.scenes.moving &&
        event instanceof MouseEvent &&
        event.button === 0 &&
        pressUnder(
          {
            dialog: this.stage().nativeElement,
            engine: this.motor,
            scenes: this.scenes,
            press: this.press,
            isOpen: () => this.phase === 'open',
            injector: this.injector,
          },
          event.clientX,
          event.clientY,
        ),
    );
  }

  /** The stage changed size: a move would end in the wrong place, so it ends now; what lies below is read again. */
  protected resized(): void {
    if (this.phase !== 'open') {
      return;
    }
    if (this.scenes.moving) {
      this.motor.finish();
    }
    this.story.readMore();
  }

  /** Close, Escape, or the browser asking: the takeover folds the stage away, the dialog closes, and the shell is told. */
  protected shut(): void {
    if (this.phase !== 'open') {
      return;
    }
    this.phase = 'closing';
    this.scenes.turn();
    this.story.end(true);
    this.menu.open.set(false);
    this.motor.finish();
    this.scenes.settle();
    const folded = this.seat?.close(rectOf(this.anchor())) ?? Promise.resolve();
    const end = (): void => {
      if (this.phase !== 'closing') {
        return;
      }
      this.stage().nativeElement.close?.();
      this.ended();
    };
    void folded.then(end, end);
  }

  /** The browser closed the dialog by itself: the shell is told at once. */
  protected shutByBrowser(): void {
    if (this.phase === 'open' || this.phase === 'closing') {
      this.ended();
    }
  }

  private get motor(): NeueEngine {
    this.engine ??= this.makeEngine(
      this.stage().nativeElement,
      () => this.stage().nativeElement.querySelector<HTMLElement>(LIVE_CHROME),
      this.report().design.theme.pace,
    );
    return this.engine;
  }

  /** Opens the dialog, holds the page under it still, and shows the first scene: moved in from the takeover when opened by hand, settled when an address opened it. */
  private async open(): Promise<void> {
    if (this.phase !== 'shut') {
      return;
    }
    const stage = this.stage().nativeElement;
    const scenes = this.scenes;
    this.seat = this.takeover();
    stage.showModal?.();
    document.documentElement.classList.add(OPEN);
    // One listener for every scene's scroller: a scroll does not bubble, so it is heard on its way down.
    stage.addEventListener('scroll', this.story.scrolled, {
      capture: true,
      passive: true,
    });
    this.press.hear(stage);
    this.phase = 'open';
    const first = scenes.keyOf(this.page());
    scenes.heading = first;
    // What the address says is kept as it was said: a key the deck lacks is put right once, at rest.
    scenes.said = this.page() ?? first;
    this.drawn = this.report();
    const turn = scenes.turn();
    const current = (): boolean => scenes.isTurn(turn) && this.phase === 'open';
    // The first scene loads while the stage's faces do, so that no title wraps again once it is drawn.
    void this.store.load(first);
    const ready = fontsReady(stage, this.motor.t);
    if (this.byHand()() && !this.motor.reduced()) {
      const opened = await this.seat.open(rectOf(this.anchor()), ready);
      if (!current()) {
        if (this.phase === 'open') {
          // A key turned the page while the takeover played: nothing will move in from its splash.
          this.seat.settle();
        }
        return;
      }
      scenes.opened = opened;
    } else {
      await ready;
      if (!current()) {
        return;
      }
    }
    await scenes.request(first, {
      dir: scenes.opened?.from ? 1 : null,
      focus: 'go',
    });
  }

  /** The dialog has closed: the page scrolls again, and the shell is told, once. */
  private ended(): void {
    if (this.phase === 'ended') {
      return;
    }
    this.phase = 'ended';
    this.scenes.turn();
    this.story.end(true);
    this.engine?.finish();
    this.unhear();
    this.closed.emit();
  }

  /** The stage is destroyed, open or not, at rest or not: everything is ended and nothing is said. */
  private leave(): void {
    this.phase = 'ended';
    this.scenes.turn();
    this.story.end(false);
    this.engine?.destroy();
    this.seat?.settle();
    this.unhear();
  }

  /** Stops hearing the scenes scroll and the presses come down, and lets the page under the stage scroll again. */
  private unhear(): void {
    const stage = this.stage().nativeElement;
    stage.removeEventListener('scroll', this.story.scrolled, { capture: true });
    this.press.leave(stage);
    document.documentElement.classList.remove(OPEN);
  }
}
