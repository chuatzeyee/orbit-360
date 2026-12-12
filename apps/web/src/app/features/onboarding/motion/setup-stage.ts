import {
  afterNextRender,
  DestroyRef,
  InjectionToken,
  type Injector,
} from '@angular/core';

/**
 * What a part of the set-up asks of its motion: to play an entrance, to let
 * a list's rows travel to their new places, to fly a thing in from where it
 * came. The wizard provides it. Before the wizard has started its motion,
 * outside the wizard and under reduced motion every one of these is nothing,
 * and whatever was asked simply stands.
 */
export interface SetupStage {
  /** Whether anything moves. */
  moves(): boolean;
  /** Plays the entrance of a part again, as it stands now: every [data-in] inside it. */
  replay(part: HTMLElement | null | undefined): void;
  /** Plays one kind on one element; returns when it ends, from now. */
  play(el: Element | null | undefined, kind: string, at?: number): number;
  /**
   * Reads where the rows of a list stand. The function it returns is called
   * once the list has been drawn again: rows that stayed travel to their new
   * places, `lifted` a little above the others, and a row that went fades
   * where it stood.
   */
  hold(
    list: HTMLElement | null | undefined,
    rows: string,
    lifted?: Element | null,
  ): () => void;
  /** A thing arrives from where something else stood: it flies from that box to its own. */
  from(el: HTMLElement | null | undefined, box: DOMRect | null): void;
  /** A thing has been drawn somewhere else: it travels there from as far away as it was. */
  slide(el: Element | null | undefined, x: number, y: number): void;
}

export const NO_STAGE: SetupStage = {
  moves: () => false,
  replay: () => undefined,
  play: () => 0,
  hold: () => () => undefined,
  from: () => undefined,
  slide: () => undefined,
};

export const SETUP_STAGE = new InjectionToken<SetupStage>('SETUP_STAGE');

/**
 * Runs once the page has been drawn again, for whoever asked while it still
 * stands: an answer that comes back after its step has gone draws nothing.
 */
export function onceDrawn(injector: Injector, run: () => void): void {
  if (injector.get(DestroyRef).destroyed) {
    return;
  }
  afterNextRender(run, { injector });
}
