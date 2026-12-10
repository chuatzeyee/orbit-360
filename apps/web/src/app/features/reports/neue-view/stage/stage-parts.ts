// What the stage stands on that is not its own state: the shape of a scene on stage and
// of a request, the names and numbers it reads the document by, its keys and its live
// line.
import type { NeueDeck, NeueDeckEntry } from '../deck/deck.types';
import type { Takeover } from '../engine/engine.contract';
import { NEUE_WORDS } from '../neue.words';
import type { SceneSource } from '../scene/scene.contract';
import type { LoadedScene } from '../scene/scene-store';

/** A scene mounted on the stage. Its inputs do not change while it moves. */
export interface SceneSlot {
  readonly id: number;
  readonly state: 'current' | 'entering' | 'leaving';
  readonly loaded: LoadedScene;
  readonly inputs: {
    readonly source: SceneSource | null;
    readonly entry: NeueDeckEntry;
    /** Kept for a scene with parts of its own to arrive on; no page of the deck names one. */
    readonly arrive: number | null;
  };
}

/** How a page is come to: by a move in a direction, or at rest; what takes the focus; and whether the scene is drawn anew. */
export interface How {
  readonly dir: 1 | -1 | null;
  /** The arriving title after a jump, the forward control on open; otherwise focus stays where it can. */
  readonly focus: 'title' | 'go' | null;
  /** Drawn anew even when it is the scene on stage: the report under it changed. */
  readonly fresh?: boolean;
}

/** What the takeover left for the first scene to move in from. */
export type Opened = Awaited<ReturnType<Takeover['open']>>;

/** On the document's root while the dialog is open: the page under the stage does not scroll. */
export const OPEN = 'nv-open';
export const LIVE_CHROME = '.nv-chrome--live';
export const BODY = '.nv-scene__body';
/** The forward control of the live chrome. */
export const FORWARD = `${LIVE_CHROME} [data-act="go"]`;
/** What a key or a press belongs to, and so is not the stage's to answer. */
export const CONTROL = 'button, a, [role="tab"], input, select, textarea';
/** A page runs on below the stage when more than this many pixels of it remain. */
export const SLACK = 8;
/** How much of its own height a page is scrolled on by Space and by "more below". */
export const SCROLL_SHARE = 0.8;
/** How far the down and up arrows scroll a page, in pixels: a browser's own step for them. */
export const ARROW_STEP = 40;
/** A key here is not the page's to scroll by: a field's own arrows, and the Pages menu's. */
export const OWN_ARROWS = 'input, select, textarea, .nv-pages';

export type KeyWay =
  | 'forward'
  | 'back'
  | 'first'
  | 'last'
  | 'replay'
  | 'play'
  | 'on'
  | 'down'
  | 'up';

/** The keys that turn the page, Space, which reads on, the arrows that scroll it, P, which plays the story, and R, which plays the entrance again. */
export const KEYS: Readonly<Record<string, KeyWay>> = {
  ' ': 'on',
  ArrowDown: 'down',
  ArrowUp: 'up',
  p: 'play',
  P: 'play',
  ArrowRight: 'forward',
  PageDown: 'forward',
  ArrowLeft: 'back',
  PageUp: 'back',
  Home: 'first',
  End: 'last',
  r: 'replay',
  R: 'replay',
};

/** The live line of a scene: its page, its title unless that is read otherwise, and that it could not be loaded when it could not. */
export const liveLine = (
  deck: NeueDeck,
  loaded: LoadedScene,
  title: string | null,
): string => {
  const page = loaded.entry.index + 1;
  const of = deck.entries.length;
  const line =
    title === null
      ? NEUE_WORDS.pageOf(page, of)
      : NEUE_WORDS.live(page, of, title);
  return loaded.source === null ? `${line}, ${NEUE_WORDS.unavailable}` : line;
};
