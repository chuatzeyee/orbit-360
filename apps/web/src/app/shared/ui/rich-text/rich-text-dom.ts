import {
  isRichTextLink,
  type RichTextBlock,
  type RichTextDocument,
  type RichTextListItem,
  type RichTextMark,
  type RichTextParagraph,
  type RichTextRun,
} from '@orbit360/contract';
import {
  FIELD_ATTRIBUTE,
  type FieldLabel,
  fieldInText,
  nodesOf,
} from './rich-text-fields';

/**
 * Formatted text and the editing surface, in both directions. Reading takes
 * from the surface only what formatted text can hold: an element it does not
 * know contributes its words and nothing else, and a link whose address is
 * not allowed becomes plain words. Writing builds elements and text nodes one
 * by one, so no part of a document is ever read by the browser as markup.
 */

/** The marks in force at one place of the surface. */
interface Marks {
  readonly bold: boolean;
  readonly italic: boolean;
  readonly href: string | null;
}

const NO_MARKS: Marks = { bold: false, italic: false, href: null };

const BLOCK_TAGS = new Set([
  'P',
  'DIV',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'SECTION',
  'ARTICLE',
  'PRE',
]);

/** Elements whose words are no part of the text. */
const SKIPPED_TAGS = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT']);

const isElement = (node: Node): node is HTMLElement => node.nodeType === 1;
const isText = (node: Node): boolean => node.nodeType === 3;

function marksWithin(element: HTMLElement, outer: Marks): Marks {
  const tag = element.tagName;
  const weight = element.style?.fontWeight ?? '';
  const href = tag === 'A' ? element.getAttribute('href') : null;
  return {
    bold:
      outer.bold ||
      tag === 'B' ||
      tag === 'STRONG' ||
      weight === 'bold' ||
      Number(weight) >= 600,
    italic:
      outer.italic ||
      tag === 'I' ||
      tag === 'EM' ||
      element.style?.fontStyle === 'italic',
    href: isRichTextLink(href) ? href : outer.href,
  };
}

function marksOf(marks: Marks): RichTextMark[] {
  return [
    ...(marks.bold ? [{ type: 'bold' } as const] : []),
    ...(marks.italic ? [{ type: 'italic' } as const] : []),
    ...(marks.href === null
      ? []
      : [{ type: 'link', attrs: { href: marks.href } } as const]),
  ];
}

const sameMarks = (a: RichTextRun, b: RichTextRun): boolean =>
  JSON.stringify(a.marks ?? []) === JSON.stringify(b.marks ?? []);

/** Adds words to a line, joined to the run before them where the marks are the same. */
function addWords(runs: RichTextRun[], text: string, marks: Marks): void {
  // A non-breaking space is how the surface keeps a space at the end of a line: it is a space.
  const words = text.replace(/[\u00a0\r\n\t]/g, ' ');
  if (words === '') {
    return;
  }
  const listed = marksOf(marks);
  const run: RichTextRun =
    listed.length === 0
      ? { type: 'text', text: words }
      : { type: 'text', text: words, marks: listed };
  const last = runs.at(-1);
  if (last && sameMarks(last, run)) {
    runs[runs.length - 1] = { ...last, text: last.text + words };
  } else {
    runs.push(run);
  }
}

/** The words directly inside an element, as runs: blocks inside it are left to the caller. */
function inlineRuns(
  node: Node,
  marks: Marks,
  runs: RichTextRun[],
  blocks?: HTMLElement[],
): void {
  for (const child of Array.from(node.childNodes)) {
    if (isText(child)) {
      addWords(runs, child.textContent ?? '', marks);
    } else if (isElement(child) && !SKIPPED_TAGS.has(child.tagName)) {
      const field = child.getAttribute(FIELD_ATTRIBUTE);
      if (field !== null && /^[A-Z_]+$/.test(field)) {
        addWords(runs, fieldInText(field), NO_MARKS);
        continue;
      }
      if (child.tagName === 'BR') {
        // A line break inside a line is a space; alone in a block it is nothing.
        if (runs.length > 0 && child.nextSibling) {
          addWords(runs, ' ', marks);
        }
      } else if (blocks && BLOCK_TAGS.has(child.tagName)) {
        blocks.push(child);
      } else {
        inlineRuns(child, marksWithin(child, marks), runs, blocks);
      }
    }
  }
}

