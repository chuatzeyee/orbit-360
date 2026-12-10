import {
  RICH_TEXT_HEADING_LEVELS,
  SITE_POLICY_MAX_BLOCKS,
  SITE_POLICY_MAX_CHARACTERS,
  isRichTextLink,
  type RichTextBlock,
  type RichTextDocument,
  type RichTextList,
  type RichTextListItem,
  type RichTextMark,
  type RichTextParagraph,
  type RichTextRun,
  type SitePolicyRefusal,
} from '@orbit360/contract';

/**
 * Formatted text, checked: a document is accepted only when every part of it
 * is one of the closed set, and what is accepted is a copy holding those
 * parts and nothing else. Nothing is repaired: a part that is not allowed is
 * refused with the place it stands at, so that what is stored is exactly what
 * was sent or nothing at all.
 */

export type RichTextCheck =
  | { readonly ok: true; readonly document: RichTextDocument }
  | {
      readonly ok: false;
      readonly reason: SitePolicyRefusal;
      /** The place of the fault as a path into the document; empty for the document itself. */
      readonly path: string;
    };

/** A fault found while reading; caught at the one entry point. */
class Fault extends Error {
  constructor(
    readonly reason: SitePolicyRefusal,
    readonly path: string,
  ) {
    super(reason);
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The value as a record holding only the keys named, each at most once by nature. */
function recordOf(
  value: unknown,
  path: string,
  keys: readonly string[],
): Record<string, unknown> {
  if (
    !isRecord(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  ) {
    throw new Fault('SHAPE', path);
  }
  return value;
}

function listOf(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new Fault('SHAPE', path);
  }
  return value;
}

const at = (path: string, part: string | number): string =>
  path === '' ? String(part) : `${path}.${part}`;

/** Whether an address may be the target of a link: the contract's own rule. */
export const isAllowedLink = isRichTextLink;

/**
 * The most runs of text a policy may hold. A run is a stretch of words with
 * one formatting, so without this bound a text within its length could still
 * be cut into as many parts as it has letters, each carrying its own marks.
 */
export const SITE_POLICY_MAX_RUNS = 4_000;

/**
 * Counts what a document holds as it is read, against its bounds. A block is
 * anything that stands on a line of its own: a top-level block, a list item,
 * and each paragraph of an item after its first. A character is one of the
 * words or of a link's address, so that nothing sent is left uncounted.
 */
interface Tally {
  blocks: number;
  characters: number;
  runs: number;
}

/** Adds to the tally, and refuses at the place given once a bound is passed. */
function counted(tally: Tally, path: string, more: Partial<Tally>): void {
  tally.blocks += more.blocks ?? 0;
  tally.characters += more.characters ?? 0;
  tally.runs += more.runs ?? 0;
  if (
    tally.blocks > SITE_POLICY_MAX_BLOCKS ||
    tally.characters > SITE_POLICY_MAX_CHARACTERS ||
    tally.runs > SITE_POLICY_MAX_RUNS
  ) {
    throw new Fault('TOO_LONG', path);
  }
}

/** The length of the address a mark links to; nothing for a mark that is not a link. */
const addressLength = (mark: unknown): number => {
  const attrs = isRecord(mark) ? mark['attrs'] : undefined;
  const href = isRecord(attrs) ? attrs['href'] : undefined;
  return typeof href === 'string' ? href.length : 0;
};

/** The kinds of mark there are: bold, italic and link. */
const MARK_KINDS = 3;

function markOf(value: unknown, path: string): RichTextMark {
  const type = isRecord(value) ? value['type'] : undefined;
  if (type === 'bold' || type === 'italic') {
    recordOf(value, path, ['type']);
    return { type };
  }
  if (type === 'link') {
    const mark = recordOf(value, path, ['type', 'attrs']);
    const attrs = recordOf(mark['attrs'], at(path, 'attrs'), ['href']);
    if (!isAllowedLink(attrs['href'])) {
      throw new Fault('LINK', at(path, 'attrs.href'));
    }
    return { type, attrs: { href: attrs['href'] } };
  }
  throw new Fault('SHAPE', path);
}

function runOf(value: unknown, path: string, tally: Tally): RichTextRun {
  const run = recordOf(value, path, ['type', 'text', 'marks']);
  const text = run['text'];
  if (run['type'] !== 'text' || typeof text !== 'string' || text === '') {
    throw new Fault('SHAPE', path);
  }
  if (run['marks'] === undefined) {
    counted(tally, path, { runs: 1, characters: text.length });
    return { type: 'text', text };
  }
  const given = listOf(run['marks'], at(path, 'marks'));
  // No kind of mark may stand twice, so more marks than there are kinds is a
  // fault of shape; said before the addresses are counted, which bounds the count.
  if (given.length > MARK_KINDS) {
    throw new Fault('SHAPE', at(path, 'marks'));
  }
  counted(tally, path, {
    runs: 1,
    characters:
      text.length +
      given.reduce<number>((sum, mark) => sum + addressLength(mark), 0),
  });
  const marks = given.map((mark, index) =>
    markOf(mark, at(at(path, 'marks'), index)),
  );
  // A kind of mark stands on a run once: two links on the same words say nothing.
  if (new Set(marks.map(({ type }) => type)).size !== marks.length) {
    throw new Fault('SHAPE', at(path, 'marks'));
  }
  return marks.length === 0
    ? { type: 'text', text }
    : { type: 'text', text, marks };
}

function runsOf(
  value: unknown,
  path: string,
  tally: Tally,
): readonly RichTextRun[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  const runs = listOf(value, path).map((run, index) =>
    runOf(run, at(path, index), tally),
  );
  return runs.length === 0 ? undefined : runs;
}

function paragraphOf(
  value: unknown,
  path: string,
  tally: Tally,
): RichTextParagraph {
  const paragraph = recordOf(value, path, ['type', 'content']);
  if (paragraph['type'] !== 'paragraph') {
    throw new Fault('SHAPE', path);
  }
  const content = runsOf(paragraph['content'], at(path, 'content'), tally);
  return content ? { type: 'paragraph', content } : { type: 'paragraph' };
}

function itemOf(value: unknown, path: string, tally: Tally): RichTextListItem {
  const item = recordOf(value, path, ['type', 'content']);
  const content = listOf(item['content'], at(path, 'content'));
  if (item['type'] !== 'listItem' || content.length === 0) {
    throw new Fault('SHAPE', path);
  }
  return {
    type: 'listItem',
    content: content.map((paragraph, index) => {
      const place = at(at(path, 'content'), index);
      // The first paragraph is the item itself, counted with it.
      counted(tally, place, { blocks: index === 0 ? 0 : 1 });
      return paragraphOf(paragraph, place, tally);
    }),
  };
}

function blockOf(value: unknown, path: string, tally: Tally): RichTextBlock {
  counted(tally, path, { blocks: 1 });
  const type = isRecord(value) ? value['type'] : undefined;
  if (type === 'paragraph') {
    return paragraphOf(value, path, tally);
  }
  if (type === 'heading') {
    const heading = recordOf(value, path, ['type', 'attrs', 'content']);
    const attrs = recordOf(heading['attrs'], at(path, 'attrs'), ['level']);
    const level = RICH_TEXT_HEADING_LEVELS.find(
      (each) => each === attrs['level'],
    );
    if (level === undefined) {
      throw new Fault('SHAPE', at(path, 'attrs.level'));
    }
    const content = runsOf(heading['content'], at(path, 'content'), tally);
    return content
      ? { type, attrs: { level }, content }
      : { type, attrs: { level } };
  }
  if (type === 'bulletList' || type === 'orderedList') {
    const list = recordOf(value, path, ['type', 'content']);
    const items = listOf(list['content'], at(path, 'content'));
    if (items.length === 0) {
      throw new Fault('SHAPE', at(path, 'content'));
    }
    return {
      type,
      content: items.map((item, index) => {
        counted(tally, at(at(path, 'content'), index), { blocks: 1 });
        return itemOf(item, at(at(path, 'content'), index), tally);
      }),
    };
  }
  throw new Fault('SHAPE', path);
}

/**
 * Reads anything as formatted text. Accepted, it is a copy made of the
 * closed set of parts alone; refused, the first fault is named.
 */
export function checkRichText(value: unknown): RichTextCheck {
  try {
    const document = recordOf(value, '', ['type', 'content']);
    if (document['type'] !== 'doc') {
      throw new Fault('SHAPE', 'type');
    }
    const tally: Tally = { blocks: 0, characters: 0, runs: 0 };
    const content = listOf(document['content'], 'content').map((block, index) =>
      blockOf(block, at('content', index), tally),
    );
    return { ok: true, document: { type: 'doc', content } };
  } catch (fault) {
    if (fault instanceof Fault) {
      return { ok: false, reason: fault.reason, path: fault.path };
    }
    throw fault;
  }
}

const textOfRuns = (runs: readonly RichTextRun[] | undefined): string =>
  (runs ?? []).map(({ text }) => text).join('');

/** Whether a block is a list of either kind. */
export const isList = (block: RichTextBlock): block is RichTextList =>
  block.type === 'bulletList' || block.type === 'orderedList';

/** The words of a document without their formatting, one block to a line. */
export function plainTextOf(document: RichTextDocument): string {
  return document.content
    .flatMap((block) =>
      isList(block)
        ? block.content.flatMap((item) =>
            item.content.map((paragraph) => textOfRuns(paragraph.content)),
          )
        : [textOfRuns(block.content)],
    )
    .join('\n');
}

/** Whether a document says nothing: no block, or blocks holding only white space. */
export function isEmptyRichText(document: RichTextDocument): boolean {
  return plainTextOf(document).trim() === '';
}

/** Whether two checked documents are the same, part for part. */
export function sameRichText(
  a: RichTextDocument,
  b: RichTextDocument,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
