/** Where a block is drawn, in the canvas's own pixels. */
export interface Box {
  readonly id: string;
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Whether a drawn block was made from the design's block: its id, or its id with the place a repeat adds. */
export function isOf(drawn: string, id: string): boolean {
  return (
    drawn === id ||
    (drawn.startsWith(`${id}-`) && /^\d+$/.test(drawn.slice(id.length + 1)))
  );
}

/** Where each block of a page is drawn inside a sheet, from the corner of the box that holds it. */
export function boxesOf(
  sheet: HTMLElement,
  origin: DOMRect,
  ids: readonly string[],
): readonly Box[] {
  const drawn = Array.from(sheet.querySelectorAll<HTMLElement>('[data-b]'));
  return ids.flatMap((id): Box[] => {
    const rects = drawn
      .filter((el) => isOf(el.dataset['b'] ?? '', id))
      .map((el) => (el.firstElementChild ?? el).getBoundingClientRect())
      .filter((rect) => rect.width > 0);
    if (rects.length === 0) return [];
    const left = Math.min(...rects.map((rect) => rect.left));
    const top = Math.min(...rects.map((rect) => rect.top));
    const right = Math.max(...rects.map((rect) => rect.right));
    const bottom = Math.max(...rects.map((rect) => rect.bottom));
    return [
      {
        id,
        left: Math.round(left - origin.left),
        top: Math.round(top - origin.top),
        width: Math.round(right - left),
        height: Math.max(Math.round(bottom - top), 10),
      },
    ];
  });
}

/** How near above a block another may end before the block's name is set inside its own top edge. */
const TAG_ROOM = 22;

/** Whether the name of a chosen block has no room above it: the sheet's top, or a block close above. */
export function tagInside(box: Box, boxes: readonly Box[]): boolean {
  if (box.top < TAG_ROOM) return true;
  return boxes.some(
    (other) =>
      other.id !== box.id &&
      other.left < box.left + box.width &&
      other.left + other.width > box.left &&
      other.top + other.height > box.top - TAG_ROOM &&
      other.top < box.top,
  );
}
