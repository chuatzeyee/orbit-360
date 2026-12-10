import type {
  BlockMotionView,
  BlockStand,
  DesignBlock,
  ReportDesign,
} from '@orbit360/contract';
import type { ReleasedReport } from '../calc/released-types';
import type { Subject } from '../calc/rows';
import type { FieldContext } from './merge-fields';

/** What a block is resolved with: the released report, the design, and where the block stands. */
export interface BlockContext extends FieldContext {
  readonly released: ReleasedReport;
  readonly design: ReportDesign;
  readonly subject: Subject | null;
  /** The key of the page about each section, by the section's key: where a row of sections opens. */
  readonly sectionPages: ReadonlyMap<string, string>;
}

/** What every view of a block has, before its own fields. */
export interface ViewBase {
  readonly id: string;
  readonly col: number;
  readonly span: number;
  readonly row: number;
  readonly motion: BlockMotionView;
  readonly carry: string | null;
  readonly stand?: BlockStand;
}

/** The key a carry travels by: its own, or with the subject where it goes by subject. */
export function carryKey(
  carry: DesignBlock['carry'],
  subjectKey: string | null,
): string | null {
  if (carry === null) return null;
  if (!carry.bySubject) return carry.key;
  return subjectKey === null ? null : `${carry.key}:${subjectKey}`;
}

/** The base of a block's view at a row of its page's grid. */
export function baseOf(
  block: DesignBlock,
  id: string,
  row: number,
  subject: Subject | null,
): ViewBase {
  const { entrance, order, delayMs, durationMs } = block.motion;
  return {
    id,
    col: block.col,
    span: block.span,
    row,
    motion: { entrance, order, delayMs, durationMs },
    // A table of rows carries row by row; the block itself only where it is the subject's.
    carry:
      block.kind === 'TABLE' || block.kind === 'FIGURE'
        ? null
        : carryKey(block.carry, subject?.key ?? null),
    // Written only where the design says it, so a design that does not is resolved as before.
    ...(block.stand === undefined ? {} : { stand: block.stand }),
  };
}
