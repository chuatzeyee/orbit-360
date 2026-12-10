import type {
  DesignBlock,
  DesignPage,
  RepeatOver,
} from '@orbit360/contract';
import { type QueryPlace, extrasOffered, settled } from './query-choices';

/**
 * A block made to go with where it stands after a change round it: its
 * query with the repeat it is now under, its extra columns with its rows,
 * comments of the subject only on a page about one question. The same block
 * back where nothing had to give.
 */
export function settledBlock(
  block: DesignBlock,
  pageRepeat: RepeatOver | null,
  sections: readonly string[],
): DesignBlock {
  const repeat = block.repeat ?? pageRepeat;
  switch (block.kind) {
    case 'TABLE': {
      const query = settled(block.query, { kind: 'TABLE', repeat, sections });
      const offered = extrasOffered(query.rows.source);
      const extraColumns = block.extraColumns.filter((each) =>
        offered.includes(each),
      );
      const same =
        query === block.query &&
        extraColumns.length === block.extraColumns.length;
      return same ? block : { ...block, query, extraColumns };
    }
    case 'FIGURE': {
      const place: QueryPlace = {
        kind: 'FIGURE',
        figureType: block.type,
        repeat,
        sections,
      };
      const query = settled(block.query, place);
      return query === block.query ? block : { ...block, query };
    }
    case 'BIG_NUMBER': {
      const query = settled(block.query, {
        kind: 'BIG_NUMBER',
        repeat,
        sections,
      });
      return query === block.query ? block : { ...block, query };
    }
    case 'COMMENTS':
      return block.questions === 'SUBJECT' &&
        repeat !== 'QUESTION_WITH_COMMENTS'
        ? { ...block, questions: 'ALL' }
        : block;
    default:
      return block;
  }
}

/** A page with every block settled for the repeat the page now has. */
export function settledPage(
  page: DesignPage,
  sections: readonly string[],
): DesignPage {
  const repeat = page.repeat?.over ?? null;
  const blocks = page.blocks.map((block) =>
    settledBlock(block, repeat, sections),
  );
  return blocks.every((block, at) => block === page.blocks[at])
    ? page
    : { ...page, blocks };
}
