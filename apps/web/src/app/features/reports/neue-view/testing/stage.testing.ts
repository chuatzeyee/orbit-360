// Test support. The bench every spec of the stage stands on: a host page with the stage
// in it, stand-ins for the dialog, the animations, the takeover and the scenes, and the
// readers a spec asks the stage through. Nothing in the application imports it.
import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { RateeReportDetail } from '@orbit360/contract';
import { afterEach, beforeEach, expect, vi } from 'vitest';
import type { NeuePageKey, NeueSceneModule } from '../deck/deck.types';
import { NEUE_WORDS } from '../neue.words';
import { NeueChromeComponent } from '../chrome/neue-chrome.component';
import type { NeueDeckEntry } from '../deck/deck.types';
import type { Dwell, NeueEngine } from '../engine/engine.contract';
import { type EngineFactory, NEUE_ENGINE } from '../engine/engine.token';
import { ReelEngine } from '../engine/reel-engine';
import { StillEngine } from '../engine/still-engine';
import { NeueViewComponent } from '../neue-view.component';
import { NeueSceneComponent } from '../scene/neue-scene.component';
import {
  NEUE_NAV,
  NEUE_SCENE_LOADERS,
  type SceneLoader,
  type SceneSource,
  titleIdOf,
} from '../scene/scene.contract';
import { NeueTakeoverComponent } from '../takeover/neue-takeover.component';
import { type AnimateStandIn, standInForAnimate } from './animate.stand-in';
import { standInForDialog } from './dialog.stand-in';
import { NEUE_REPORTS } from './neue-reports';
import { TOKENS } from './scene.testing';
import { StandInSceneComponent, standInScenes } from './scenes.stand-in';
import { TakeoverStandIn } from './takeover.stand-in';

/** A scene that says a page could not be loaded when it is handed no source, as the scene of the stage does. */
@Component({
  selector: 'app-neue-probe-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [NeueSceneComponent],
  template: `
    <app-neue-scene [entry]="entry()">
      <h2 class="nv-title" [id]="titleId()" tabindex="-1">{{ entry().key }}</h2>
      @if (!source()) {
        <p class="probe-unavailable">{{ unavailable }}</p>
      }
      <button
        type="button"
        class="probe-to-overall"
        (click)="nav.goTo('overall')"
      >
        overall
      </button>
    </app-neue-scene>
  `,
})
export class ProbeSceneComponent {
  readonly source = input<SceneSource | null>(null);
  readonly entry = input.required<NeueDeckEntry>();
  readonly arrive = input<number | null>(null);
  protected readonly nav = inject(NEUE_NAV);
  protected readonly unavailable = NEUE_WORDS.unavailable;
  protected readonly titleId = computed(() => titleIdOf(this.entry().key));
}

export const probe: SceneLoader = () =>
  Promise.resolve({ SCENE: ProbeSceneComponent });

@Component({
  imports: [NeueViewComponent],
  template: `
    <button type="button" id="anchor">View Report</button>
    <app-neue-view
      [report]="report()"
      [page]="page()"
      [anchor]="anchor()"
      [byHand]="byHand"
      (pageChange)="changed($event)"
      (closed)="closed.push('closed')"
    />
  `,
})
export class HostComponent {
  readonly report = signal<RateeReportDetail>(NEUE_REPORTS.full);
  readonly page = signal<NeuePageKey | null>(null);
  readonly anchor = signal<HTMLElement | null>(null);
  /** Whether the stage's write is fed straight back into `page`, as the shell does. */
  echo = false;
  hand = false;
  readonly byHand = vi.fn(() => this.hand);
  readonly changes: NeuePageKey[] = [];
  readonly closed: string[] = [];

  changed(key: NeuePageKey): void {
    this.changes.push(key);
    if (this.echo) {
      this.page.set(key);
    }
  }
}

export interface Options {
  readonly page?: NeuePageKey | null;
  readonly hand?: boolean;
  readonly echo?: boolean;
  readonly loaders?: Partial<Record<NeueSceneModule, SceneLoader>>;
  /** Whether the anchor is the button of the host. */
  readonly anchored?: boolean;
  /** The engine the stage is given: the still one unless a spec asks for the reel. */
  readonly engine?: 'still' | 'reel';
}

/** A hold of the story that a spec ends by hand. */
export interface Held {
  readonly run: HTMLElement;
  readonly lead: number;
  readonly ended: () => void;
  readonly dwell: { [K in keyof Dwell]: ReturnType<typeof vi.fn> };
}

/**
 * Sets the stage up for the specs of one file: the stand-ins go in before each test and
 * come out after it, and `draw` gives a stage with the readers a spec asks it through.
 */
