import {
  DESIGN_CONTRAST,
  type DefinitionProblem,
  type DesignPage,
  type DesignTheme,
  type HexColour,
  type PageField,
  type PaletteSet,
} from '@orbit360/contract';

/**
 * Contrast between two colours by the WCAG definition of relative
 * luminance, and the pairs of a design that must pass before it is
 * published: the text on each surface it stands on, the two marks on the
 * light surfaces, and a page's own pair. A failing pair is a problem at its
 * path, in plain words with the figure.
 */

function channel(hex: HexColour, at: number): number {
  const value = parseInt(hex.slice(at, at + 2), 16) / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

/** The relative luminance of a colour, from 0 (black) to 1 (white). */
export function luminanceOf(hex: HexColour): number {
  return (
    0.2126 * channel(hex, 1) +
    0.7152 * channel(hex, 3) +
    0.0722 * channel(hex, 5)
  );
}

/** The contrast of two colours as a ratio to one, from 1 to 21. */
export function contrastOf(a: HexColour, b: HexColour): number {
  const [light, dark] = [luminanceOf(a), luminanceOf(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/** A colour moved towards another by a share from 0 to 1, channel by channel. */
export function mixOf(
  from: HexColour,
  towards: HexColour,
  share: number,
): HexColour {
  const part = (at: number): string => {
    const a = parseInt(from.slice(at, at + 2), 16);
    const b = parseInt(towards.slice(at, at + 2), 16);
    return Math.round(a + (b - a) * share)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(1)}${part(3)}${part(5)}`;
}

/** A contrast as it is said: "3.9 to 1", rounded down so that a pass is never overstated. */
export const contrastWords = (ratio: number): string =>
  `${(Math.floor(ratio * 10) / 10).toFixed(1)} to 1`;

/** One pair of a palette that must be readable together. */
interface Pair {
  readonly ink: keyof PaletteSet;
  readonly on: keyof PaletteSet;
  readonly least: number;
}

const TEXT = DESIGN_CONTRAST.text;
const MARK = DESIGN_CONTRAST.mark;

/** The pairs of one half of a palette, each with the least contrast it must have. */
export const PALETTE_PAIRS: readonly Pair[] = [
  { ink: 'text', on: 'paper', least: TEXT },
  { ink: 'text', on: 'raised', least: TEXT },
  { ink: 'text', on: 'tint', least: TEXT },
  { ink: 'onDeep', on: 'deep', least: TEXT },
  { ink: 'onAccent', on: 'accent', least: TEXT },
  { ink: 'markOthers', on: 'paper', least: MARK },
  { ink: 'markOthers', on: 'raised', least: MARK },
  { ink: 'markOthers', on: 'tint', least: MARK },
  { ink: 'markSelf', on: 'paper', least: MARK },
  { ink: 'markSelf', on: 'raised', least: MARK },
  { ink: 'markSelf', on: 'tint', least: MARK },
];

/** Each colour of a palette as the builder names it, so that a problem reads as the panel does. */
const NAMES: Readonly<Record<keyof PaletteSet, string>> = {
  paper: 'Paper',
  raised: 'Raised',
  tint: 'Tint',
  deep: 'Deep',
  accent: 'Accent',
  text: 'Text',
  onDeep: 'Text on deep',
  onAccent: 'Text on accent',
  markOthers: 'Mark of others',
  markSelf: 'Mark of self',
};
const nameOf = (role: keyof PaletteSet): string => NAMES[role];

/** Every failing pair of one half of a palette, at the path of the colour that stands on the other. */
export function paletteProblems(
  set: PaletteSet,
  path: string,
): readonly DefinitionProblem[] {
  return PALETTE_PAIRS.flatMap(({ ink, on, least }) => {
    const ratio = contrastOf(set[ink], set[on]);
    return ratio >= least
      ? []
      : [
          {
            path: `${path}.${ink}`,
            message: `${nameOf(ink)} on ${nameOf(on)} has a contrast of ${contrastWords(ratio)} and needs at least ${least} to 1.`,
          },
        ];
  });
}

function fieldProblems(
  field: PageField,
  path: string,
): readonly DefinitionProblem[] {
  if (field.kind !== 'CUSTOM') return [];
  const ratio = contrastOf(field.ink, field.background);
  return ratio >= DESIGN_CONTRAST.customPair
    ? []
    : [
        {
          path: `${path}.ink`,
          message: `The page's ink on its background has a contrast of ${contrastWords(ratio)} and a page's own pair needs at least ${DESIGN_CONTRAST.customPair} to 1.`,
        },
      ];
}

/** Every colour pair of a design that does not pass: its own palette's two halves and each page's own pair. */
export function contrastProblems(
  theme: DesignTheme,
  pages: readonly DesignPage[],
): readonly DefinitionProblem[] {
  const { custom } = theme.palette;
  return [
    ...(custom === null
      ? []
      : [
          ...paletteProblems(custom.light, 'theme.palette.custom.light'),
          ...(custom.dark === null
            ? []
            : paletteProblems(custom.dark, 'theme.palette.custom.dark')),
        ]),
    ...pages.flatMap((page, at) => [
      ...fieldProblems(page.field, `pages.${at}.field`),
      ...(page.repeat?.alternate
        ? fieldProblems(
            page.repeat.alternate.field,
            `pages.${at}.repeat.alternate.field`,
          )
        : []),
    ]),
  ];
}
