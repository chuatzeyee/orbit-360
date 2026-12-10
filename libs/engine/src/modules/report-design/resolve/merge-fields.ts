import {
  isDesignMergeField,
  type DesignMergeField,
  type MergeText,
  type ReportRichText,
  type ReportRichTextInline,
  type RichTextBlock,
  type RichTextDocument,
  type RichTextRun,
} from '@orbit360/contract';
import { responsesShown } from '../calc/calculations';
import { isShown, type Worked } from '../calc/format';
import type { ReleasedReport } from '../calc/released-types';
import type { Subject } from '../calc/rows';
import { RESOLVE_WORDS } from './words';

/**
 * The fields of a design's text as the text they stand for. A fact of the
 * head is printed as it is. A field with a count is read through the same
 * released values as every figure: where the count is withheld it prints
 * the fixed words, never a number.
 */

/** What a field is resolved with: the released report, and the subject of the repeat it is under. */
export interface FieldContext {
  readonly released: ReleasedReport;
  readonly subject: Subject | null;
  /** The repeat the text is under, where its subject is absent: the one page that says so. */
  readonly noSubjectOf: Subject['over'] | null;
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

/** The product's one clock is eight hours ahead of UTC, with no daylight saving. */
const PRODUCT_OFFSET_MS = 8 * 60 * 60 * 1000;

/** `26 Jun 2026`: the calendar date, in product time, of an ISO 8601 moment; empty where it is not one. */
export function dateWords(moment: string): string {
  const at = Date.parse(moment);
  if (Number.isNaN(at)) return '';
  const date = new Date(at + PRODUCT_OFFSET_MS);
  return [
    date.getUTCDate(),
    MONTHS[date.getUTCMonth()],
    date.getUTCFullYear(),
  ].join(String.fromCharCode(0xa0));
}

/** A count as a field prints it: the number, or the fixed words for a marker. */
const countWords = (worked: Worked): string =>
  isShown(worked)
    ? worked.text
    : worked.outcome === 'WITHHELD'
      ? RESOLVE_WORDS.notShown
      : RESOLVE_WORDS.none;

/** The name of what a repeat is at: a section's, a question's title, a rater group's. */
export function subjectName(context: FieldContext): string {
  const { released, subject, noSubjectOf } = context;
  if (subject === null) {
    return noSubjectOf === null ? '' : RESOLVE_WORDS.noSubject[noSubjectOf];
  }
  switch (subject.over) {
    case 'SECTION':
      return (
        released.sections.find(({ key }) => key === subject.key)?.name ??
        subject.key
      );
    case 'QUESTION_WITH_COMMENTS':
      return (
        released.comments.find(({ id }) => id === subject.key)?.title ?? ''
      );
    case 'RATER_GROUP':
      return (
        released.words.name[subject.key as keyof typeof released.words.name] ??
        ''
      );
  }
}

function groupResponses({ released, subject }: FieldContext): string {
  const group =
    subject?.over === 'RATER_GROUP'
      ? released.groups.find(
          ({ raterGroupType }) => raterGroupType === subject.key,
        )
      : undefined;
  if (group === undefined) return '';
  const { state } = group;
  if (state.outcome === 'SHOWN') return String(state.responseCount);
  return state.outcome === 'WITHHELD'
    ? RESOLVE_WORDS.notShown
    : RESOLVE_WORDS.noResponse;
}

/** The released comments the report shows, counted over released cells only. */
function commentsShown(released: ReleasedReport): string {
  return String(
    released.comments.reduce(
      (total, { cells }) =>
        total +
        cells.reduce(
          (sum, { cell }) =>
            cell.outcome === 'RELEASED' ? sum + cell.comments.length : sum,
          0,
        ),
      0,
    ),
  );
}

/** The text one field stands for. Empty where the report has nothing for it. */
export function fieldText(
  name: DesignMergeField,
  context: FieldContext,
): string {
  const { released, subject } = context;
  const { facts } = released;
  switch (name) {
    case 'RATEE_NAME':
      return facts.rateeName;
    case 'JOB_TITLE':
      return facts.jobTitle ?? '';
    case 'DIVISION':
      return facts.division ?? '';
    case 'RUN_NAME':
      return facts.runName;
    case 'CLOSED_ON':
      return dateWords(facts.closedAt);
    case 'REPORT_LINE':
      return facts.reportLine;
    case 'SUBJECT':
      return subjectName(context);
    case 'SUBJECT_TEXT':
      return subject?.over === 'QUESTION_WITH_COMMENTS'
        ? (released.comments.find(({ id }) => id === subject.key)?.text ?? '')
        : '';
    case 'RESPONDENTS_SHOWN':
      return countWords(responsesShown(released.groups));
    case 'GROUP_RESPONSES':
      return groupResponses(context);
    case 'COMMENTS_SHOWN':
      return commentsShown(released);
  }
}

/**
 * A line with its fields in braces replaced by their text. One pass over
 * the line as it is written, each field's text put in as it is: nothing a
 * name holds is read as a pattern, and a brace inside a name is never
 * taken for a field.
 */
export function mergeTextOf(text: MergeText, context: FieldContext): string {
  return text
    .replace(/\{([^{}]*)\}/g, (brace: string, name: string) =>
      isDesignMergeField(name) ? fieldText(name, context) : brace,
    )
    .trim();
}

/** The runs of a line with each field as a run of its text; a field with no text leaves nothing. */
function runsOf(
  inline: readonly ReportRichTextInline[] | undefined,
  context: FieldContext,
): readonly RichTextRun[] {
  return (inline ?? []).flatMap((part): RichTextRun[] => {
    if (part.type === 'text') return [part];
    const text = fieldText(part.attrs.name, context);
    return text === '' ? [] : [{ type: 'text', text }];
  });
}

/** Formatted text with every field replaced by its text: a document of the closed set of parts the site's policies are drawn from. */
export function richTextOf(
  doc: ReportRichText,
  context: FieldContext,
): RichTextDocument {
  return {
    type: 'doc',
    content: doc.content.map((block): RichTextBlock => {
      if (block.type === 'paragraph') {
        return { type: 'paragraph', content: runsOf(block.content, context) };
      }
      if (block.type === 'heading') {
        return {
          type: 'heading',
          attrs: block.attrs,
          content: runsOf(block.content, context),
        };
      }
      return {
        type: block.type,
        content: block.content.map((item) => ({
          type: 'listItem',
          content: item.content.map((paragraph) => ({
            type: 'paragraph',
            content: runsOf(paragraph.content, context),
          })),
        })),
      } as RichTextBlock;
    }),
  };
}
