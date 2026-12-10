// The story of the stage: Play, the hold of a page that goes forward by itself, and
// the reading of a page that runs on below the stage. Every page but the last holds, so
// Play runs from wherever it is pressed to the closing page and ends there. It keeps what only the story
// needs and asks the stage for the rest, so the stage holds the scenes and this holds
// the pace.
import { signal } from '@angular/core';
import type { Dwell, NeueEngine } from '../engine/engine.contract';
import { now, scrollDown } from './stage-dom';
import { SCROLL_SHARE, SLACK } from './stage-parts';

export interface StoryStage {
  readonly engine: () => NeueEngine;
  /** The scroller of the scene on stage. */
  readonly body: () => HTMLElement | null;
  /** Whether the page on stage holds while the story plays. */
  readonly canPlay: () => boolean;
  /** The run bar of the page's own tick, which fills as the page holds. */
  readonly run: () => HTMLElement | null;
  readonly menuOpen: () => boolean;
  readonly forward: () => void;
  /** How long the page on stage holds, in milliseconds; null for the token's hold. */
  readonly dwellMs?: () => number | null;
}

export class StageStory {
  /** Whether the story plays: a page that holds goes forward by itself. */
  readonly playing = signal(false);
  /** Whether the page on stage runs on below it. */
  readonly hasMore = signal(false);

  /** The hold of the page on stage while the story plays. */
  private hold: Dwell | null = null;
  /** Whether a pointer is held on a scene: the story waits. */
  private held = false;
  /** Where the page stood when the story last read on down it; -1 before it has. */
  private readFrom = -1;
  /** When the entrance on stage ends, on the document's timeline. */
  private entranceEnds = 0;
  /** The frame in which "more below" is read again after a scroll. */
  private frame = 0;

  constructor(private readonly stage: StoryStage) {}

  /** Heard for every scene's scroller: what lies below is read again, once a frame. */
  readonly scrolled = (): void => {
    if (this.frame || typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      this.readMore();
    });
  };

  /** P, or the Play control: the story plays or pauses, on a page that holds, unless motion is reduced. */
  toggle(): void {
    if (!this.stage.canPlay() || this.stage.engine().reduced()) {
      return;
    }
    this.playing.update((playing) => !playing);
    if (this.hold) {
      this.pace();
    } else if (this.playing()) {
      this.dwell(Math.max(0, this.entranceEnds - now()));
    }
  }

  /** A new scene is on stage: nothing of the last one's reading is kept. */
  fresh(holds: boolean): void {
    this.hasMore.set(false);
    this.readFrom = -1;
    if (!holds) {
      // A page that does not hold ends the story.
      this.playing.set(false);
    }
  }

  /** An entrance began that ends `end` ms from now: the page holds from there. */
  entered(end: number): void {
    this.entranceEnds = now() + end;
    this.dwell(end);
  }

  /**
   * Holds the page on stage for the story: its tick's run bar fills once the entrance
   * has ended, and then the deck goes forward. A page that runs on below the stage is
   * read on first, a hold a stretch of it, so the story plays every page to its end
   * without the reader's hand.
   */
  private dwell(lead: number): void {
    this.stop();
    if (!this.playing() || !this.stage.canPlay()) {
      return;
    }
    const run = this.stage.run();
    if (!run) {
      return;
    }
    const ended = (): void => {
      this.hold = null;
      const at = this.stage.body()?.scrollTop ?? 0;
      // A page that did not move when it was last read on has no more to give.
      if (this.runsOn() && at !== this.readFrom) {
        this.readFrom = at;
        this.scrollOn();
        this.dwell(0);
      } else {
        this.stage.forward();
      }
    };
    const ms = this.stage.dwellMs?.() ?? null;
    this.hold =
      ms === null
        ? this.stage.engine().dwell(run, lead, ended)
        : this.stage.engine().dwell(run, lead, ended, ms);
    this.pace();
  }

  stop(): void {
    this.hold?.cancel();
    this.hold = null;
  }

  /** Ends the story for good: the stage is closing or gone. */
  end(cancel: boolean): void {
    if (cancel) {
      this.stop();
    }
    this.hold = null;
    this.playing.set(false);
    if (this.frame) {
      cancelAnimationFrame(this.frame);
      this.frame = 0;
    }
  }

  /** A pointer came down on a scene, or was let go: holding a scene holds the story. */
  hand(held: boolean): void {
    if (this.held !== held) {
      this.held = held;
      this.pace();
    }
  }

  /** The story waits while a pointer holds a scene, while the menu is open and while the document is hidden. */
  pace(): void {
    if (!this.hold) {
      return;
    }
    if (
      this.playing() &&
      !this.held &&
      !this.stage.menuOpen() &&
      !document.hidden
    ) {
      this.hold.play();
    } else {
      this.hold.pause();
    }
  }

  /** Reads whether the page on stage runs on below it, for the sign that says so. */
  readMore(): void {
    const body = this.stage.body();
    const seen = body ? body.scrollTop + body.clientHeight : 0;
    this.hasMore.set((body?.scrollHeight ?? 0) - seen > SLACK);
  }

  /** Scrolls the page on stage on by most of its height, or back up by as much. */
  scrollOn(sign: 1 | -1 = 1): void {
    const body = this.stage.body();
    if (body) {
      scrollDown(
        body,
        sign * body.clientHeight * SCROLL_SHARE,
        !this.stage.engine().reduced(),
      );
    }
  }

  /** Space: reads on down the page while more of it remains, then turns it. A held Space turns no page. */
  readOn(repeat: boolean): void {
    if (this.runsOn()) {
      this.scrollOn();
    } else if (!repeat) {
      this.stage.forward();
    }
  }

  /** Whether more of the page on stage remains below what is shown. */
  runsOn(): boolean {
    const body = this.stage.body();
    return (
      body !== null &&
      body.scrollHeight - body.scrollTop - body.clientHeight > SLACK
    );
  }
}