/** Runs with the white space at both ends of the line removed, and no empty run. */
function tidy(runs: RichTextRun[]): RichTextRun[] {
  const kept = runs.map((run) => ({ ...run }));
  if (kept.length > 0) {
    kept[0].text = kept[0].text.replace(/^\s+/, '');
    kept[kept.length - 1].text = kept[kept.length - 1].text.replace(/\s+$/, '');
  }
  return kept.filter((run) => run.text !== '');
}

function paragraphOf(runs: RichTextRun[]): RichTextParagraph {
  const content = tidy(runs);
  return content.length > 0
    ? { type: 'paragraph', content }
    : { type: 'paragraph' };
}

/** One list entry: its own words as one paragraph. A list inside it gives its entries to the same list. */
function itemsOf(list: HTMLElement): RichTextListItem[] {
  const items: RichTextListItem[] = [];
  for (const child of Array.from(list.children)) {
    if (!isElement(child)) {
      continue;
    }
    if (child.tagName === 'UL' || child.tagName === 'OL') {
      items.push(...itemsOf(child));
      continue;
    }
    const runs: RichTextRun[] = [];
    const inner: HTMLElement[] = [];
    inlineRuns(child, NO_MARKS, runs, inner);
    const paragraphs: RichTextParagraph[] = [];
    if (tidy(runs).length > 0 || inner.length === 0) {
      paragraphs.push(paragraphOf(runs));
    }
    const nested: RichTextListItem[] = [];
    for (const block of inner) {
      if (block.tagName === 'UL' || block.tagName === 'OL') {
        nested.push(...itemsOf(block));
      } else {
        const words: RichTextRun[] = [];
        inlineRuns(block, NO_MARKS, words);
        paragraphs.push(paragraphOf(words));
      }
    }
    items.push({
      type: 'listItem',
      content: paragraphs.length > 0 ? paragraphs : [{ type: 'paragraph' }],
    });
    items.push(...nested);
  }
  return items;
}

function blocksOf(root: Node, blocks: RichTextBlock[]): void {
  let loose: RichTextRun[] = [];
  const flush = (): void => {
    if (tidy(loose).length > 0) {
      blocks.push(paragraphOf(loose));
    }
    loose = [];
  };
  for (const child of Array.from(root.childNodes)) {
    if (isText(child)) {
      addWords(loose, child.textContent ?? '', NO_MARKS);
      continue;
    }
    if (!isElement(child) || SKIPPED_TAGS.has(child.tagName)) {
      continue;
    }
    const tag = child.tagName;
    if (!BLOCK_TAGS.has(tag)) {
      if (tag === 'BR') {
        flush();
      } else {
        inlineRuns(child, marksWithin(child, NO_MARKS), loose);
      }
      continue;
    }
    flush();
    if (tag === 'UL' || tag === 'OL') {
      const content = itemsOf(child);
      if (content.length > 0) {
        blocks.push({
          type: tag === 'OL' ? 'orderedList' : 'bulletList',
          content,
        });
      }
    } else if (/^H[1-6]$/.test(tag)) {
      const runs: RichTextRun[] = [];
      // A heading is bold by its nature: the mark would say it twice.
      inlineRuns(child, NO_MARKS, runs);
      const content: RichTextRun[] = [];
      for (const run of tidy(runs)) {
        const marks = (run.marks ?? []).filter((mark) => mark.type !== 'bold');
        const plain: RichTextRun =
          marks.length > 0
            ? { type: 'text', text: run.text, marks }
            : { type: 'text', text: run.text };
        const last = content.at(-1);
        if (last && sameMarks(last, plain)) {
          content[content.length - 1] = {
            ...last,
            text: last.text + plain.text,
          };
        } else {
          content.push(plain);
        }
      }
      const level = tag === 'H1' || tag === 'H2' ? 2 : 3;
      blocks.push(
        content.length > 0
          ? { type: 'heading', attrs: { level }, content }
          : { type: 'heading', attrs: { level } },
      );
    } else {
      // A paragraph, or a container: its own words first, then the blocks inside it.
      const runs: RichTextRun[] = [];
      const inner: HTMLElement[] = [];
      inlineRuns(child, NO_MARKS, runs, inner);
      if (inner.length === 0) {
        blocks.push(paragraphOf(runs));
      } else {
        if (tidy(runs).length > 0) {
          blocks.push(paragraphOf(runs));
        }
        const holder = { childNodes: inner } as unknown as Node;
        blocksOf(holder, blocks);
      }
    }
  }
  flush();
}

