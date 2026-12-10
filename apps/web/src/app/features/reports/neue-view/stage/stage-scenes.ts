// The scenes of the stage: which are mounted (one, or two for the length of a move),
// the request that brings a page, the move it arrives by, and the rest it comes to,
// when the address is told. The stage owns the dialog, the way in and the way out, and
// hands this what it needs of them.
import { type Injector, afterNextRender, signal } from '@angular/core';
import type { ChromeView } from '../chrome/chrome.model';
import {
  backOf,
  entryOf,
  firstOf,
  lastOf,
  forwardOf,
  indexOf,
} from '../deck/deck-walk';
import type { NeueDeck, NeuePageKey } from '../deck/deck.types';
import type { NeueEngine, Takeover } from '../engine/engine.contract';
import type { LoadedScene, SceneStore } from '../scene/scene-store';
import { arrive } from './stage-focus';
import {
  BODY,
  type How,
  LIVE_CHROME,
  type Opened,
  type SceneSlot,
} from './stage-parts';
import type { StageStory } from './stage-story';

export interface ScenesStage {
  readonly dialog: () => HTMLDialogElement;
  readonly engine: () => NeueEngine;
  readonly deck: () => NeueDeck;
  readonly store: SceneStore;
  readonly story: StageStory;
  readonly seat: () => Takeover | null;
  readonly chrome: () => ChromeView | null;
  /** Whether the stage is open, and whether it has ended for good. */
  readonly isOpen: () => boolean;
  readonly hasEnded: () => boolean;
  readonly shutMenu: (refocus: boolean) => void;
  /** The address is told the page on stage. */
  readonly tell: (page: NeuePageKey) => void;
  readonly injector: Injector;
}

export class StageScenes {
  readonly slots = signal<readonly SceneSlot[]>([]);
  /** The page the chrome stands on, and the index of the page it left for it. */
  readonly place = signal<{
    readonly scene: NeuePageKey;
    readonly was: number;
  } | null>(null);
  /** Whether motion is reduced, as read when the stage last drew a scene. */
  readonly calm = signal(false);
  /** Whether the move that is running goes back: the chrome that was then lies over the live one. */
  readonly backing = signal(false);
  /** The chrome that was, drawn under the live one for the length of a move. */
  readonly ghost = signal<ChromeView | null>(null);
  /** What the chrome that was said of a tick under the pointer or the focus: the ghost goes on saying it. */
  readonly ghostPeek = signal('');
  readonly live = signal('');

  /** The page the latest request asked for: where forward and Back count from. */
  heading: NeuePageKey | null = null;
  /** The page the address holds, as far as the stage knows: the one it opened on, or last told, or was last told. */
  said: NeuePageKey | null = null;
  /** What the takeover left for the first scene to move in from, until a scene has taken it. */
  opened: Opened | null = null;
  /** Whether a move is running. */
  moving = false;

  private ids = 0;
  /** The number of the latest request: a load that resolves under an older number is dropped. */
  private turns = 0;

  constructor(private readonly stage: ScenesStage) {}

  /** A new turn: whatever was asked under an older number is dropped when it resolves. */
  turn(): number {
    return ++this.turns;
  }

  /** The number of the latest turn, for something that must still be wanted when it happens. */
  turnNow(): number {
    return this.turns;
  }

  isTurn(turn: number): boolean {
    return turn === this.turns;
  }

  /** The key the deck holds for what was asked: its own, or the first page's. */
  keyOf(page: NeuePageKey | null): NeuePageKey {
    const deck = this.stage.deck();
    return page === null ? firstOf(deck) : entryOf(deck, page).key;
  }

  /** The address changed. The stage's own write coming back moves nothing; any other page is a jump. */
  addressed(page: NeuePageKey | null): void {
    if (!this.stage.isOpen() || this.heading === null) {
      return;
    }
    const key = this.keyOf(page);
    if (key === this.said) {
      return;
    }
    this.said = key;
    if (key !== this.heading) {
      void this.request(key, { dir: null, focus: 'title' });
    }
  }

