import {
  DESIGN_CONTRAST,
  type HexColour,
  type PaletteRole,
  type PaletteSet,
} from '@orbit360/contract';
import { reportDesignCheckContrast as contrast } from '@orbit360/engine';

/**
 * What the theme panel says beside a colour: the contrast it has with each
 * colour it must be read on, in the engine's own figures and words, and
 * whether that is enough. The check is the engine's; this only words it.
 */
export interface ContrastNote {
  /** The colour it stands on, by its role. */
  readonly on: PaletteRole;
  /** "4.6 to 1". */
  readonly ratio: string;
  readonly least: number;
  readonly passes: boolean;
}

/** The notes of one colour of a palette: one for each surface it must be readable on. */
export function notesOf(
  set: PaletteSet,
  role: PaletteRole,
): readonly ContrastNote[] {
  return contrast.PALETTE_PAIRS.filter(({ ink }) => ink === role).map(
    ({ on, least }) => {
      const ratio = contrast.contrastOf(set[role], set[on]);
      return {
        on,
        ratio: contrast.contrastWords(ratio),
        least,
        passes: ratio >= least,
      };
    },
  );
}

/** The note of a page's own pair: its ink on its background, which must reach seven to one. */
export function pairNote(
  background: HexColour,
  ink: HexColour,
): Omit<ContrastNote, 'on'> {
  const ratio = contrast.contrastOf(ink, background);
  return {
    ratio: contrast.contrastWords(ratio),
    least: DESIGN_CONTRAST.customPair,
    passes: ratio >= DESIGN_CONTRAST.customPair,
  };
}

/** A colour as typed, as six hexadecimal digits in lower case; `null` where it is not a colour. */
export function hexOf(typed: string): HexColour | null {
  const text = typed.trim().toLowerCase().replace(/^#?/, '#');
  if (/^#[0-9a-f]{6}$/.test(text)) return text;
  if (/^#[0-9a-f]{3}$/.test(text)) {
    return `#${[...text.slice(1)].map((digit) => digit + digit).join('')}`;
  }
  return null;
}
