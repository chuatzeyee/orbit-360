import {
  BLOCK_ENTRANCES,
  DESIGN_BODY_FACES,
  DESIGN_CORNERS,
  DESIGN_DISPLAY_FACES,
  DESIGN_LINES,
  DESIGN_MOTION_LIMITS,
  DESIGN_TYPE_SCALES,
  MOTION_PACES,
  PAGE_FIELD_ROLES,
  PALETTE_PRESETS,
  type BlockMotion,
  type DesignMotion,
  type DesignTheme,
  type PageField,
  type PaletteSet,
} from '@orbit360/contract';
import '../../../common/zod';
import * as z from 'zod';
import { colour } from './parts';

/**
 * The shape of a design's look and motion: closed choices and bounded
 * numbers only. Whether the colours can be read together is contrast
 * (check/contrast.ts), not shape.
 */

const M = DESIGN_MOTION_LIMITS;

const paletteSet: z.ZodType<PaletteSet> = z.strictObject({
  paper: colour,
  raised: colour,
  tint: colour,
  deep: colour,
  accent: colour,
  text: colour,
  onDeep: colour,
  onAccent: colour,
  markOthers: colour,
  markSelf: colour,
});

export const themeSchema: z.ZodType<DesignTheme> = z.strictObject({
  palette: z.strictObject({
    preset: z.enum(PALETTE_PRESETS),
    custom: z
      .strictObject({ light: paletteSet, dark: paletteSet.nullable() })
      .nullable(),
  }),
  display: z.enum(DESIGN_DISPLAY_FACES),
  body: z.enum(DESIGN_BODY_FACES),
  scale: z.enum(DESIGN_TYPE_SCALES),
  corners: z.enum(DESIGN_CORNERS),
  lines: z.enum(DESIGN_LINES),
});

const dwell = z.int().min(M.dwellMin).max(M.dwellMax);

export const pageDwell = dwell.nullable();

export const motionSchema: z.ZodType<DesignMotion> = z.strictObject({
  pace: z.enum(MOTION_PACES),
  dwellMs: dwell,
});

export const blockMotionSchema: z.ZodType<BlockMotion> = z.strictObject({
  entrance: z.enum(BLOCK_ENTRANCES),
  order: z.int().min(0).max(M.orderMax),
  delayMs: z
    .int()
    .min(0)
    .max(M.delayMax)
    .refine((value) => value % M.delayStep === 0, {
      message: 'not a step of the delay',
    }),
  durationMs: z.int().min(M.durationMin).max(M.durationMax).nullable(),
});

export const pageFieldSchema: z.ZodType<PageField> = z.discriminatedUnion(
  'kind',
  [
    z.strictObject({
      kind: z.literal('ROLE'),
      role: z.enum(PAGE_FIELD_ROLES),
    }),
    z.strictObject({
      kind: z.literal('CUSTOM'),
      background: colour,
      ink: colour,
    }),
  ],
);
