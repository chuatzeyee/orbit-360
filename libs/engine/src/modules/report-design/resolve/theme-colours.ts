import {
  DESIGN_CONTRAST,
  DESIGN_THEME_VALUES,
  type DesignMotion,
  type DesignTheme,
  type FieldColourScheme,
  type FieldColours,
  type HexColour,
  type PageField,
  type PageFieldRole,
  type PaletteSet,
  type ResolvedField,
  type ResolvedTheme,
} from '@orbit360/contract';
import { contrastOf, mixOf } from '../check/contrast';
import { paletteOf } from '../defaults/theme-presets';

/**
 * A theme as the colours a renderer applies. Every secondary colour (the
 * two quieter inks, the two lines, the panel, the hover) is derived here as
 * plain hexadecimal, and each quieter ink is the quietest of its steps that
 * still passes against its surface, so the renderer never mixes a colour
 * the check did not see.
 */

/** How far towards the surface each quieter ink may go, most first. */
const QUIET_STEPS = [0.32, 0.24, 0.16, 0.08, 0];
const FAINT_STEPS = [0.5, 0.4, 0.3, 0.2, 0.1, 0];

function quieter(
  ink: HexColour,
  background: HexColour,
  steps: readonly number[],
  least: number,
): HexColour {
  const step = steps.find(
    (share) => contrastOf(mixOf(ink, background, share), background) >= least,
  );
  return mixOf(ink, background, step ?? 0);
}

/** Every colour drawn on one surface, from its background, its ink and its two marks. */
export function fieldColoursOf(
  background: HexColour,
  ink: HexColour,
  marks: { readonly others: HexColour; readonly self: HexColour },
): FieldColours {
  return {
    background,
    ink,
    inkQuiet: quieter(ink, background, QUIET_STEPS, DESIGN_CONTRAST.text),
    inkFaint: quieter(ink, background, FAINT_STEPS, DESIGN_CONTRAST.mark),
    line: mixOf(ink, background, 0.86),
    lineStrong: mixOf(ink, background, 0.7),
    panel: mixOf(ink, background, 0.95),
    hover: mixOf(ink, background, 0.9),
    markOthers: marks.others,
    markSelf: marks.self,
  };
}

/**
 * The five surfaces of one half of a palette. On the three light surfaces
 * the marks are the palette's own; on the deep and the accent surface both
 * marks are that surface's ink, where shape alone tells self from others.
 */
export function surfacesOf(
  set: PaletteSet,
): Readonly<Record<PageFieldRole, FieldColours>> {
  const marks = { others: set.markOthers, self: set.markSelf };
  const same = (ink: HexColour) => ({ others: ink, self: ink });
  return {
    PAPER: fieldColoursOf(set.paper, set.text, marks),
    RAISED: fieldColoursOf(set.raised, set.text, marks),
    TINT: fieldColoursOf(set.tint, set.text, marks),
    DEEP: fieldColoursOf(set.deep, set.onDeep, same(set.onDeep)),
    ACCENT: fieldColoursOf(set.accent, set.onAccent, same(set.onAccent)),
  };
}

const ROLES: readonly PageFieldRole[] = [
  'PAPER',
  'RAISED',
  'TINT',
  'DEEP',
  'ACCENT',
];

/** A design's theme and pace as what a renderer applies. */
export function resolvedThemeOf(
  theme: DesignTheme,
  motion: DesignMotion,
): ResolvedTheme {
  const palette = paletteOf(theme);
  const light = palette && surfacesOf(palette.light);
  const dark = palette?.dark ? surfacesOf(palette.dark) : null;
  return {
    preset: theme.palette.preset,
    surfaces:
      light === null
        ? null
        : (Object.fromEntries(
            ROLES.map((role) => [
              role,
              { light: light[role], dark: dark ? dark[role] : null },
            ]),
          ) as Record<PageFieldRole, FieldColourScheme>),
    display: theme.display,
    body: theme.body,
    scale: DESIGN_THEME_VALUES.scale[theme.scale],
    cornerPx: DESIGN_THEME_VALUES.cornerPx[theme.corners],
    linePx: DESIGN_THEME_VALUES.linePx[theme.lines],
    pace: DESIGN_THEME_VALUES.pace[motion.pace],
  };
}

/** What a page stands on: a role, whose colours are the theme's, or its own pair as colours, the same in both colour schemes. */
export function resolvedFieldOf(field: PageField): ResolvedField {
  if (field.kind === 'ROLE') {
    return { role: field.role, colours: null };
  }
  return {
    role: 'CUSTOM',
    colours: {
      light: fieldColoursOf(field.background, field.ink, {
        others: field.ink,
        self: field.ink,
      }),
      dark: null,
    },
  };
}
