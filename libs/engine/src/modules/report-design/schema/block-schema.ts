import {
  ANONYMITY_VARIANTS,
  BLOCK_STANDS,
  DESIGN_LIMITS,
  DESIGN_MERGE_FIELDS,
  FIGURE_TYPES,
  HEADING_LEVELS,
  HEADING_SIZES,
  KEY_VARIANTS,
  MARK_VARIANTS,
  PAGE_NUMBER_FORMATS,
  REPEAT_OVERS,
  SEPARATOR_STYLES,
  SPACER_SIZES,
  TABLE_STYLES,
  WHO_RESPONDED_STYLES,
  isId,
  type DesignBlock,
  type QuestionId,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { key, oneLine, slug } from './parts';
import { calculation, querySchema, raterGroups } from './query-schema';
import { mergeText, richTextSchema } from './text-schema';
import { blockMotionSchema } from './theme-schema';

/**
 * The shape of every kind of block a design may store, strict at every
 * depth. There is no `STATEMENT` here: only the resolver writes one. No
 * block has a field for how a withheld result is drawn, for a rater's name
 * or for pooling comments, so a key of that kind is refused as unknown.
 */

const L = DESIGN_LIMITS;

const perPage = z.int().min(L.perPageMin).max(L.perPageMax).nullable();

/** What every block has: its id, its place on the grid, its entrance, its carry and its repeat; and, where the design says, where it stands up and down. */
const base = {
  id: slug,
  col: z.int().min(1).max(L.columns),
  span: z.int().min(1).max(L.columns),
  motion: blockMotionSchema,
  carry: z.strictObject({ key: slug, bySubject: z.boolean() }).nullable(),
  repeat: z.enum(REPEAT_OVERS).nullable(),
  stand: z.enum(BLOCK_STANDS).optional(),
};

const questionIds = z
  .array(
    z.custom<QuestionId>((value) => isId(value), {
      message: 'not an identifier',
    }),
  )
  .min(1)
  .max(L.queryItems);

export const blockSchema: z.ZodType<DesignBlock> = z
  .discriminatedUnion('kind', [
    z.strictObject({
      ...base,
      kind: z.literal('HEADING'),
      text: mergeText(1, L.headingLength),
      level: z.enum(HEADING_LEVELS),
      size: z.enum(HEADING_SIZES),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('RICH_TEXT'),
      doc: richTextSchema,
    }),
    z.strictObject({
      ...base,
      kind: z.literal('TABLE'),
      query: querySchema,
      extraColumns: z.array(calculation),
      style: z.enum(TABLE_STYLES),
      headers: z.boolean(),
      bandSchemeKey: key.nullable(),
      perPage,
    }),
    z.strictObject({
      ...base,
      kind: z.literal('FIGURE'),
      query: querySchema,
      type: z.enum(FIGURE_TYPES),
      bandSchemeKey: key.nullable(),
      perPage,
    }),
    z.strictObject({
      ...base,
      kind: z.literal('BIG_NUMBER'),
      query: querySchema,
      label: oneLine(0, L.labelLength),
      countUp: z.boolean(),
      basisSentences: z.boolean(),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('SEPARATOR'),
      style: z.enum(SEPARATOR_STYLES),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('SPACER'),
      size: z.enum(SPACER_SIZES),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('COMMENTS'),
      questions: z.union([z.literal(['ALL', 'SUBJECT']), questionIds]),
      groups: raterGroups,
      perPage,
    }),
    z.strictObject({
      ...base,
      kind: z.literal('WHO_RESPONDED'),
      style: z.enum(WHO_RESPONDED_STYLES),
      commentCounts: z.boolean(),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('ANONYMITY'),
      variant: z.enum(ANONYMITY_VARIANTS),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('PAGE_NUMBER'),
      format: z.enum(PAGE_NUMBER_FORMATS),
    }),
    z.strictObject({ ...base, kind: z.literal('COPYRIGHT') }),
    z.strictObject({
      ...base,
      kind: z.literal('FACTS'),
      facts: z
        .array(
          z.strictObject({
            label: oneLine(1, L.labelLength),
            field: z.enum(DESIGN_MERGE_FIELDS),
          }),
        )
        .min(1)
        .max(L.facts),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('KEY'),
      variant: z.enum(KEY_VARIANTS),
      bandSchemeKey: key.nullable(),
    }),
    z.strictObject({
      ...base,
      kind: z.literal('MARK'),
      variant: z.enum(MARK_VARIANTS),
      lines: z.array(mergeText(1, L.headingLength)).max(L.markLines),
    }),
  ])
  .check((ctx) => {
    const { col, span } = ctx.value;
    if (col + span - 1 > L.columns) {
      ctx.issues.push({
        code: 'custom',
        input: span,
        path: ['span'],
        message: 'past the last column',
      });
    }
  });
