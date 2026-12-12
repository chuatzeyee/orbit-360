import type {
  DesignBlock,
  DesignBlockView,
  FactView,
} from '@orbit360/contract';
import { type BlockContext, type ViewBase } from './context';
import { bigNumberViewOf, figureViewOf, tableViewOf } from './data-blocks';
import { fieldText, mergeTextOf, richTextOf } from './merge-fields';
import {
  anonymityViewOf,
  commentsViewOf,
  keyViewOf,
  whoRespondedViewOf,
} from './people-blocks';

/**
 * One block of a design as the view a renderer draws, or `null` where it
 * has nothing to draw: a heading whose text is empty, a list of facts with
 * none, a notice with no group to name. The page number and the ring of
 * pages are finished once every page is known (resolve-design.ts).
 */

/** The label the stock designs give the entry beside a name. A design that keeps it is given the organisation's own word. */
const STOCK_UNIT_LABEL = 'Division';

/** The kinds that show results: where a report has nothing it may show, one statement stands in their place. */
export const DATA_KINDS: readonly DesignBlock['kind'][] = [
  'TABLE',
  'FIGURE',
  'BIG_NUMBER',
  'COMMENTS',
  'KEY',
];

export function blockViewOf(
  block: DesignBlock,
  base: ViewBase,
  context: BlockContext,
): DesignBlockView | null {
  switch (block.kind) {
    case 'HEADING': {
      const text = mergeTextOf(block.text, context);
      return text === ''
        ? null
        : {
            ...base,
            kind: 'HEADING',
            text,
            level: block.level,
            size: block.size,
          };
    }
    case 'RICH_TEXT':
      return {
        ...base,
        kind: 'RICH_TEXT',
        doc: richTextOf(block.doc, context),
      };
    case 'TABLE':
      return tableViewOf(block, base, context);
    case 'FIGURE':
      return figureViewOf(block, base, context);
    case 'BIG_NUMBER':
      return bigNumberViewOf(block, base, context);
    case 'SEPARATOR':
      return { ...base, kind: 'SEPARATOR', style: block.style };
    case 'SPACER':
      return { ...base, kind: 'SPACER', size: block.size };
    case 'COMMENTS':
      return commentsViewOf(block, base, context);
    case 'WHO_RESPONDED':
      return whoRespondedViewOf(block, base, context);
    case 'ANONYMITY':
      return anonymityViewOf(block, base, context);
    case 'PAGE_NUMBER':
      // Written once the pages are counted.
      return { ...base, kind: 'PAGE_NUMBER', text: '' };
    case 'COPYRIGHT':
      return {
        ...base,
        kind: 'COPYRIGHT',
        text: context.released.facts.copyrightLine,
      };
    case 'FACTS': {
      const facts = block.facts.flatMap(({ label, field }): FactView[] => {
        const text = fieldText(field, context);
        if (text === '') {
          return [];
        }
        // The stock label of the entry beside a name is a stock word; the
        // report says the organisation's own word for that level.
        const said =
          field === 'DIVISION' && label === STOCK_UNIT_LABEL
            ? (context.released.facts.unitLevel ?? label)
            : label;
        return [{ label: said, text }];
      });
      return facts.length === 0 ? null : { ...base, kind: 'FACTS', facts };
    }
    case 'KEY':
      return keyViewOf(block, base, context);
    case 'MARK':
      // Drawn once the pages and their chapters are known.
      return {
        ...base,
        kind: 'MARK',
        variant: block.variant,
        ticks: [],
        label: '',
        lines: block.lines
          .map((line) => mergeTextOf(line, context))
          .filter((line) => line !== ''),
      };
  }
}
