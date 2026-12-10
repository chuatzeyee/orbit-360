import type {
  CustomPalette,
  DesignTheme,
  PalettePreset,
} from '@orbit360/contract';

/**
 * The fixed palettes a design may choose. `ORBIT` has none: under it the
 * stage keeps the product's own tokens, in both colour schemes and every
 * look. Each of the others is a light and a dark half of ten colours, and
 * every pair that must be readable passes the contrast check, which the
 * spec holds them to.
 */
export const PALETTE_PRESET_COLOURS: Readonly<
  Record<Exclude<PalettePreset, 'ORBIT'>, CustomPalette>
> = {
  // Slate and navy: quiet, cool, one accent.
  INK: {
    light: {
      paper: '#f4f5f7',
      raised: '#ffffff',
      tint: '#e3e7ee',
      deep: '#141a26',
      accent: '#2f4a7a',
      text: '#141a26',
      onDeep: '#f4f5f7',
      onAccent: '#ffffff',
      markOthers: '#2f4a7a',
      markSelf: '#a8431f',
    },
    dark: {
      paper: '#10141c',
      raised: '#181e2a',
      tint: '#222a3a',
      deep: '#05070b',
      accent: '#9db8ee',
      text: '#eef1f6',
      onDeep: '#eef1f6',
      onAccent: '#0b1220',
      markOthers: '#9db8ee',
      markSelf: '#f0a57f',
    },
  },
  // Warm stock and brown ink: a printed page.
  PAPER: {
    light: {
      paper: '#f7f3ea',
      raised: '#fffdf8',
      tint: '#ece4d2',
      deep: '#2a2118',
      accent: '#8a3b12',
      text: '#2a2118',
      onDeep: '#f7f3ea',
      onAccent: '#fffdf8',
      markOthers: '#5b4a2f',
      markSelf: '#8a3b12',
    },
    dark: {
      paper: '#1b1712',
      raised: '#241f18',
      tint: '#30291f',
      deep: '#0d0b08',
      accent: '#e8b98f',
      text: '#f3ecdf',
      onDeep: '#f3ecdf',
      onAccent: '#1b1712',
      markOthers: '#d9c7a3',
      markSelf: '#e8b98f',
    },
  },
  // Greens, with an amber mark for self.
  MEADOW: {
    light: {
      paper: '#f2f6f0',
      raised: '#ffffff',
      tint: '#dfeadb',
      deep: '#10281c',
      accent: '#1f6b45',
      text: '#13231a',
      onDeep: '#eef5ec',
      onAccent: '#ffffff',
      markOthers: '#1f6b45',
      markSelf: '#8a4b0f',
    },
    dark: {
      paper: '#0f1a14',
      raised: '#16241c',
      tint: '#1f3227',
      deep: '#07100b',
      accent: '#8fd3aa',
      text: '#e9f3ec',
      onDeep: '#e9f3ec',
      onAccent: '#0b1a12',
      markOthers: '#8fd3aa',
      markSelf: '#f0b877',
    },
  },
  // Charcoal and a warm red, with a blue mark for self.
  EMBER: {
    light: {
      paper: '#faf4f1',
      raised: '#ffffff',
      tint: '#f3dfd6',
      deep: '#2b1512',
      accent: '#a8321b',
      text: '#2b1512',
      onDeep: '#faf1ed',
      onAccent: '#ffffff',
      markOthers: '#a8321b',
      markSelf: '#1f4f7a',
    },
    dark: {
      paper: '#1a100e',
      raised: '#241714',
      tint: '#33201b',
      deep: '#0c0605',
      accent: '#f2a48f',
      text: '#f8ece8',
      onDeep: '#f8ece8',
      onAccent: '#2b1512',
      markOthers: '#f2a48f',
      markSelf: '#9cc4ea',
    },
  },
};

/** The names the builder offers the presets by. */
export const PALETTE_PRESET_NAMES: Readonly<Record<PalettePreset, string>> = {
  ORBIT: 'Orbit',
  INK: 'Ink',
  PAPER: 'Paper',
  MEADOW: 'Meadow',
  EMBER: 'Ember',
};

/** The theme every starting design has: the product's own look, untouched. */
export const ORBIT_THEME: DesignTheme = {
  palette: { preset: 'ORBIT', custom: null },
  display: 'FRAUNCES',
  body: 'GOOGLE_SANS',
  scale: 'REGULAR',
  corners: 'SOFT',
  lines: 'HAIR',
};

/** The colours a theme draws with: its own, else its preset's; `null` under `ORBIT` with none of its own. */
export function paletteOf(theme: DesignTheme): CustomPalette | null {
  const { preset, custom } = theme.palette;
  if (custom !== null) return custom;
  return preset === 'ORBIT' ? null : PALETTE_PRESET_COLOURS[preset];
}
