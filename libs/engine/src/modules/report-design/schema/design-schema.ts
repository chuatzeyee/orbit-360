import {
  DESIGN_LIMITS,
  PAGE_ALIGNS,
  PAGE_SHOW_WHENS,
  PAGE_TRANSITIONS,
  REPEAT_OVERS,
  REPEAT_WHEN_NONES,
  type DesignPage,
  type ReportDesign,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { blockSchema } from './block-schema';
import { oneLine, slug } from './parts';
import { mergeText } from './text-schema';
import {
  motionSchema,
  pageDwell,
  pageFieldSchema,
  themeSchema,
} from './theme-schema';

/**
 * The shape of a design, schema version 2, strict at every depth and held
 * to the contract's `ReportDesign` by the compiler. The data settings are
 * version 1's and are checked by version 1's own schema and gate
 * (check/check-design.ts), so here they are only required to be there.
 */

const L = DESIGN_LIMITS;

const pageSchema: z.ZodType<DesignPage> = z.strictObject({
  id: slug,
  name: mergeText(1, L.pageNameLength),
  chapter: oneLine(0, L.chapterLength),
  field: pageFieldSchema,
  align: z.enum(PAGE_ALIGNS),
  transition: z.enum(PAGE_TRANSITIONS),
  dwellMs: pageDwell,
  auto: z.boolean(),
  showWhen: z.enum(PAGE_SHOW_WHENS),
  repeat: z
    .strictObject({
      over: z.enum(REPEAT_OVERS),
      whenNone: z.enum(REPEAT_WHEN_NONES),
      alternate: z
        .strictObject({
          field: pageFieldSchema,
          transition: z.enum(PAGE_TRANSITIONS),
        })
        .nullable(),
    })
    .nullable(),
  blocks: z.array(blockSchema).max(L.blocksPerPage),
});

/** A design with its data settings yet to be checked. */
export type ShapedDesign = Omit<ReportDesign, 'data'> & {
  readonly data: Readonly<Record<string, unknown>>;
};

export const DESIGN_SCHEMA: z.ZodType<ShapedDesign> = z.strictObject({
  schemaVersion: z.literal(2),
  data: z.record(z.string(), z.unknown()),
  theme: themeSchema,
  motion: motionSchema,
  pages: z.array(pageSchema).min(1).max(L.pages),
});