/** What the editing surface holds, as formatted text. Empty blocks at its end are not kept. */
export function documentOfSurface(surface: Node): RichTextDocument {
  const content: RichTextBlock[] = [];
  blocksOf(surface, content);
  while (content.length > 0) {
    const last = content[content.length - 1];
    if (last.type === 'bulletList' || last.type === 'orderedList') {
      break;
    }
    if ((last.content ?? []).length > 0) {
      break;
    }
    content.pop();
  }
  return { type: 'doc', content };
}

function wordsInto(
  parent: HTMLElement,
  runs: readonly RichTextRun[] | undefined,
  labelOf?: FieldLabel,
): void {
  const document = parent.ownerDocument;
  if (!runs || runs.length === 0) {
    // An empty block needs a line break to have a height the caret can stand in.
    parent.appendChild(document.createElement('br'));
    return;
  }
  for (const run of runs) {
    const parts = nodesOf(document, run.text, labelOf);
    let node: Node = parts[0];
    if (parts.length > 1) {
      const fragment = document.createDocumentFragment();
      parts.forEach((part) => fragment.appendChild(part));
      node = fragment;
    }
    for (const mark of run.marks ?? []) {
      let wrapper: HTMLElement | null = null;
      if (mark.type === 'bold') {
        wrapper = document.createElement('strong');
      } else if (mark.type === 'italic') {
        wrapper = document.createElement('em');
      } else if (isRichTextLink(mark.attrs.href)) {
        wrapper = document.createElement('a');
        wrapper.setAttribute('href', mark.attrs.href);
        wrapper.setAttribute('rel', 'noopener noreferrer');
      }
      if (wrapper) {
        wrapper.appendChild(node);
        node = wrapper;
      }
    }
    parent.appendChild(node);
  }
}

/** Puts formatted text on the editing surface in place of whatever it held. */
export function writeToSurface(
  surface: HTMLElement,
  value: RichTextDocument,
  labelOf?: FieldLabel,
): void {
  const document = surface.ownerDocument;
  surface.replaceChildren();
  for (const block of value.content) {
    if (block.type === 'bulletList' || block.type === 'orderedList') {
      const list = document.createElement(
        block.type === 'orderedList' ? 'ol' : 'ul',
      );
      for (const item of block.content) {
        const entry = document.createElement('li');
        item.content.forEach((paragraph, index) => {
          if (index > 0) {
            entry.appendChild(document.createElement('br'));
          }
          wordsInto(entry, paragraph.content, labelOf);
        });
        list.appendChild(entry);
      }
      surface.appendChild(list);
    } else {
      const element = document.createElement(
        block.type === 'heading' ? `h${block.attrs.level}` : 'p',
      );
      wordsInto(element, block.content, labelOf);
      surface.appendChild(element);
    }
  }
}
