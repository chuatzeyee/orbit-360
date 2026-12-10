import type { DesignBlock, DesignPage } from '@orbit360/contract';
import { BLOCK_KINDS, REPEATS } from '../words';
import { placeWords } from './grid-moves';

const MOST = 40;

/** The words of formatted text, in order, fields left out. */
function wordsOf(value: unknown): string {
  if (typeof value !== 'object' || value === null) return '';
  const node = value as { text?: unknown; content?: unknown };
  if (typeof node.text === 'string') return node.text;
  return Array.isArray(node.content)
    ? node.content.map(wordsOf).filter(Boolean).join(' ')
    : '';
}

/** What a block says of itself, for its name: a heading's words, a label, the start of a text; empty for the rest. */
export function titleOf(block: DesignBlock): string {
  const text =
    block.kind === 'HEADING'
      ? block.text
      : block.kind === 'BIG_NUMBER'
        ? block.label
        : block.kind === 'RICH_TEXT'
          ? wordsOf(block.doc)
          : '';
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > MOST ? `${clean.slice(0, MOST).trimEnd()}…` : clean;
}

/** A block as it is named to assistive technology: "Table, columns 7 to 12", "Heading, Overall, columns 1 to 12". */
export function nameOf(block: DesignBlock): string {
  return [BLOCK_KINDS[block.kind], titleOf(block), placeWords(block)]
    .filter((part) => part !== '')
    .join(', ');
}

/** A page as it is named in the builder: a repeating page by what it repeats for, in place of the field that stands for it. */
export function pageNameOf(page: DesignPage): string {
  const subject = page.repeat ? REPEATS[page.repeat.over] : '';
  return page.name.replace(/\{SUBJECT(_TEXT)?\}/g, subject).trim() || subject;
}
