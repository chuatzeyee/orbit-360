import type {
  ReportChip,
  ReportPart,
  ReportPartView,
} from '@orbit360/contract';

/**
 * Parts of a report: a part of the
 * template is a run of its blocks; in the layout it runs over those of its
 * blocks that are present, after any block left out before it is taken
 * away. A part none of whose blocks is present has no heading and no chip,
 * so a heading never stands over nothing.
 */

/**
 * The parts as laid out. `placed[i]` is the template's index of the block at
 * `i + 1` in the layout (the head is at 0 in both).
 */
export function partsOf(
  parts: readonly ReportPart[],
  placed: readonly number[],
): readonly ReportPartView[] {
  return parts.flatMap((part): ReportPartView[] => {
    const inPart = placed
      .map((definitionIndex, i) => ({ definitionIndex, layoutIndex: i + 1 }))
      .filter(
        ({ definitionIndex }) =>
          definitionIndex >= part.firstBlockIndex &&
          definitionIndex <= part.lastBlockIndex,
      );
    if (inPart.length === 0) {
      return [];
    }
    return [
      {
        name: part.name,
        firstBlockIndex: inPart[0].layoutIndex,
        lastBlockIndex: inPart[inPart.length - 1].layoutIndex,
      },
    ];
  });
}

/** The head's chips under parts: one for each part present, in order, leading to its first block. */
export function partChips(parts: readonly ReportPartView[]): ReportChip[] {
  return parts.map(({ name, firstBlockIndex }) => ({
    label: name,
    blockIndex: firstBlockIndex,
  }));
}
