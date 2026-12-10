import { DESIGN_LIMITS } from '@orbit360/contract';

/**
 * The rows of a page's grid, by the grid's own flow: a block stands on the
 * row of the block before it where it starts to the right of everything on
 * that row, and opens a new row otherwise. So the order of the list is the
 * order on the page, there is no row to store and nothing can overlap. The
 * builder, the narrow layout and the renderers all read rows from here.
 */
export function rowsOf(
  blocks: readonly { readonly col: number; readonly span: number }[],
): readonly number[] {
  let row = -1;
  let end: number = DESIGN_LIMITS.columns;
  return blocks.map(({ col, span }) => {
    if (col <= end) row += 1;
    end = Math.min(col + span - 1, DESIGN_LIMITS.columns);
    return row;
  });
}
