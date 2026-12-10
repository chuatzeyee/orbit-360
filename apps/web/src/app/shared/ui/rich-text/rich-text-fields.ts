import type {
  RichTextBlock,
  RichTextDocument,
  RichTextParagraph,
  RichTextRun,
} from '@orbit360/contract';

/**
 * A field standing in a line of formatted text: a fact that is filled in
 * later. On the editing surface it is a chip that cannot be typed into; in a
 * run of text it is its name between two characters no keyboard types. Only
 * an editor that offers fields ever writes one. The two functions at the
 * foot turn text that holds fields that way into a document with a part for
 * each field, and back.
 */
export const FIELD_OPEN = '';
export const FIELD_CLOSE = '';
export const FIELD_ATTRIBUTE = 'data-field';
const FIELD_IN_TEXT = /([A-Z_]+)/g;
const STRAY = /[]/g;

/** A field as it stands inside a run of text. */
export const fieldInText = (name: string): string =>
  FIELD_OPEN + name + FIELD_CLOSE;

/** What a field is called on its chip. */
export type FieldLabel = (name: string) => string;

/** The chip that stands for a field on the surface. */
export function fieldChip(
  document: Document,
  name: string,
  label: string,
): HTMLElement {
  const chip = document.createElement('span');
  chip.setAttribute(FIELD_ATTRIBUTE, name);
  chip.setAttribute('contenteditable', 'false');
  chip.className = 'field-chip';
  chip.textContent = label;
  return chip;
}

/** The words of a run as nodes: text, with a chip wherever a field stands in it. */
export function nodesOf(
  document: Document,
  text: string,
  labelOf: FieldLabel | undefined,
): readonly Node[] {
  if (!labelOf || !text.includes(FIELD_OPEN)) {
    return [document.createTextNode(text)];
  }
  const nodes: Node[] = [];
  let from = 0;
  for (const found of text.matchAll(FIELD_IN_TEXT)) {
    if (found.index > from) {
      nodes.push(document.createTextNode(text.slice(from, found.index)));
    }
    nodes.push(fieldChip(document, found[1], labelOf(found[1])));
    from = found.index + found[0].length;
  }
  if (from < text.length) {
    nodes.push(document.createTextNode(text.slice(from)));
  }
  return nodes;
}

/** A field as a part of its own in a line. */
export interface FieldPart<Name extends string = string> {
  readonly type: 'field';
  readonly attrs: { readonly name: Name };
}
type Inline<Name extends string> = RichTextRun | FieldPart<Name>;

interface Line<Name extends string> {
  readonly content?: readonly Inline<Name>[];
}

function partsOfRun<Name extends string>(
  run: RichTextRun,
  isField: (name: string) => name is Name,
): readonly Inline<Name>[] {
  if (!run.text.includes(FIELD_OPEN) && !run.text.includes(FIELD_CLOSE)) {
    return [run];
  }
  const parts: Inline<Name>[] = [];
  const words = (text: string): void => {
    const clean = text.replace(STRAY, '');
    if (clean !== '') parts.push({ ...run, text: clean });
  };
  let from = 0;
  for (const found of run.text.matchAll(FIELD_IN_TEXT)) {
    words(run.text.slice(from, found.index));
    const name = found[1];
    if (isField(name)) parts.push({ type: 'field', attrs: { name } });
    from = found.index + found[0].length;
  }
  words(run.text.slice(from));
  return parts;
}

/** A line's own settings, without what it holds. */
const withoutContent = (line: object): object =>
  Object.fromEntries(Object.entries(line).filter(([key]) => key !== 'content'));

function lineWithParts<T extends Line<never>, Name extends string>(
  line: T,
  isField: (name: string) => name is Name,
): unknown {
  const content = (line.content ?? []).flatMap((run) =>
    partsOfRun(run as RichTextRun, isField),
  );
  const rest = withoutContent(line);
  return content.length > 0 ? { ...rest, content } : rest;
}

/**
 * A document as the editor gives it out, with every field in its text made a
 * part of its own. A name that is not a field's is dropped, never printed.
 */
export function withFieldParts<Name extends string, Doc>(
  document: RichTextDocument,
  isField: (name: string) => name is Name,
): Doc {
  const content = document.content.map((block) => {
    if (block.type === 'bulletList' || block.type === 'orderedList') {
      return {
        ...block,
        content: block.content.map((item) => ({
          ...item,
          content: item.content.map((paragraph) =>
            lineWithParts(paragraph, isField),
          ),
        })),
      };
    }
    return lineWithParts(block, isField);
  });
  return { type: 'doc', content } as Doc;
}

function lineWithText(line: Line<string>): RichTextParagraph {
  const runs: RichTextRun[] = [];
  for (const part of line.content ?? []) {
    const run: RichTextRun =
      part.type === 'field'
        ? { type: 'text', text: fieldInText(part.attrs.name) }
        : part;
    const last = runs.at(-1);
    // A field takes no mark: it joins plain words beside it, so the surface reads them back as one run.
    if (
      last &&
      (last.marks ?? []).length === 0 &&
      (run.marks ?? []).length === 0
    ) {
      runs[runs.length - 1] = { type: 'text', text: last.text + run.text };
    } else {
      runs.push(run);
    }
  }
  const rest = withoutContent(line);
  return (runs.length > 0 ? { ...rest, content: runs } : rest) as RichTextParagraph;
}

/** A document with fields as parts, as the editor takes it: each field as its name inside the text. */
export function withFieldText(document: {
  readonly type: 'doc';
  readonly content: readonly unknown[];
}): RichTextDocument {
  const content = (document.content as readonly RichTextBlock[]).map(
    (block) => {
      if (block.type === 'bulletList' || block.type === 'orderedList') {
        return {
          ...block,
          content: block.content.map((item) => ({
            ...item,
            content: item.content.map((paragraph) => lineWithText(paragraph)),
          })),
        };
      }
      return lineWithText(block) as RichTextBlock;
    },
  );
  return { type: 'doc', content };
}
