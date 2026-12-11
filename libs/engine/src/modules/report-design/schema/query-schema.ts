import {
  CALCULATIONS,
  DESIGN_LIMITS,
  QUERY_FORMATS,
  QUERY_ONLYS,
  QUERY_SORT_BYS,
  QUERY_SORT_DIRECTIONS,
  RATER_GROUP_TYPES,
  type DesignQuery,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { key } from './parts';

/**
 * The shape of a query. Which of its choices go together is the rule table
 * (check/query-rules.ts), applied after the shape.
 */

const L = DESIGN_LIMITS;

const groups = z
  .array(z.enum(RATER_GROUP_TYPES))
  .min(1)
  .max(RATER_GROUP_TYPES.length)
  .refine((list) => new Set(list).size === list.length, {
    message: 'a group named twice',
  })
  .nullable();

export const calculation = z.enum(CALCULATIONS);

const rows = z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('OVERALL') }),
  z.strictObject({
    source: z.literal('SECTIONS'),
    keys: z.array(key).min(1).max(L.queryItems).nullable(),
  }),
  z.strictObject({
    source: z.literal('QUESTIONS'),
    of: z.union([
      z.literal(['ALL', 'SUBJECT']),
      z.strictObject({ section: key }),
    ]),
  }),
  z.strictObject({ source: z.literal('RATER_GROUPS'), groups }),
  z.strictObject({
    source: z.literal('ITEMS'),
    items: z
      .array(z.strictObject({ kind: z.literal(['SECTION', 'QUESTION']), key }))
      .min(1)
      .max(L.queryItems),
  }),
  z.strictObject({ source: z.literal('SCALE_VALUES') }),
  z.strictObject({ source: z.literal('SUBJECT') }),
]);

const series = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('NONE') }),
  z.strictObject({ kind: z.literal('ALL_OTHERS') }),
  z.strictObject({ kind: z.literal('SELF_AND_OTHERS') }),
  z.strictObject({ kind: z.literal('RATER_GROUPS'), groups }),
]);

const pick = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('ALL') }),
  z.strictObject({
    kind: z.literal(['TOP', 'BOTTOM']),
    n: z.int().min(1).max(L.pickMax),
    by: calculation,
  }),
]);

export const querySchema: z.ZodType<DesignQuery> = z.strictObject({
  rows,
  series,
  calculation,
  pick,
  only: z.enum(QUERY_ONLYS),
  sort: z.strictObject({
    by: z.enum(QUERY_SORT_BYS),
    direction: z.enum(QUERY_SORT_DIRECTIONS),
  }),
  limit: z.int().min(1).max(L.queryLimitMax).nullable(),
  format: z.strictObject({
    decimals: z.literal([0, 1, 2]).nullable(),
    as: z.enum(QUERY_FORMATS),
  }),
});

export const raterGroups = groups;
