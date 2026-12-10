/**
 * Orbit wire contract: the formatted text of a report design. The closed set
 * of parts the site's policies are written in (site-settings.ts), with one
 * more inline part: a field, which stands for a fact of the report and is
 * replaced by its text when the design is resolved. Drawn part by part,
 * never as markup.
 */
import type { DesignMergeField } from './enums';
import type { RichTextHeadingLevel, RichTextRun } from './site-settings';

/** A fact of the report standing inside a line of text. */
export interface ReportRichTextField {
  readonly type: 'field';
  readonly attrs: { readonly name: DesignMergeField };
}

export type ReportRichTextInline = RichTextRun | ReportRichTextField;

export interface ReportRichTextParagraph {
  readonly type: 'paragraph';
  readonly content?: readonly ReportRichTextInline[];
}

export interface ReportRichTextHeading {
  readonly type: 'heading';
  readonly attrs: { readonly level: RichTextHeadingLevel };
  readonly content?: readonly ReportRichTextInline[];
}

export interface ReportRichTextListItem {
  readonly type: 'listItem';
  readonly content: readonly ReportRichTextParagraph[];
}

export interface ReportRichTextList {
  readonly type: 'bulletList' | 'orderedList';
  readonly content: readonly ReportRichTextListItem[];
}

export type ReportRichTextBlock =
  | ReportRichTextParagraph
  | ReportRichTextHeading
  | ReportRichTextList;

/** The formatted text of one block of a design. */
export interface ReportRichText {
  readonly type: 'doc';
  readonly content: readonly ReportRichTextBlock[];
}

/**
 * Text on one line with fields written in braces: `{RATEE_NAME}`. Used by a
 * heading and by a page's name. A brace that names no field is a problem,
 * never printed.
 */
export type MergeText = string;

/** The fields written in a merge text, in order, whether or not each is a field's name. */
export function fieldsWrittenIn(text: MergeText): readonly string[] {
  return [...text.matchAll(/\{([^{}]*)\}/g)].map((match) => match[1]);
}
