import {
  DESIGN_MOTION_LIMITS,
  DESIGN_THEME_VALUES,
  type BlockEntrance,
  type DefinitionProblem,
  type DesignBlock,
  type ReportDesign,
  type StoredDesignBlockKind,
} from '@orbit360/contract';

/**
 * Which entrance each kind of block may take, and how long an entrance may
 * run. An entrance is one of the stage's own kinds; a kind of block takes
 * only those that have something of it to move: words for a heading, a
 * count where there is a number, bars, ticks and a drawn line for figures,
 * separators and marks.
 */

const PLAIN: readonly BlockEntrance[] = ['RISE', 'FADE', 'NONE'];

export const ENTRANCES_FOR: Readonly<
  Record<StoredDesignBlockKind, readonly BlockEntrance[]>
> = {
  HEADING: [...PLAIN, 'WORDS'],
  RICH_TEXT: PLAIN,
  TABLE: [...PLAIN, 'BARS_GROW', 'COUNT_UP'],
  FIGURE: [...PLAIN, 'BARS_GROW', 'TICKS', 'DRAW'],
  BIG_NUMBER: [...PLAIN, 'COUNT_UP'],
  SEPARATOR: [...PLAIN, 'DRAW', 'BARS_GROW', 'TICKS'],
  SPACER: ['NONE'],
  COMMENTS: PLAIN,
  WHO_RESPONDED: [...PLAIN, 'DRAW', 'COUNT_UP'],
  ANONYMITY: PLAIN,
  PAGE_NUMBER: PLAIN,
  COPYRIGHT: PLAIN,
  FACTS: PLAIN,
  KEY: [...PLAIN, 'BARS_GROW'],
  MARK: [...PLAIN, 'DRAW', 'TICKS'],
};

/** The stage's stagger between two steps of order, and the time an entrance takes where a block names none, in milliseconds at the regular pace. */
export const ENTRANCE_STAGGER_MS = 90;
export const ENTRANCE_DEFAULT_MS = 700;

/** When a block's entrance ends after its page comes on, at the design's pace, in milliseconds. */
export function entranceEndOf(block: DesignBlock, pace: number): number {
  const { order, delayMs, durationMs, entrance } = block.motion;
  if (entrance === 'NONE') return 0;
  return Math.round(
    (order * ENTRANCE_STAGGER_MS +
      delayMs +
      (durationMs ?? ENTRANCE_DEFAULT_MS)) *
      pace,
  );
}

/** A block whose entrance is not one its kind may take, at the entrance's path. */
export function entranceProblems(
  block: DesignBlock,
  path: string,
): readonly DefinitionProblem[] {
  return ENTRANCES_FOR[block.kind].includes(block.motion.entrance)
    ? []
    : [
        {
          path: `${path}.motion.entrance`,
          message: `A block of the kind ${block.kind} cannot come on by ${block.motion.entrance}.`,
        },
      ];
}

/** Every entrance that does not end at least a second before its page's dwell does: Play would turn the page on it. */
export function dwellProblems(
  design: ReportDesign,
): readonly DefinitionProblem[] {
  const pace = DESIGN_THEME_VALUES.pace[design.motion.pace];
  const rest = DESIGN_MOTION_LIMITS.restBeforeDwellEnds;
  return design.pages.flatMap((page, p) => {
    // A page Play does not go on from has no time to run out.
    if (!page.auto) return [];
    const dwell = page.dwellMs ?? design.motion.dwellMs;
    return page.blocks.flatMap((block, b) =>
      entranceEndOf(block, pace) <= dwell - rest
        ? []
        : [
            {
              path: `pages.${p}.blocks.${b}.motion`,
              message: `This entrance ends ${entranceEndOf(block, pace)} ms after the page comes on; it must end at least ${rest} ms before the page's ${dwell} ms are up.`,
            },
          ],
    );
  });
}
