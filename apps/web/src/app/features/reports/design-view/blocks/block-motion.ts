// How a block's parts come on, read from its view. A block writes the engine's
// attributes and nothing else: the kind of each part (`data-in`) and the step it starts
// on (`data-o`). The delay and the duration stand on the block's frame, which the page
// writes. An entrance a part cannot take falls back to a rise; `NONE` writes nothing,
// so the part is drawn at rest. Off the stage nothing reads these, and every page is still.
import type { BlockEntrance, DesignBlockView } from '@orbit360/contract';

export interface BlockIn {
  /** The kind a plain part of the block takes; `null` for no entrance. */
  readonly part: 'rise' | 'fade' | null;
  /** The stagger step of the block. */
  readonly o: number;
  /** Whether nothing of the block moves: its bars and counts are drawn at rest. */
  readonly still: boolean;
  readonly entrance: BlockEntrance;
}

export function blockIn(view: DesignBlockView): BlockIn {
  const { entrance, order } = view.motion;
  const still = entrance === 'NONE';
  return {
    part: still ? null : entrance === 'FADE' ? 'fade' : 'rise',
    o: order,
    still,
    entrance,
  };
}

/** The step of the nth part of a block: its parts follow one another, a long list sharing its last steps. */
export const stepOf = (o: number, at: number, most = 8): number =>
  o + Math.min(at, most);
