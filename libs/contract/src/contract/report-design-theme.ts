/**
 * Orbit wire contract: the look and the motion of a report design. All of it
 * is chosen from closed sets and bounded numbers: there is no free style and
 * no keyframe. Colours are six hexadecimal digits in lower case and are
 * checked for contrast before a design may be published.
 */
import type {
  BlockEntrance,
  DesignBodyFace,
  DesignCorners,
  DesignDisplayFace,
  DesignLines,
  DesignTypeScale,
  MotionPace,
  PageFieldRole,
  PalettePreset,
} from './enums';

/** A colour as `#rrggbb`, lower case. */
export type HexColour = string;

/** The names of a palette's ten colours, in the order they are listed. */
export const PALETTE_ROLES = [
  'paper',
  'raised',
  'tint',
  'deep',
  'accent',
  'text',
  'onDeep',
  'onAccent',
  'markOthers',
  'markSelf',
] as const;
export type PaletteRole = (typeof PALETTE_ROLES)[number];

/**
 * One half of a palette: five surfaces (`paper`, `raised`, `tint`, `deep`,
 * `accent`), the text that stands on them (`text` on the first three,
 * `onDeep`, `onAccent`) and the marks of others and of self, which are told
 * apart by shape as well as colour.
 */
export type PaletteSet = Readonly<Record<PaletteRole, HexColour>>;

/** A palette of the design's own. With no dark half the report is pinned to its light half. */
export interface CustomPalette {
  readonly light: PaletteSet;
  readonly dark: PaletteSet | null;
}

export interface DesignPalette {
  readonly preset: PalettePreset;
  /** Replaces the preset's colours; `null` to keep them. */
  readonly custom: CustomPalette | null;
}

export interface DesignTheme {
  readonly palette: DesignPalette;
  readonly display: DesignDisplayFace;
  readonly body: DesignBodyFace;
  readonly scale: DesignTypeScale;
  readonly corners: DesignCorners;
  readonly lines: DesignLines;
}

/** What a page stands on: one of the theme's five surfaces, or a pair of its own. */
export type PageField =
  | { readonly kind: 'ROLE'; readonly role: PageFieldRole }
  | {
      readonly kind: 'CUSTOM';
      readonly background: HexColour;
      readonly ink: HexColour;
    };

/** The motion of a whole design: its pace and how long Play dwells on a page, in milliseconds. */
export interface DesignMotion {
  readonly pace: MotionPace;
  readonly dwellMs: number;
}

/** How one block comes on. */
export interface BlockMotion {
  readonly entrance: BlockEntrance;
  /** The stagger step it starts on, 0 to 20. */
  readonly order: number;
  /** 0 to 2000, in steps of 20. */
  readonly delayMs: number;
  /** 120 to 2400; `null` takes the stage's own. */
  readonly durationMs: number | null;
}

/** The numbers the closed choices stand for. */
export const DESIGN_THEME_VALUES = {
  scale: { COMPACT: 0.9, REGULAR: 1, LARGE: 1.12 },
  cornerPx: { SQUARE: 0, SOFT: 6, ROUND: 14 },
  linePx: { HAIR: 1, REGULAR: 1.5, BOLD: 2 },
  pace: { CALM: 1.25, REGULAR: 1, BRISK: 0.8 },
} as const;

/** The bounds of motion, which the schema enforces. */
export const DESIGN_MOTION_LIMITS = {
  dwellMin: 3000,
  dwellMax: 20000,
  dwellDefault: 6000,
  orderMax: 20,
  delayMax: 2000,
  delayStep: 20,
  durationMin: 120,
  durationMax: 2400,
  /** An entrance must end this long before its page's dwell does. */
  restBeforeDwellEnds: 1000,
} as const;

/** The least contrast, as a ratio to one: text on its surface, a mark on a surface, a page's own pair. */
export const DESIGN_CONTRAST = { text: 4.5, mark: 3, customPair: 7 } as const;
