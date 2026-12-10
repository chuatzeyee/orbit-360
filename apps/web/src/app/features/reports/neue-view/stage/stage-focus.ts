// Where the focus goes when a scene arrives, and what the live line then says. A scene
// that leaves with the focus would drop it to the body, and the keys with it.
import type { NeueDeck } from '../deck/deck.types';
import type { LoadedScene } from '../scene/scene-store';
import { type How, LIVE_CHROME, liveLine } from './stage-parts';

export interface Arrival {
  readonly stage: HTMLElement;
  /** The section of the scene that arrived. */
  readonly to: HTMLElement | undefined;
  readonly deck: NeueDeck;
  readonly loaded: LoadedScene;
  readonly how: How;
  /** Whether a scene stood on the stage before this one. */
  readonly first: boolean;
  /** What held the focus before the stage drew the scene, and whether the leaving scene held it. */
  readonly focused: Element | null;
  readonly held: boolean;
}

/** Gives the focus to the arriving title, or to the forward control, as the arrival asks; returns the live line. */
export function arrive({
  stage,
  to,
  deck,
  loaded,
  how,
  first,
  focused,
  held,
}: Arrival): string {
  const title = to?.querySelector<HTMLElement>('.nv-title');
  const titled = how.focus === 'title' || held;
  if (titled) {
    title?.focus({ preventScroll: true });
  } else if (
    how.focus === 'go' ||
    first ||
    (focused instanceof HTMLElement &&
      focused.dataset['act'] === 'back' &&
      !focused.isConnected)
  ) {
    // On open, however the first scene was come to, and when Back went from under the focus on the first page.
    stage
      .querySelector<HTMLElement>(`${LIVE_CHROME} [data-act="go"]`)
      ?.focus({ preventScroll: true });
  }
  return liveLine(
    deck,
    loaded,
    // A title that takes the focus is read by that: the line does not say it again.
    titled && title
      ? null
      : title?.textContent?.replace(/\s+/g, ' ').trim() || loaded.entry.name,
  );
}
