import {
  DESIGN_MERGE_FIELDS,
  RICH_TEXT_HEADING_LEVELS,
  fieldsWrittenIn,
  isDesignMergeField,
  isRichTextLink,
  type ReportRichText,
  type ReportRichTextInline,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { oneLine, readsAsWritten } from './parts';

/**
 * The shape of a design's text: a line with fields in braces, and formatted
 * text of the closed set of parts with a field as one more inline part. A
 * link is http, https or mailto and nothing a browser would run, and it
 * goes to the host it shows; a brace that names no field is refused, never
 * printed.
 */

/** Whether a web address carries a name or a password before its host: what it shows first is then not where it goes. */
const hasCredentials = (href: string): boolean =>
  /^https?:\/\/[^/?#]*@/i.test(href);

/** A link a design may hold: the site's own rule for a link, and no name or password in it. */
export const isDesignLink = (href: unknown): href is string =>
  isRichTextLink(href) && !hasCredentials(href);

/** Text on one line whose every brace names a field. */
export const mergeText = (min: number, max: number) =>
  oneLine(min, max).refine(
    (value) => fieldsWrittenIn(value).every((name) => isDesignMergeField(name)),
    { message: 'not a field' },
  );

const mark = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('bold') }),
  z.strictObject({ type: z.literal('italic') }),
  z.strictObject({
    type: z.literal('link'),
    attrs: z.strictObject({
      href: z
        .string()
        .refine((value) => isDesignLink(value), { message: 'not a link' }),
    }),
  }),
]);

const run = z.strictObject({
  type: z.literal('text'),
  text: z.string().min(1).refine(readsAsWritten, { message: 'not as written' }),
  marks: z.array(mark).max(3).optional(),
});

const field = z.strictObject({
  type: z.literal('field'),
  attrs: z.strictObject({ name: z.enum(DESIGN_MERGE_FIELDS) }),
});

const inline = z.discriminatedUnion('type', [run, field]);

const paragraph = z.strictObject({
  type: z.literal('paragraph'),
  content: z.array(inline).optional(),
});

const heading = z.strictObject({
  type: z.literal('heading'),
  attrs: z.strictObject({ level: z.literal([...RICH_TEXT_HEADING_LEVELS]) }),
  content: z.array(inline).optional(),
});

const listItem = z.strictObject({
  type: z.literal('listItem'),
  content: z.array(paragraph).min(1),
});

const list = z.strictObject({
  type: z.literal(['bulletList', 'orderedList']),
  content: z.array(listItem).min(1),
});

export const richTextSchema: z.ZodType<ReportRichText> = z.strictObject({
  type: z.literal('doc'),
  content: z.array(z.union([paragraph, heading, list])),
});

/** What one formatted text holds, for the limits: its characters and its inline parts. */
export interface TextSize {
  readonly characters: number;
  readonly runs: number;
}

const inlineSize = (
  parts: readonly ReportRichTextInline[] | undefined,
): TextSize => ({
  characters: (parts ?? []).reduce(
    (total, part) =>
      total +
      (part.type === 'text'
        ? part.text.length +
          (part.marks ?? []).reduce(
            (marks, each) =>
              marks + (each.type === 'link' ? each.attrs.href.length : 0),
            0,
          )
        : 0),
    0,
  ),
  runs: (parts ?? []).length,
});

const add = (a: TextSize, b: TextSize): TextSize => ({
  characters: a.characters + b.characters,
  runs: a.runs + b.runs,
});

/** The size of a formatted text: every character of its words and of its links' addresses, and every inline part. */
export function sizeOfRichText(doc: ReportRichText): TextSize {
  return doc.content
    .flatMap((block) =>
      block.type === 'paragraph' || block.type === 'heading'
        ? [inlineSize(block.content)]
        : block.content.flatMap((item) =>
            item.content.map((each) => inlineSize(each.content)),
          ),
    )
    .reduce(add, { characters: 0, runs: 0 });
}