  /** The report changed under the stage: the scene on stage is drawn again from it, at rest, on the page of the same key where the new deck has one. */
  redraw(): void {
    if (this.stage.isOpen() && this.heading !== null) {
      void this.request(this.keyOf(this.heading), {
        dir: null,
        focus: null,
        fresh: true,
      });
    }
  }

  forward(): void {
    if (this.stage.isOpen() && this.heading) {
      const deck = this.stage.deck();
      const to = forwardOf(deck, this.heading) ?? firstOf(deck);
      void this.request(to, { dir: 1, focus: null });
    }
  }

  back(): void {
    const to = this.heading ? backOf(this.stage.deck(), this.heading) : null;
    if (to && this.stage.isOpen()) {
      void this.request(to, { dir: -1, focus: null });
    }
  }

  /** A key that turns the page: on, back, or to either end of the deck. */
  byKey(way: 'forward' | 'back' | 'first' | 'last'): void {
    if (way === 'forward') {
      this.forward();
    } else if (way === 'back') {
      this.back();
    } else {
      const deck = this.stage.deck();
      this.jump(way === 'first' ? firstOf(deck) : lastOf(deck), null);
    }
  }

  /** A page come to as a move, forward or back by the order of the deck. */
  jump(page: NeuePageKey, focus: How['focus']): void {
    if (!this.stage.isOpen() || this.heading === null) {
      return;
    }
    const deck = this.stage.deck();
    const dir = indexOf(deck, page) >= indexOf(deck, this.heading) ? 1 : -1;
    void this.request(this.keyOf(page), { dir, focus });
  }

  /** The scroller of the scene on stage. */
  body(): HTMLElement | null {
    return this.sections().at(-1)?.querySelector<HTMLElement>(BODY) ?? null;
  }

  /** Settles the scene on stage and plays its entrance again, one step in. */
  replay(): void {
    const scene = this.sections().at(-1);
    const slot = this.slots().at(-1);
    if (!scene || !slot) {
      return;
    }
    const engine = this.stage.engine();
    engine.finish();
    engine.settle(scene);
    this.stage.story.entered(
      engine.enter(scene, {
        kinds: slot.loaded.module.KINDS ?? {},
        base: engine.t.step,
      }),
    );
  }

  /**
   * Asks for a page. The last request wins: it ends the move that is running, at rest,
   * and a load that resolves under an older number is dropped.
   */
  async request(asked: NeuePageKey, how: How): Promise<void> {
    const turn = this.turn();
    this.heading = asked;
    this.stage.story.stop();
    // The menu goes with the page: a focus inside it goes back to its control first.
    this.stage.shutMenu(document.activeElement?.closest('.nv-pages') != null);
    this.stage.engine().finish();
    this.settle();
    const loaded = await this.stage.store.load(asked);
    if (this.isTurn(turn) && this.stage.isOpen()) {
      this.mount(loaded, how, turn);
    }
  }

  /** Leaves the newest scene alone on the stage, as the current one, with no ghost under it. */
  settle(): void {
    const slots = this.slots();
    const newest = slots.at(-1);
    if (newest && (slots.length > 1 || newest.state !== 'current')) {
      this.slots.set([{ ...newest, state: 'current' }]);
    }
    this.ghost.set(null);
    this.backing.set(false);
  }

