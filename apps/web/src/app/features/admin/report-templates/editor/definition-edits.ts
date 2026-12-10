import type {
  ReportBlock,
  ReportBlockKind,
  ReportPart,
  ReportTemplateDefinition,
} from '@orbit360/contract';
import { newBlock } from './new-block';
import { FIXED_KINDS } from './offer';

/**
 * The edits of a definition's blocks. Each returns a new
 * definition and leaves the one given as it was; an edit the rules do not allow returns
 * the definition given, unchanged. The head is first and cannot move; the account of
 * anonymity is last and cannot move; neither, nor *Who responded*, can be removed.
 * Parts are runs of blocks by position, so adding or removing a block keeps each part
 * over the same blocks.
 */

export type Move = -1 | 1;

/** Whether a block may be removed. */
export function isRemovable(block: ReportBlock): boolean {
  return !FIXED_KINDS.includes(block.kind);
}

/** Whether the block at `index` may move by one place, staying between the head and the last block. */
export function canMove(
  definition: ReportTemplateDefinition,
  index: number,
  by: Move,
): boolean {
  const last = definition.blocks.length - 1;
  const to = index + by;
  return index > 0 && index < last && to > 0 && to < last;
}

export function moveBlock(
  definition: ReportTemplateDefinition,
  index: number,
  by: Move,
): ReportTemplateDefinition {
  if (!canMove(definition, index, by)) return definition;
  const to = index + by;
  const blocks = definition.blocks.map((block, i) =>
    i === index
      ? definition.blocks[to]
      : i === to
        ? definition.blocks[index]
        : block,
  );
  return { ...definition, blocks };
}

/** Adds a new block of a kind just before the last block, the account of anonymity. */
export function addBlock(
  definition: ReportTemplateDefinition,
  kind: ReportBlockKind,
): ReportTemplateDefinition {
  const at = definition.blocks.length - 1;
  const blocks = [
    ...definition.blocks.slice(0, at),
    newBlock(kind, definition),
    ...definition.blocks.slice(at),
  ];
  const parts = definition.parts.map((part) => shifted(part, at, 1));
  return { ...definition, blocks, parts };
}

export function removeBlock(
  definition: ReportTemplateDefinition,
  index: number,
): ReportTemplateDefinition {
  const block = definition.blocks[index];
  if (!block || !isRemovable(block)) return definition;
  const blocks = definition.blocks.filter((_, i) => i !== index);
  const parts = definition.parts
    .map((part) => shifted(part, index, -1))
    .filter((part) => part.lastBlockIndex >= part.firstBlockIndex);
  return { ...definition, blocks, parts };
}

export function replaceBlock(
  definition: ReportTemplateDefinition,
  index: number,
  block: ReportBlock,
): ReportTemplateDefinition {
  const blocks = definition.blocks.map((b, i) => (i === index ? block : b));
  return { ...definition, blocks };
}

/**
 * A part after a block is inserted before index `at` (by 1) or removed from `at`
 * (by -1). Every index at or after `at` moves, but a removed block's part keeps its
 * first index, so the part is one shorter.
 */
function shifted(part: ReportPart, at: number, by: 1 | -1): ReportPart {
  const moves = (index: number, isFirst: boolean) =>
    by > 0 ? index >= at : isFirst ? index > at : index >= at;
  return {
    ...part,
    firstBlockIndex:
      part.firstBlockIndex + (moves(part.firstBlockIndex, true) ? by : 0),
    lastBlockIndex:
      part.lastBlockIndex + (moves(part.lastBlockIndex, false) ? by : 0),
  };
}