export function stageBench() {
  let animate: AnimateStandIn;
  let dialogs: { restore(): void };
  let fixture: ComponentFixture<HostComponent> | null = null;
  let engines: NeueEngine[] = [];

  beforeEach(() => {
    animate = standInForAnimate();
    dialogs = standInForDialog();
    engines = [];
  });

  afterEach(async () => {
    fixture?.destroy();
    fixture = null;
    animate.restore();
    dialogs.restore();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.body.replaceChildren();
    document.documentElement.classList.remove('nv-open');
    // A press the stage answered and closed under is heard on the document, which the spec files share, until the next press: this is it.
    document.dispatchEvent(new MouseEvent('pointerdown'));
    // The stage goes on loading the pages either side after a test has what it asked for.
    await vi.dynamicImportSettled();
  });

  /** Lets what is pending happen, a few times over, ending every animation as it goes. */
  async function idle(drawn: ComponentFixture<HostComponent>): Promise<void> {
    for (let turn = 0; turn < 4; turn += 1) {
      drawn.detectChanges();
      await drawn.whenStable();
      await new Promise((resolve) => setTimeout(resolve, 2));
      animate.finishAll();
    }
    drawn.detectChanges();
    await drawn.whenStable();
  }

  async function draw(options: Options = {}) {
    const factory: EngineFactory = (stage, chrome) => {
      const engine: NeueEngine =
        options.engine === 'reel'
          ? new ReelEngine(stage, chrome, TOKENS)
          : new StillEngine(TOKENS, chrome);
      for (const name of [
        'finish',
        'destroy',
        'move',
        'enter',
        'settle',
        'dwell',
      ] as const) {
        vi.spyOn(engine, name);
      }
      engines.push(engine);
      return engine;
    };
    TestBed.configureTestingModule({
      providers: [
        {
          provide: NEUE_SCENE_LOADERS,
          useValue: standInScenes(options.loaders),
        },
        { provide: NEUE_ENGINE, useValue: factory },
      ],
    });
    TestBed.overrideComponent(NeueViewComponent, {
      remove: { imports: [NeueTakeoverComponent] },
      add: { imports: [TakeoverStandIn] },
    });
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const drawn = TestBed.createComponent(HostComponent);
    fixture = drawn;
    const host = drawn.componentInstance;
    const root = drawn.nativeElement as HTMLElement;
    document.body.append(root);
    host.page.set(options.page ?? null);
    host.hand = options.hand ?? false;
    host.echo = options.echo ?? false;
    if (options.anchored) {
      host.anchor.set(root.querySelector<HTMLElement>('#anchor'));
    }
    drawn.detectChanges();
    await drawn.whenStable();

    const dialog = root.querySelector('dialog') as HTMLDialogElement;
    const scenes = () =>
      Array.from(dialog.querySelectorAll<HTMLElement>('section.nv-scene'));
    const keys = () => scenes().map((scene) => scene.dataset['key']);
    let most = 0;
    const watched = new MutationObserver(
      () => (most = Math.max(most, scenes().length)),
    );
    watched.observe(dialog, { childList: true, subtree: true });

    /** Waits until the scene of `key` stands alone on the stage, at rest. */
    const restsOn = async (key: NeuePageKey): Promise<void> => {
      await vi.waitFor(
        () => {
          drawn.detectChanges();
          animate.finishAll();
          expect(keys()).toEqual([key]);
          expect(
            dialog.querySelector(
              `.nv-slot.nv-is-current section[data-key="${key}"]`,
            ),
          ).not.toBeNull();
        },
        { interval: 2, timeout: 3000 },
      );
      await idle(drawn);
    };
    /** Waits until two scenes share the stage: a move is running. */
    const moves = async (): Promise<void> => {
      await vi.waitFor(
        () => {
          drawn.detectChanges();
          expect(scenes()).toHaveLength(2);
          expect(engines[0]?.move).toHaveBeenCalled();
        },
        { interval: 2, timeout: 3000 },
      );
    };
    const press = (
      key: string,
      init: KeyboardEventInit = {},
      on: EventTarget = document.body,
    ): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      });
      on.dispatchEvent(event);
      return event;
    };
    const takeover = (): TakeoverStandIn =>
      drawn.debugElement.query(By.directive(TakeoverStandIn)).componentInstance;
    const arrival = (): number | null =>
      (
        drawn.debugElement.query(By.directive(StandInSceneComponent))
          .componentInstance as StandInSceneComponent
      ).arrive();
    const said = (selector: string): string =>
      (dialog.querySelector(selector)?.textContent ?? '')
        .replace(/\s+/g, ' ')
        .trim();

    const liveChrome = (): NeueChromeComponent =>
      drawn.debugElement.query(By.css('.nv-chrome--live')).componentInstance;
    /** Takes the holds of the story out of the engine's hands: a spec ends each by hand. */
    const holds = (): Held[] => {
      const held: Held[] = [];
      vi.mocked(engines[0].dwell).mockImplementation((run, lead, ended) => {
        const dwell = { pause: vi.fn(), play: vi.fn(), cancel: vi.fn() };
        held.push({ run, lead, ended, dwell });
        return dwell;
      });
      return held;
    };

    return {
      drawn,
      host,
      root,
      dialog,
      liveChrome,
      holds,
      showModal,
      scenes,
      keys,
      most: () => most,
      restsOn,
      moves,
      press,
      takeover,
      arrival,
      said,
      engine: () => engines[0],
      tick: (i: number) =>
        dialog.querySelector<HTMLElement>(`.nv-tick[data-i="${i}"]`),
      act: (name: string) =>
        dialog.querySelector<HTMLElement>(
          `.nv-chrome--live [data-act="${name}"]`,
        ),
    };
  }

  return {
    draw,
    idle,
    /** The animations asked for in the test that is running. */
    get animate(): AnimateStandIn {
      return animate;
    },
    /** The spec destroyed the stage itself: nothing is left to destroy after it. */
    forget(): void {
      fixture = null;
    },
  };
}

/** Makes every scene's page as tall as the spec says, in a document that lays nothing out. */
export function tallPages(): { tall: boolean } {
  const page = { tall: true };
  const isBody = (el: Element): boolean =>
    el.classList.contains('nv-scene__body');
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(
    function (this: Element) {
      return isBody(this) && page.tall ? 2000 : 0;
    },
  );
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockImplementation(
    function (this: Element) {
      return isBody(this) ? 500 : 0;
    },
  );
  return page;
}

export const reduce = (): void => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-reduced-motion: reduce)',
  }));
};