  /** Puts a loaded scene on the stage: in place of the one there, or beside it for the length of a move. */
  private mount(loaded: LoadedScene, how: How, turn: number): void {
    const from = this.slots().at(-1) ?? null;
    // A scene that could not be loaded gives way to itself once it can.
    const mended = from?.loaded.source === null && loaded.source !== null;
    if (from?.loaded.entry.key === loaded.entry.key && !how.fresh && !mended) {
      this.again(from, how);
      return;
    }
    const dialog = this.stage.dialog();
    const engine = this.stage.engine();
    const opened = this.opened;
    this.opened = null;
    const splash = from ? null : (opened?.from ?? null);
    const moving =
      how.dir !== null && !how.fresh && (from !== null || splash !== null);
    const calm = engine.reduced();
    // Back is the leaving scene's own window run the other way, over the earlier scene at rest.
    const back = moving && from !== null && how.dir === -1 && !calm;
    const focused = document.activeElement;
    const held = this.sections().at(-1)?.contains(focused) ?? false;
    const next: SceneSlot = {
      id: ++this.ids,
      state: moving && !back ? 'entering' : 'current',
      loaded,
      inputs: { source: loaded.source, entry: loaded.entry, arrive: null },
    };
    if (moving && from) {
      // The chrome that was is drawn again as it stood, with what it said of a tick.
      this.ghostPeek.set(
        dialog
          .querySelector(`${LIVE_CHROME} .nv-pos__ch`)
          ?.textContent?.trim() ?? '',
      );
      this.ghost.set(this.stage.chrome());
    } else {
      // A scene replaced with no move is given to no move to settle: its entrance ends here.
      this.sections().forEach((scene) => engine.settle(scene));
    }
    this.slots.set(
      moving && from
        ? [back ? { ...from, state: 'leaving' } : from, next]
        : [next],
    );
    this.backing.set(back);
    this.calm.set(calm);
    this.stage.story.fresh(loaded.entry.auto);
    this.place.set({
      scene: loaded.entry.key,
      was: from?.loaded.entry.index ?? -1,
    });
    afterNextRender(
      () => {
        const seat = this.stage.seat();
        if (opened && !splash) {
          // The first scene did not move in from the takeover: its splash goes now.
          seat?.settle();
        }
        if (!this.isTurn(turn) || !this.stage.isOpen()) {
          if (splash) {
            seat?.settle();
          }
          return;
        }
        const sections = this.sections();
        const to = sections.at(-1);
        this.live.set(
          arrive({
            stage: dialog,
            to,
            deck: this.stage.deck(),
            loaded,
            how,
            first: !from,
            focused,
            held,
          }),
        );
        this.stage.story.readMore();
        const chrome = dialog.querySelector<HTMLElement>(LIVE_CHROME);
        const source = splash ?? (moving ? sections[0] : null);
        if (!to || !source || source === to || !chrome) {
          this.rest();
          this.stage.story.entered(0);
          return;
        }
        this.moving = true;
        const { done, entranceEnd } = engine.move({
          from: source,
          to,
          dir: how.dir ?? 1,
          kinds: loaded.module.KINDS ?? {},
          chrome,
          ghost: dialog.querySelector<HTMLElement>('.nv-chrome--ghost'),
          ...(splash && opened?.extras ? { extras: opened.extras } : {}),
        });
        this.stage.story.entered(entranceEnd);
        void done.then(() => {
          if (splash && !this.stage.hasEnded()) {
            // Beat three has played: the splash it moved in from goes.
            seat?.settle();
          }
          if (this.isTurn(turn) && this.stage.isOpen()) {
            this.rest();
          }
        });
      },
      { injector: this.stage.injector },
    );
  }

  /** The scene on stage was asked for again: it stays, and its title takes the focus where that was asked. */
  private again(slot: SceneSlot, how: How): void {
    this.slots.set([{ ...slot, state: 'current' }]);
    if (how.focus === 'title') {
      this.sections()
        .at(-1)
        ?.querySelector<HTMLElement>('.nv-title')
        ?.focus({ preventScroll: true });
    }
    this.rest();
  }

  /** The stage has come to rest: one scene, no ghost, the address told, once, if it holds another page, and the pages either side made ready. */
  private rest(): void {
    this.moving = false;
    this.settle();
    const loaded = this.slots().at(-1)?.loaded;
    if (!loaded) {
      return;
    }
    if (loaded.asked !== this.said) {
      this.said = loaded.asked;
      this.stage.tell(loaded.asked);
    }
    // The neighbours load now, so that the next title is on time from the second page on.
    for (const near of [forwardOf, backOf]) {
      const key = near(this.stage.deck(), loaded.entry.key);
      if (key) {
        void this.stage.store.load(key);
      }
    }
  }

  /** The sections of the scenes on stage, in the order of their slots. */
  private sections(): readonly HTMLElement[] {
    return Array.from(this.stage.dialog().children)
      .filter((child) => child.classList.contains('nv-slot'))
      .flatMap((slot) => {
        const scene = slot.querySelector<HTMLElement>('section.nv-scene');
        return scene ? [scene] : [];
      });
  }
}
